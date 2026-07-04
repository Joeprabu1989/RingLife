"""Admin endpoints for managing the ring registry (and other data).

Auth: a single shared password (env var ADMIN_PASSWORD) exchanged for a
JWT-style token with role=admin. Simple by design — this is an ops panel,
not a customer-facing surface.
"""
from __future__ import annotations

import os
import re
from datetime import datetime, timedelta
from typing import List, Optional

import jwt
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel

from db import db, utcnow

router = APIRouter(prefix="/admin", tags=["admin"])

JWT_SECRET = os.environ.get("JWT_SECRET", "ringlife-dev-secret")
JWT_ALG = "HS256"
ADMIN_TTL_HOURS = 12
RING_RE = re.compile(r"^RL-\d{6}$")


class AdminLogin(BaseModel):
    password: str


class RingIn(BaseModel):
    ring_id: str


class RingBulkIn(BaseModel):
    ring_ids: List[str]


class RingsRange(BaseModel):
    start: int
    count: int  # how many sequential IDs to generate starting at `start`


def _admin_token() -> str:
    now = utcnow()
    payload = {
        "role": "admin",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=ADMIN_TTL_HOURS)).timestamp()),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


async def require_admin(authorization: Optional[str] = Header(default=None)):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Admin token missing")
    token = authorization.split(" ", 1)[1].strip()
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
    except Exception:
        raise HTTPException(401, "Invalid admin token")
    if payload.get("role") != "admin":
        raise HTTPException(403, "Not an admin token")
    return payload


@router.post("/login")
async def admin_login(payload: AdminLogin):
    expected = os.environ.get("ADMIN_PASSWORD")
    if not expected:
        raise HTTPException(500, "Admin password not configured")
    if payload.password != expected:
        raise HTTPException(401, "Wrong password")
    return {"token": _admin_token(), "expires_in_hours": ADMIN_TTL_HOURS}


@router.get("/rings")
async def list_rings(_admin=Depends(require_admin), skip: int = 0, limit: int = 200, q: Optional[str] = None):
    query = {}
    if q:
        query["ring_id"] = {"$regex": re.escape(q.upper())}
    total = await db.released_ring_ids.count_documents(query)
    bound = await db.released_ring_ids.count_documents({"bound_user_id": {"$ne": None}})
    docs = (
        await db.released_ring_ids.find(query, {"_id": 0})
        .sort("ring_id", 1)
        .skip(skip)
        .limit(limit)
        .to_list(limit)
    )
    return {"total": total, "bound": bound, "unbound": total - bound, "rings": docs}


@router.post("/rings")
async def add_ring(payload: RingIn, _admin=Depends(require_admin)):
    rid = payload.ring_id.strip().upper()
    if not RING_RE.match(rid):
        raise HTTPException(400, "Invalid Ring ID format. Expected RL-NNNNNN (6 digits).")
    existing = await db.released_ring_ids.find_one({"ring_id": rid}, {"_id": 0})
    if existing:
        return {"created": False, "ring": existing}
    now = utcnow().isoformat()
    doc = {"ring_id": rid, "status": "NEW", "released_at": now, "bound_user_id": None}
    await db.released_ring_ids.insert_one(doc)
    doc.pop("_id", None)
    return {"created": True, "ring": doc}


@router.post("/rings/bulk")
async def bulk_add(payload: RingBulkIn, _admin=Depends(require_admin)):
    added, skipped, invalid = [], [], []
    now = utcnow().isoformat()
    for raw in payload.ring_ids:
        rid = (raw or "").strip().upper()
        if not RING_RE.match(rid):
            invalid.append(rid)
            continue
        exists = await db.released_ring_ids.find_one({"ring_id": rid}, {"_id": 0})
        if exists:
            skipped.append(rid)
            continue
        await db.released_ring_ids.insert_one(
            {"ring_id": rid, "status": "NEW", "released_at": now, "bound_user_id": None}
        )
        added.append(rid)
    return {"added": added, "skipped": skipped, "invalid": invalid,
            "added_count": len(added), "skipped_count": len(skipped), "invalid_count": len(invalid)}


@router.post("/rings/range")
async def add_range(payload: RingsRange, _admin=Depends(require_admin)):
    if payload.count <= 0 or payload.count > 500:
        raise HTTPException(400, "count must be 1-500")
    if payload.start < 0 or payload.start > 999999:
        raise HTTPException(400, "start must be 0-999999")
    ids = [f"RL-{(payload.start + i):06d}" for i in range(payload.count)]
    return await bulk_add(RingBulkIn(ring_ids=ids), _admin)


@router.delete("/rings/{ring_id}")
async def delete_ring(ring_id: str, _admin=Depends(require_admin)):
    rid = ring_id.strip().upper()
    ring = await db.released_ring_ids.find_one({"ring_id": rid}, {"_id": 0})
    if not ring:
        raise HTTPException(404, "Not found")
    if ring.get("bound_user_id"):
        raise HTTPException(400, "Cannot delete a ring already bound to a user")
    await db.released_ring_ids.delete_one({"ring_id": rid})
    return {"deleted": True}


@router.get("/stats")
async def stats(_admin=Depends(require_admin)):
    return {
        "rings_total": await db.released_ring_ids.count_documents({}),
        "rings_bound": await db.released_ring_ids.count_documents({"bound_user_id": {"$ne": None}}),
        "users": await db.users.count_documents({}),
        "subscriptions": await db.subscriptions.count_documents({}),
        "vitals_readings": await db.vitals.count_documents({}),
        "documents": await db.documents.count_documents({"is_deleted": {"$ne": True}}),
        "alerts": await db.alerts.count_documents({}),
    }
