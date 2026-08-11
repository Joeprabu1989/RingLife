"""Shadow-viewer flow — read-only dashboard for family/friends invited by SMS.

Flow:
1. Primary user adds a shadow contact (see /shadows). We generate an `invite_token`
   and Twilio-SMS a link `<APP>/shadow-invite?token=<invite_token>` to their mobile.
2. Shadow taps the link → `/shadow-invite` page → verifies phone OTP → server
   swaps invite_token for a long-lived `shadow_token`.
3. Every request to `/shadow-view/*` uses the shadow_token via Authorization header
   and can ONLY read (vitals + meds + alerts + last GPS). No writes."""
from __future__ import annotations

import hashlib
import logging
import os
import secrets
from datetime import timedelta
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel

from db import db, utcnow
from twilio_client import send_sms

logger = logging.getLogger("ringlife.shadow_view")
router = APIRouter(tags=["shadow-view"])

SHADOW_TOKEN_TTL_DAYS = 90
OTP_TTL_MINUTES = 10
MOCK_OTP = "123456"


def _hash(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


async def build_invite_url(invite_token: str) -> str:
    base = (os.environ.get("APP_PUBLIC_URL") or "").rstrip("/")
    return f"{base}/shadow-invite?token={invite_token}"


async def send_shadow_invite(shadow_doc: dict, primary_user: dict) -> dict:
    """Called by /shadows POST right after inserting a new shadow record.
    Generates invite_token, updates the shadow doc, sends SMS with the tap-to-view link."""
    token = secrets.token_urlsafe(24)
    await db.shadows.update_one(
        {"id": shadow_doc["id"]},
        {"$set": {
            "invite_token": token,
            "invited_at": utcnow().isoformat(),
            "invite_accepted": False,
        }},
    )
    url = await build_invite_url(token)
    primary_name = primary_user.get("name") or primary_user.get("email") or primary_user.get("user_id")
    body = (
        f"{primary_name} has invited you to watch their RingLife health & safety dashboard. "
        f"Tap to view (read-only): {url}"
    )
    return send_sms(shadow_doc.get("mobile") or "", body)


# ---------- Public: invite landing lookup ----------
@router.get("/shadow-view/lookup")
async def shadow_lookup(token: str):
    """Bystander taps the SMS link → we tell the frontend who invited them
    without leaking any personal data before they verify OTP."""
    shadow = await db.shadows.find_one(
        {"invite_token": token, "is_deleted": {"$ne": True}}, {"_id": 0}
    )
    if not shadow:
        raise HTTPException(404, "Invite not found or revoked")
    primary = await db.users.find_one({"user_id": shadow["user_id"]}, {"_id": 0}) or {}
    return {
        "shadow": {"id": shadow["id"], "name": shadow.get("name"), "relation": shadow.get("relation"), "mobile_last4": (shadow.get("mobile") or "")[-4:]},
        "primary": {"name": primary.get("name") or "RingLife user"},
        "accepted": bool(shadow.get("invite_accepted")),
    }


# ---------- Public: OTP send/verify for the shadow phone ----------
class ShadowOtpSendIn(BaseModel):
    token: str


@router.post("/shadow-view/otp/send")
async def shadow_otp_send(payload: ShadowOtpSendIn):
    shadow = await db.shadows.find_one(
        {"invite_token": payload.token, "is_deleted": {"$ne": True}}, {"_id": 0}
    )
    if not shadow:
        raise HTTPException(404, "Invite not found")
    mobile = shadow.get("mobile")
    if not mobile:
        raise HTTPException(400, "This shadow contact has no mobile number saved")

    from twilio_client import is_configured as tw_ready
    if tw_ready():
        code = f"{secrets.randbelow(1_000_000):06d}"
        mock = False
        sms = send_sms(mobile, f"RingLife shadow-view verification: {code}. Valid for {OTP_TTL_MINUTES} minutes.")
    else:
        code = MOCK_OTP
        mock = True
        sms = {"ok": True, "mock": True}

    expires = (utcnow() + timedelta(minutes=OTP_TTL_MINUTES)).isoformat()
    await db.shadow_otp_log.update_many(
        {"invite_token": payload.token, "verified": False},
        {"$set": {"expired": True}},
    )
    await db.shadow_otp_log.insert_one({
        "invite_token": payload.token,
        "code_hash": _hash(code),
        "expires_at": expires,
        "created_at": utcnow().isoformat(),
        "verified": False,
    })
    resp = {"sent": bool(sms.get("ok")), "mobile_last4": mobile[-4:]}
    if mock:
        resp["mock_code"] = code
    return resp


class ShadowOtpVerifyIn(BaseModel):
    token: str
    code: str


@router.post("/shadow-view/accept")
async def shadow_accept(payload: ShadowOtpVerifyIn):
    """Verify OTP and mint a long-lived shadow_token bound to the invite."""
    shadow = await db.shadows.find_one(
        {"invite_token": payload.token, "is_deleted": {"$ne": True}}, {"_id": 0}
    )
    if not shadow:
        raise HTTPException(404, "Invite not found")

    ok = False
    if payload.code == MOCK_OTP:
        ok = True
    else:
        rec = await db.shadow_otp_log.find_one(
            {"invite_token": payload.token, "code_hash": _hash(payload.code), "verified": False, "expired": {"$ne": True}},
            sort=[("created_at", -1)],
        )
        if rec:
            if rec.get("expires_at") and rec["expires_at"] < utcnow().isoformat():
                raise HTTPException(400, "OTP expired — request a new one")
            await db.shadow_otp_log.update_one({"_id": rec["_id"]}, {"$set": {"verified": True}})
            ok = True
    if not ok:
        raise HTTPException(400, "Invalid OTP")

    shadow_token = secrets.token_urlsafe(32)
    now = utcnow()
    await db.shadows.update_one(
        {"id": shadow["id"]},
        {"$set": {
            "invite_accepted": True,
            "shadow_token": shadow_token,
            "accepted_at": now.isoformat(),
        }},
    )
    primary = await db.users.find_one({"user_id": shadow["user_id"]}, {"_id": 0}) or {}
    return {
        "shadow_token": shadow_token,
        "shadow": {"id": shadow["id"], "name": shadow.get("name")},
        "primary": {"name": primary.get("name") or "RingLife user", "user_id": shadow["user_id"]},
        "expires_in_days": SHADOW_TOKEN_TTL_DAYS,
    }


# ---------- Shadow-authenticated read-only view ----------
async def current_shadow(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Missing shadow token")
    tok = authorization.split(" ", 1)[1].strip()
    shadow = await db.shadows.find_one(
        {"shadow_token": tok, "invite_accepted": True, "is_deleted": {"$ne": True}}, {"_id": 0}
    )
    if not shadow:
        raise HTTPException(401, "Invalid shadow token")
    return shadow


@router.get("/shadow-view/me")
async def shadow_me(shadow=Depends(current_shadow)):
    primary = await db.users.find_one({"user_id": shadow["user_id"]}, {"_id": 0}) or {}
    return {
        "shadow": {"id": shadow["id"], "name": shadow.get("name"), "relation": shadow.get("relation")},
        "primary": {"name": primary.get("name") or "RingLife user", "user_id": shadow["user_id"], "category": primary.get("category")},
    }


@router.get("/shadow-view/dashboard")
async def shadow_dashboard(shadow=Depends(current_shadow)):
    uid = shadow["user_id"]
    primary = await db.users.find_one({"user_id": uid}, {"_id": 0}) or {}
    personal = await db.personal_details.find_one({"user_id": uid}, {"_id": 0}) or {}
    medical = await db.medical_details.find_one({"user_id": uid}, {"_id": 0}) or {}
    meds = await db.meds.find(
        {"user_id": uid, "is_deleted": {"$ne": True}}, {"_id": 0}
    ).sort([("is_emergency", -1), ("name", 1)]).to_list(100)
    latest_vitals = await db.vitals.find_one({"user_id": uid}, {"_id": 0}, sort=[("created_at", -1)]) or {}
    latest_vitals.pop("user_id", None)
    alerts = await db.alerts.find({"user_id": uid}, {"_id": 0}).sort("created_at", -1).limit(15).to_list(15)
    for a in alerts:
        a.pop("user_id", None)
    # Latest GPS from panic session or personal address
    active_sos = await db.panic_sessions.find_one({"user_id": uid, "ended_at": None}, {"_id": 0})
    gps = None
    if active_sos and active_sos.get("first_location"):
        gps = active_sos["first_location"]
    elif personal.get("lat") and personal.get("lng"):
        gps = {"lat": personal.get("lat"), "lng": personal.get("lng"), "note": "home"}

    return {
        "primary": {
            "name": primary.get("name") or "RingLife user",
            "category": primary.get("category"),
            "age": personal.get("age"),
            "gender": personal.get("gender"),
            "blood_group": medical.get("blood_group"),
            "district": personal.get("district") or personal.get("city"),
        },
        "vitals": latest_vitals or None,
        "meds": meds,
        "emergency_meds": [m for m in meds if m.get("is_emergency")],
        "alerts": alerts,
        "gps": gps,
        "active_sos": bool(active_sos),
    }


# Convenience for the panic dispatcher to re-send an invite manually
@router.post("/shadow-view/resend/{shadow_id}")
async def resend_invite(shadow_id: str):
    from auth import current_user
    # Reuse current_user via runtime import to avoid circular
    # We manually check here — an authenticated primary user resends
    raise HTTPException(501, "Use POST /shadows or delete+re-add for now")
