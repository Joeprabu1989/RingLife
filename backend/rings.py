"""Ring activation + mock OTP (Twilio placeholder)."""
from __future__ import annotations

import re
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, EmailStr

from db import db, utcnow

router = APIRouter(tags=["rings"])

RING_RE = re.compile(r"^RL-[A-Z0-9]{4,6}$")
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


@router.post("/rings/activate")
async def activate_ring(payload: RingActivateIn):
    ring_id = payload.ring_id.strip().upper()
    if not RING_RE.match(ring_id):
        raise HTTPException(400, "Invalid Ring ID format. Expected RL-XXXX.")
    ring = await db.released_ring_ids.find_one({"ring_id": ring_id}, {"_id": 0})
    if not ring:
        raise HTTPException(404, "Ring ID not found in released list")
    if ring.get("bound_user_id"):
        raise HTTPException(409, "Ring already activated by another account")
    # Move to PENDING (in-flight onboarding)
    await db.released_ring_ids.update_one(
        {"ring_id": ring_id},
        {"$set": {"status": "PENDING", "updated_at": utcnow().isoformat()}},
    )
    return {"ring_id": ring_id, "status": "PENDING", "released_at": ring.get("released_at")}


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
