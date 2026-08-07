"""Authentication: JWT for password login + Emergent Google session tokens."""
from __future__ import annotations

import os
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
import jwt
import requests
from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Response, status
from pydantic import BaseModel, EmailStr, Field

from db import db, utcnow

JWT_SECRET = os.environ.get("JWT_SECRET", "ringlife-dev-secret")
JWT_ALG = "HS256"
JWT_TTL_HOURS = 24 * 7

router = APIRouter(prefix="/auth", tags=["auth"])


# ---------- Models ----------
class RegisterIn(BaseModel):
    ring_id: str
    user_id: str = Field(min_length=4, max_length=32)
    password: str = Field(min_length=6)
    mobile: str
    email: EmailStr
    name: Optional[str] = None


class LoginIn(BaseModel):
    user_id: str
    password: str


class UsernameCheck(BaseModel):
    user_id: str


class ForgotIn(BaseModel):
    identifier: str  # user_id or email
    new_password: Optional[str] = None
    otp: Optional[str] = None


class UserOut(BaseModel):
    user_id: str
    email: str
    mobile: Optional[str] = None
    name: Optional[str] = None
    provider: str = "password"
    ring_id: Optional[str] = None
    category: Optional[str] = None
    plan: Optional[str] = None
    picture: Optional[str] = None


# ---------- Helpers ----------
def _hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def _verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def _make_jwt(user_id: str) -> str:
    now = utcnow()
    payload = {
        "sub": user_id,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=JWT_TTL_HOURS)).timestamp()),
        "typ": "jwt",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


def _decode_jwt(token: str) -> Optional[str]:
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
        return payload.get("sub")
    except Exception:
        return None


async def _get_user(user_id: str) -> Optional[dict]:
    return await db.users.find_one({"user_id": user_id}, {"_id": 0})


async def current_user(
    authorization: Optional[str] = Header(default=None),
    session_token: Optional[str] = Cookie(default=None),
) -> dict:
    """Resolve user from Authorization Bearer (JWT) or session_token cookie/header (Google)."""
    token: Optional[str] = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
    if not token and session_token:
        token = session_token
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    # 1. Try JWT
    uid = _decode_jwt(token)
    if uid:
        user = await _get_user(uid)
        if user:
            return user

    # 2. Try Google session token from user_sessions
    sess = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if sess:
        expires_at = sess.get("expires_at")
        if isinstance(expires_at, str):
            expires_at = datetime.fromisoformat(expires_at)
        if expires_at and expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at and expires_at < utcnow():
            raise HTTPException(status_code=401, detail="Session expired")
        user = await _get_user(sess["user_id"])
        if user:
            return user

    raise HTTPException(status_code=401, detail="Invalid credentials")


def user_to_out(u: dict) -> UserOut:
    return UserOut(
        user_id=u["user_id"],
        email=u.get("email", ""),
        mobile=u.get("mobile"),
        name=u.get("name"),
        provider=u.get("provider", "password"),
        ring_id=u.get("ring_id"),
        category=u.get("category"),
        plan=u.get("plan"),
        picture=u.get("picture"),
    )


# ---------- Password-based endpoints ----------
USER_ID_RE = re.compile(r"^[a-zA-Z0-9_.]{4,32}$")


@router.post("/check-username")
async def check_username(payload: UsernameCheck):
    if not USER_ID_RE.match(payload.user_id):
        return {"available": False, "reason": "Use 4-32 letters, numbers, _ or ."}
    exists = await db.users.find_one({"user_id": payload.user_id}, {"_id": 0})
    return {"available": exists is None}


@router.post("/register")
async def register(payload: RegisterIn):
    if not USER_ID_RE.match(payload.user_id):
        raise HTTPException(400, "Invalid user id")

    # Ring must exist and be ACTIVE or NEW
    ring = await db.released_ring_ids.find_one({"ring_id": payload.ring_id}, {"_id": 0})
    if not ring:
        raise HTTPException(400, "Ring ID not found. Contact support.")
    if ring.get("bound_user_id") and ring.get("bound_user_id") != payload.user_id:
        raise HTTPException(400, "Ring already bound to another account")

    if await db.users.find_one({"user_id": payload.user_id}, {"_id": 0}):
        raise HTTPException(400, "User ID already taken")
    if await db.users.find_one({"email": payload.email}, {"_id": 0}):
        raise HTTPException(400, "Email already registered")

    now = utcnow().isoformat()
    doc = {
        "user_id": payload.user_id,
        "email": payload.email,
        "mobile": payload.mobile,
        "name": payload.name or payload.user_id,
        "password_hash": _hash_password(payload.password),
        "provider": "password",
        "ring_id": payload.ring_id,
        "category": None,
        "plan": None,
        "created_at": now,
        "updated_at": now,
    }
    await db.users.insert_one(doc)
    await db.released_ring_ids.update_one(
        {"ring_id": payload.ring_id},
        {"$set": {"status": "ACTIVE", "bound_user_id": payload.user_id, "activated_at": now}},
    )

    token = _make_jwt(payload.user_id)
    return {"token": token, "user": user_to_out(doc).model_dump()}


@router.post("/login")
async def login(payload: LoginIn):
    user = await db.users.find_one({"user_id": payload.user_id}, {"_id": 0})
    if not user or not user.get("password_hash"):
        raise HTTPException(401, "Invalid user id or password")
    if not _verify_password(payload.password, user["password_hash"]):
        raise HTTPException(401, "Invalid user id or password")
    token = _make_jwt(user["user_id"])
    return {"token": token, "user": user_to_out(user).model_dump()}


@router.post("/forgot")
async def forgot(payload: ForgotIn):
    """Simplified forgot flow: identify user; if new_password provided (after OTP demo),
    update it. Mock OTP is always accepted as '123456'."""
    query = {"$or": [{"user_id": payload.identifier}, {"email": payload.identifier}]}
    user = await db.users.find_one(query, {"_id": 0})
    if not user:
        raise HTTPException(404, "No account found")

    if payload.new_password:
        if payload.otp != "123456":
            raise HTTPException(400, "Invalid OTP")
        if len(payload.new_password) < 6:
            raise HTTPException(400, "Password too short")
        await db.users.update_one(
            {"user_id": user["user_id"]},
            {"$set": {"password_hash": _hash_password(payload.new_password), "updated_at": utcnow().isoformat()}},
        )
        return {"reset": True, "user_id": user["user_id"]}

    # Otherwise: reveal user_id and send mock OTP
    return {"reset": False, "user_id": user["user_id"], "email": user.get("email"), "otp_sent": True}


@router.get("/me")
async def me(user=Depends(current_user)):
    return user_to_out(user).model_dump()


class BindRingIn(BaseModel):
    ring_id: str


@router.post("/bind-ring")
async def bind_ring(payload: BindRingIn, user=Depends(current_user)):
    """Attach an unbound ring to the currently-authenticated user (used by Google-auth signups)."""
    if user.get("ring_id"):
        raise HTTPException(400, "You already have a ring bound to this account")
    rid = payload.ring_id.strip().upper()
    if not re.match(r"^RL-\d{6}$", rid):
        raise HTTPException(400, "Invalid Ring ID format. Expected RL-NNNNNN.")
    ring = await db.released_ring_ids.find_one({"ring_id": rid}, {"_id": 0})
    if not ring:
        raise HTTPException(404, "Ring ID not found. Contact support.")
    if ring.get("bound_user_id") and ring["bound_user_id"] != user["user_id"]:
        raise HTTPException(409, "Ring already bound to another account")
    now = utcnow().isoformat()
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"ring_id": rid, "updated_at": now}})
    await db.released_ring_ids.update_one(
        {"ring_id": rid},
        {"$set": {"status": "ACTIVE", "bound_user_id": user["user_id"], "activated_at": now}},
    )
    updated = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return {"bound": True, "user": user_to_out(updated).model_dump()}


@router.post("/logout")
async def logout(response: Response, session_token: Optional[str] = Cookie(default=None)):
    if session_token:
        await db.user_sessions.delete_many({"session_token": session_token})
    response.delete_cookie("session_token", path="/")
    return {"ok": True}


# ---------- Emergent Google Auth ----------
class GoogleSessionIn(BaseModel):
    session_id: str


@router.post("/google/session")
async def google_session(payload: GoogleSessionIn, response: Response):
    """Exchange Emergent session_id for a session_token; create/update user."""
    try:
        r = requests.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": payload.session_id},
            timeout=15,
        )
        r.raise_for_status()
        data = r.json()
    except Exception as e:
        raise HTTPException(400, f"Could not verify session: {e}")

    email = data.get("email")
    name = data.get("name")
    picture = data.get("picture")
    session_token = data.get("session_token")
    if not email or not session_token:
        raise HTTPException(400, "Incomplete session data")

    existing = await db.users.find_one({"email": email}, {"_id": 0})
    now = utcnow()
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one(
            {"user_id": user_id},
            {"$set": {"name": name or existing.get("name"), "picture": picture, "updated_at": now.isoformat()}},
        )
        user_doc = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        user_doc = {
            "user_id": user_id,
            "email": email,
            "name": name or email.split("@")[0],
            "picture": picture,
            "provider": "google",
            "ring_id": None,
            "category": None,
            "plan": None,
            "created_at": now.isoformat(),
            "updated_at": now.isoformat(),
        }
        await db.users.insert_one(user_doc)

    expires_at = now + timedelta(days=7)
    await db.user_sessions.insert_one(
        {
            "user_id": user_id,
            "session_token": session_token,
            "expires_at": expires_at,
            "created_at": now,
        }
    )

    response.set_cookie(
        "session_token",
        session_token,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
        max_age=7 * 24 * 3600,
    )

    return {"user": user_to_out(user_doc).model_dump(), "session_token": session_token}
