"""Admin endpoints for managing the ring registry (and other data).

Auth: a single shared password (env var ADMIN_PASSWORD) exchanged for a
JWT-style token with role=admin.
"""
from __future__ import annotations

import os
import re
from datetime import timedelta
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


class DealerInfo(BaseModel):
    dealer_name: Optional[str] = None
    dealer_address: Optional[str] = None
    dealer_phone: Optional[str] = None
    dealer_email: Optional[str] = None
    notes: Optional[str] = None


class AdminLogin(BaseModel):
    password: str


class RingIn(DealerInfo):
    ring_id: str


class RingBulkIn(DealerInfo):
    ring_ids: List[str]


class RingsRange(DealerInfo):
    start: int
    count: int  # how many sequential IDs to generate starting at `start`


class RingPatch(DealerInfo):
    """All fields optional — only send what should change."""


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


def _dealer_fields(payload: DealerInfo) -> dict:
    """Extract dealer fields, dropping unset values so we never overwrite with None on update."""
    out = {}
    for k in ("dealer_name", "dealer_address", "dealer_phone", "dealer_email", "notes"):
        v = getattr(payload, k)
        if v is not None:
            out[k] = v
    return out


async def _enrich(rings: list) -> list:
    """Attach user_email + category for bound rings."""
    bound_ids = [r["bound_user_id"] for r in rings if r.get("bound_user_id")]
    users = {}
    if bound_ids:
        async for u in db.users.find({"user_id": {"$in": bound_ids}}, {"_id": 0, "user_id": 1, "email": 1, "category": 1, "plan": 1}):
            users[u["user_id"]] = u
    for r in rings:
        u = users.get(r.get("bound_user_id")) if r.get("bound_user_id") else None
        r["user_email"] = u["email"] if u else None
        r["user_category"] = u.get("category") if u else None
        r["user_plan"] = u.get("plan") if u else None
    return rings


@router.get("/rings")
async def list_rings(_admin=Depends(require_admin), skip: int = 0, limit: int = 200, q: Optional[str] = None):
    query = {}
    if q:
        # Match on ring_id OR dealer_name (case-insensitive)
        rx = re.escape(q)
        query = {"$or": [
            {"ring_id": {"$regex": rx.upper()}},
            {"dealer_name": {"$regex": rx, "$options": "i"}},
            {"dealer_email": {"$regex": rx, "$options": "i"}},
        ]}
    total = await db.released_ring_ids.count_documents(query)
    bound = await db.released_ring_ids.count_documents({"bound_user_id": {"$ne": None}})
    docs = (
        await db.released_ring_ids.find(query, {"_id": 0})
        .sort("ring_id", 1)
        .skip(skip)
        .limit(limit)
        .to_list(limit)
    )
    docs = await _enrich(docs)
    return {"total": total, "bound": bound, "unbound": total - bound, "rings": docs}


@router.post("/rings")
async def add_ring(payload: RingIn, _admin=Depends(require_admin)):
    rid = payload.ring_id.strip().upper()
    if not RING_RE.match(rid):
        raise HTTPException(400, "Invalid Ring ID format. Expected RL-NNNNNN (6 digits).")
    existing = await db.released_ring_ids.find_one({"ring_id": rid}, {"_id": 0})
    if existing:
        # Update dealer info on existing
        updates = _dealer_fields(payload)
        if updates:
            updates["updated_at"] = utcnow().isoformat()
            await db.released_ring_ids.update_one({"ring_id": rid}, {"$set": updates})
            existing.update(updates)
        return {"created": False, "ring": existing}
    now = utcnow().isoformat()
    doc = {"ring_id": rid, "status": "NEW", "released_at": now, "bound_user_id": None, **_dealer_fields(payload)}
    await db.released_ring_ids.insert_one(doc)
    doc.pop("_id", None)
    return {"created": True, "ring": doc}


@router.post("/rings/bulk")
async def bulk_add(payload: RingBulkIn, _admin=Depends(require_admin)):
    added, skipped, invalid = [], [], []
    now = utcnow().isoformat()
    dealer = _dealer_fields(payload)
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
            {"ring_id": rid, "status": "NEW", "released_at": now, "bound_user_id": None, **dealer}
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
    bulk = RingBulkIn(ring_ids=ids, **_dealer_fields(payload))
    return await bulk_add(bulk, _admin)


@router.patch("/rings/{ring_id}")
async def patch_ring(ring_id: str, payload: RingPatch, _admin=Depends(require_admin)):
    rid = ring_id.strip().upper()
    updates = _dealer_fields(payload)
    if not updates:
        raise HTTPException(400, "Nothing to update")
    updates["updated_at"] = utcnow().isoformat()
    res = await db.released_ring_ids.update_one({"ring_id": rid}, {"$set": updates})
    if res.matched_count == 0:
        raise HTTPException(404, "Not found")
    ring = await db.released_ring_ids.find_one({"ring_id": rid}, {"_id": 0})
    return {"updated": True, "ring": (await _enrich([ring]))[0]}


@router.delete("/rings/{ring_id}")
async def delete_ring(ring_id: str, cascade: bool = False, _admin=Depends(require_admin)):
    """Delete a ring from the registry.

    By default, refuses to delete a ring that is bound to a user (to prevent
    accidents). Pass `?cascade=true` to force-delete the ring AND wipe the
    bound user's account plus all their data (vitals, documents, alerts,
    subscription, medical/personal, shadows, geofence, sessions).
    """
    rid = ring_id.strip().upper()
    ring = await db.released_ring_ids.find_one({"ring_id": rid}, {"_id": 0})
    if not ring:
        raise HTTPException(404, "Not found")

    bound_uid = ring.get("bound_user_id")
    if bound_uid and not cascade:
        raise HTTPException(
            400,
            "Ring is bound to a user. Pass cascade=true to delete the ring and the user together, "
            "or reset the ring first to unbind without deleting the user.",
        )

    if bound_uid:
        await _wipe_user(bound_uid)

    await db.released_ring_ids.delete_one({"ring_id": rid})
    return {"deleted": True, "cascaded_user": bound_uid}


@router.post("/rings/{ring_id}/reset")
async def reset_ring(ring_id: str, _admin=Depends(require_admin)):
    """Unbind a ring and (if bound) delete the associated user + all their data.
    The ring stays in the registry with status NEW so it can be reactivated."""
    rid = ring_id.strip().upper()
    ring = await db.released_ring_ids.find_one({"ring_id": rid}, {"_id": 0})
    if not ring:
        raise HTTPException(404, "Not found")
    bound_uid = ring.get("bound_user_id")
    if bound_uid:
        await _wipe_user(bound_uid)
    await db.released_ring_ids.update_one(
        {"ring_id": rid},
        {"$set": {"status": "NEW", "bound_user_id": None, "updated_at": utcnow().isoformat()},
         "$unset": {"activated_at": ""}},
    )
    return {"reset": True, "removed_user": bound_uid, "status": "NEW"}


async def _wipe_user(user_id: str) -> None:
    """Delete a user and all their associated data across collections."""
    await db.users.delete_many({"user_id": user_id})
    await db.user_sessions.delete_many({"user_id": user_id})
    await db.personal_details.delete_many({"user_id": user_id})
    await db.medical_details.delete_many({"user_id": user_id})
    await db.documents.delete_many({"user_id": user_id})
    await db.vitals.delete_many({"user_id": user_id})
    await db.alerts.delete_many({"user_id": user_id})
    await db.shadows.delete_many({"user_id": user_id})
    await db.geofences.delete_many({"user_id": user_id})
    await db.subscriptions.delete_many({"user_id": user_id})


@router.get("/stats")
async def stats(_admin=Depends(require_admin)):
    dealers = await db.released_ring_ids.distinct("dealer_name", {"dealer_name": {"$ne": None}})
    return {
        "rings_total": await db.released_ring_ids.count_documents({}),
        "rings_bound": await db.released_ring_ids.count_documents({"bound_user_id": {"$ne": None}}),
        "dealers": len(dealers),
        "users": await db.users.count_documents({}),
        "subscriptions": await db.subscriptions.count_documents({}),
        "vitals_readings": await db.vitals.count_documents({}),
        "documents": await db.documents.count_documents({"is_deleted": {"$ne": True}}),
        "alerts": await db.alerts.count_documents({}),
    }
