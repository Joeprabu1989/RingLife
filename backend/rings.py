"""Ring activation + mock OTP (Twilio placeholder)."""
from __future__ import annotations

import re
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, EmailStr

from db import db, utcnow

router = APIRouter(tags=["rings"])

RING_RE = re.compile(r"^RL-\d{6}$")
MOCK_OTP = "123456"


class RingActivateIn(BaseModel):
    ring_id: str


class OtpSendIn(BaseModel):
    channel: str  # 'mobile' | 'email'
    destination: str  # phone or email


class OtpVerifyIn(BaseModel):
    channel: str
    destination: str
    code: str


@router.get("/rings/{ring_id}/status")
async def ring_status(ring_id: str):
    """Look up a ring's activation state directly from the DB (used by the
    activation UI to give live feedback before submitting)."""
    ring_id = ring_id.strip().upper()
    if not RING_RE.match(ring_id):
        return {"ring_id": ring_id, "exists": False, "valid_format": False}
    ring = await db.released_ring_ids.find_one({"ring_id": ring_id}, {"_id": 0})
    if not ring:
        return {"ring_id": ring_id, "exists": False, "valid_format": True}
    return {
        "ring_id": ring_id,
        "exists": True,
        "valid_format": True,
        "status": ring.get("status", "NEW"),
        "already_bound": bool(ring.get("bound_user_id")),
        "released_at": ring.get("released_at"),
    }


@router.post("/rings/activate")
async def activate_ring(payload: RingActivateIn):
    ring_id = payload.ring_id.strip().upper()
    if not RING_RE.match(ring_id):
        raise HTTPException(400, "Invalid Ring ID format. Expected RL-NNNNNN (6 digits).")
    ring = await db.released_ring_ids.find_one({"ring_id": ring_id}, {"_id": 0})
    if not ring:
        raise HTTPException(404, "Ring ID not found. Please check the code printed on your ring's case.")
    if ring.get("bound_user_id"):
        raise HTTPException(409, "Ring already activated by another account")
    # NOTE: we intentionally do NOT flip status to PENDING here. Doing so
    # left stale PENDING rings whenever a user abandoned signup mid-flow.
    # The ring stays NEW until /auth/register successfully binds it, at
    # which point it becomes ACTIVE.
    return {"ring_id": ring_id, "status": ring.get("status", "NEW"), "released_at": ring.get("released_at")}


@router.post("/otp/send")
async def otp_send(payload: OtpSendIn):
    if payload.channel not in ("mobile", "email"):
        raise HTTPException(400, "channel must be 'mobile' or 'email'")
    if not payload.destination:
        raise HTTPException(400, "destination required")
    # MOCKED — in production this dispatches via Twilio SMS / Email.
    await db.otp_log.insert_one(
        {
            "channel": payload.channel,
            "destination": payload.destination,
            "code": MOCK_OTP,
            "created_at": utcnow().isoformat(),
            "verified": False,
        }
    )
    return {
        "sent": True,
        "channel": payload.channel,
        "destination": payload.destination,
        "mock_code": MOCK_OTP,  # exposed only in dev / mock mode
        "note": "MOCKED — real Twilio integration deferred. Use 123456 to verify.",
    }


@router.post("/otp/verify")
async def otp_verify(payload: OtpVerifyIn):
    if payload.code != MOCK_OTP:
        raise HTTPException(400, "Invalid OTP")
    await db.otp_log.update_many(
        {"channel": payload.channel, "destination": payload.destination, "verified": False},
        {"$set": {"verified": True, "verified_at": utcnow().isoformat()}},
    )
    return {"verified": True}
