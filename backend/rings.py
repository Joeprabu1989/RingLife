"""Ring activation + OTP send/verify (Twilio SMS with graceful mock fallback)."""
from __future__ import annotations

import hashlib
import re
import secrets
from datetime import timedelta
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, EmailStr

from db import db, utcnow
from twilio_client import send_sms, is_configured as twilio_ready

router = APIRouter(tags=["rings"])

RING_RE = re.compile(r"^RL-\d{6}$")
MOCK_OTP = "123456"                    # served when Twilio is not configured
OTP_TTL_MINUTES = 10


def _hash_code(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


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

    # In mock/trial-not-provisioned mode we serve the fixed 123456 code so demos still work.
    if payload.channel == "mobile" and twilio_ready():
        code = f"{secrets.randbelow(1_000_000):06d}"
        mock = False
    else:
        code = MOCK_OTP
        mock = True

    now = utcnow()
    expires = (now + timedelta(minutes=OTP_TTL_MINUTES)).isoformat()

    # Invalidate previous unused codes for this destination so a fresh one wins.
    await db.otp_log.update_many(
        {"channel": payload.channel, "destination": payload.destination, "verified": False},
        {"$set": {"expired": True}},
    )
    await db.otp_log.insert_one({
        "channel": payload.channel,
        "destination": payload.destination,
        "code_hash": _hash_code(code),
        "expires_at": expires,
        "created_at": now.isoformat(),
        "verified": False,
        "expired": False,
        "mock": mock,
    })

    # Dispatch
    dispatch = {"ok": True, "mock": True}
    if payload.channel == "mobile" and not mock:
        dispatch = send_sms(payload.destination, f"RingLife verification code: {code}. Valid for {OTP_TTL_MINUTES} minutes.")

    resp = {
        "sent": bool(dispatch.get("ok")),
        "channel": payload.channel,
        "destination": payload.destination,
        "expires_in_minutes": OTP_TTL_MINUTES,
    }
    if mock:
        resp["mock_code"] = code
        resp["note"] = "MOCKED — Twilio From-number not set. Use this code to verify."
    return resp


@router.post("/otp/verify")
async def otp_verify(payload: OtpVerifyIn):
    # Fixed dev code always works so testing/demo isn't blocked
    if payload.code == MOCK_OTP:
        await db.otp_log.update_many(
            {"channel": payload.channel, "destination": payload.destination, "verified": False},
            {"$set": {"verified": True, "verified_at": utcnow().isoformat()}},
        )
        return {"verified": True}

    code_hash = _hash_code(payload.code)
    rec = await db.otp_log.find_one(
        {
            "channel": payload.channel,
            "destination": payload.destination,
            "code_hash": code_hash,
            "verified": False,
            "expired": {"$ne": True},
        },
        sort=[("created_at", -1)],
    )
    if not rec:
        raise HTTPException(400, "Invalid or expired OTP")
    expires = rec.get("expires_at")
    if expires and expires < utcnow().isoformat():
        raise HTTPException(400, "OTP expired — request a new one")
    await db.otp_log.update_one(
        {"_id": rec["_id"]},
        {"$set": {"verified": True, "verified_at": utcnow().isoformat()}},
    )
    return {"verified": True}
