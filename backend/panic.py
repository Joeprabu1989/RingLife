"""Panic (SOS) session management + audio evidence upload."""
from __future__ import annotations

import logging
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel

from auth import current_user
from db import db, utcnow

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/panic", tags=["panic"])


class PanicStartIn(BaseModel):
    reason: str = "manual"  # 'manual' | 'auto_bio' | 'auto_dwell' | 'auto_deviation'
    lat: Optional[float] = None
    lng: Optional[float] = None
    note: Optional[str] = None
    vehicle_number: Optional[str] = None


class PanicTickIn(BaseModel):
    sos_id: str
    lat: float
    lng: float
    accuracy_m: Optional[float] = None


async def _emit_critical_alert(user_id: str, kind: str, message: str, meta: dict) -> dict:
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "kind": kind,
        "severity": "critical",
        "message": message,
        "meta": meta,
        "acknowledged": False,
        "created_at": utcnow().isoformat(),
    }
    await db.alerts.insert_one(doc)
    return doc


async def start_panic_session(user_id: str, reason: str, lat: Optional[float], lng: Optional[float],
                              extra: Optional[dict] = None) -> dict:
    """Create a panic session. Idempotent — if an active session exists, return it.
    Dispatches Twilio SMS + IVR voice call to every shadow contact and looks up
    the ambulance number for the user's district."""
    active = await db.panic_sessions.find_one({"user_id": user_id, "ended_at": None}, {"_id": 0})
    if active:
        return active

    from twilio_client import send_sms, place_ivr_call, maps_link
    from ambulance import find_ambulance_for_district

    now = utcnow()

    # ---- Resolve user context (name, district, ambulance number) ----
    user_doc = await db.users.find_one({"user_id": user_id}, {"_id": 0}) or {}
    personal = await db.personal_details.find_one({"user_id": user_id}, {"_id": 0}) or {}
    display_name = user_doc.get("name") or user_id
    district = personal.get("district") or personal.get("city") or personal.get("state")
    ambulance = await find_ambulance_for_district(district)

    reason_label = {
        "manual": "MANUAL PANIC",
        "auto_bio": "AUTO-PANIC (biometric distress)",
        "auto_dwell": "AUTO-PANIC (no movement 5+ min)",
        "auto_deviation": "AUTO-PANIC (off planned route)",
        "fall": "FALL DETECTED",
    }.get(reason, "PANIC")

    # Generate a per-session share token so bystanders can open the handover URL from the SMS
    import secrets as _sec
    share_token = _sec.token_urlsafe(24)
    import os as _os
    public_base = (_os.environ.get("APP_PUBLIC_URL") or "").rstrip("/")
    handover_url = f"{public_base}/api/handover/{{sid}}?t={share_token}" if public_base else ""

    sos = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "reason": reason,
        "started_at": now.isoformat(),
        "ended_at": None,
        "first_location": {"lat": lat, "lng": lng} if lat is not None and lng is not None else None,
        "location_pings": [{"lat": lat, "lng": lng, "at": now.isoformat()}] if lat is not None and lng is not None else [],
        "media_clips": [],
        "shadows_notified": 0,
        "ambulance": ambulance,
        "share_token": share_token,
        "handover_url": handover_url.format(sid="__id__") if handover_url else None,
        "dispatch_log": [],
        "meta": extra or {},
    }
    sos["handover_url"] = handover_url.format(sid=sos["id"]) if handover_url else None
    await db.panic_sessions.insert_one(sos)

    # ---- Build the message ----
    gps_link = maps_link(lat, lng)
    amb_line = f" Ambulance ({ambulance.get('provider') or ambulance.get('district','')}): {ambulance.get('phone')}." if ambulance else ""
    handover_line = f" Details: {sos['handover_url']}" if sos.get("handover_url") else ""
    sms_body = (
        f"RingLife EMERGENCY — {reason_label}. {display_name} needs help NOW."
        f"{(' Location: ' + gps_link) if gps_link else ''}"
        f"{amb_line}{handover_line} — RingLife"
    )
    ivr_body = (
        f"Ring life emergency alert. {display_name} has triggered {reason_label}. "
        f"Please check on them immediately. "
        f"{('Location has been sent to your phone by SMS. ') if gps_link else ''}"
        f"{('Call ambulance ' + str(ambulance.get('phone')) + ' if the person cannot respond. ') if ambulance else ''}"
    )

    # ---- Dispatch to every shadow contact ----
    shadows = await db.shadows.find({"user_id": user_id, "is_deleted": {"$ne": True}}, {"_id": 0}).to_list(50)
    dispatch_log = []
    for s in shadows:
        target = (s.get("mobile") or "").strip()
        if not target:
            continue
        sms_result = send_sms(target, sms_body)
        call_result = place_ivr_call(target, ivr_body, loop=2)
        dispatch_log.append({
            "shadow_id": s.get("id"),
            "shadow_name": s.get("name"),
            "to": target,
            "sms": sms_result,
            "call": call_result,
        })

    logger.warning("PANIC session %s (reason=%s) — dispatched to %d shadow(s)",
                   sos["id"], reason, len(dispatch_log))

    await db.panic_sessions.update_one(
        {"id": sos["id"]},
        {"$set": {"shadows_notified": len(dispatch_log), "dispatch_log": dispatch_log}},
    )
    sos["shadows_notified"] = len(dispatch_log)
    sos["dispatch_log"] = dispatch_log

    # Timeline alert
    await _emit_critical_alert(
        user_id,
        kind=f"panic_{reason}",
        message={
            "manual": "PANIC triggered manually — help dispatched",
            "auto_bio": "AUTO-PANIC — biometric distress detected",
            "auto_dwell": "AUTO-PANIC — no motion for 5+ min",
            "auto_deviation": "AUTO-PANIC — off planned route",
            "fall": "FALL detected — emergency contacts notified",
        }.get(reason, "PANIC triggered"),
        meta={
            "sos_id": sos["id"],
            "shadows_notified": len(dispatch_log),
            "lat": lat, "lng": lng,
            "ambulance": ambulance,
        },
    )

    return sos


@router.post("/start")
async def panic_start(payload: PanicStartIn, user=Depends(current_user)):
    extra = {}
    if payload.note:
        extra["note"] = payload.note
    if payload.vehicle_number:
        extra["vehicle_number"] = payload.vehicle_number
    sos = await start_panic_session(user["user_id"], payload.reason, payload.lat, payload.lng, extra)
    sos.pop("_id", None)
    return {
        "sos": sos,
        "dispatch": "MOCKED — Twilio SMS/IVR + 108 hook (will activate once keys are wired)",
    }


@router.post("/fall")
async def panic_fall(payload: PanicStartIn, user=Depends(current_user)):
    """Auto-triggered when the ring/app confirms a fall. Same pipeline as
    manual panic but tagged with reason='fall' so shadows and dashboard see
    the right message and severity."""
    extra = {"note": payload.note} if payload.note else {}
    sos = await start_panic_session(user["user_id"], "fall", payload.lat, payload.lng, extra)
    sos.pop("_id", None)
    return {
        "sos": sos,
        "dispatched": sos.get("shadows_notified", 0),
        "ambulance": sos.get("ambulance"),
    }


@router.post("/tick")
async def panic_tick(payload: PanicTickIn, user=Depends(current_user)):
    sos = await db.panic_sessions.find_one({"id": payload.sos_id, "user_id": user["user_id"]}, {"_id": 0})
    if not sos:
        raise HTTPException(404, "SOS not found")
    if sos.get("ended_at"):
        raise HTTPException(400, "SOS already ended")
    ping = {"lat": payload.lat, "lng": payload.lng, "at": utcnow().isoformat()}
    await db.panic_sessions.update_one(
        {"id": payload.sos_id},
        {"$push": {"location_pings": ping}},
    )
    return {"ok": True, "pings": len(sos.get("location_pings", [])) + 1}


@router.post("/media")
async def panic_media(
    sos_id: str = Form(...),
    file: UploadFile = File(...),
    user=Depends(current_user),
):
    """Store an audio/video evidence clip. Uses same object storage as documents."""
    sos = await db.panic_sessions.find_one({"id": sos_id, "user_id": user["user_id"]}, {"_id": 0})
    if not sos:
        raise HTTPException(404, "SOS not found")
    from storage_client import build_path, put_object
    data = await file.read()
    if len(data) > 25 * 1024 * 1024:
        raise HTTPException(400, "Clip too large (25MB max)")
    path = build_path(user["user_id"], file.filename or f"sos.{sos_id[:8]}.webm")
    try:
        result = put_object(path, data, file.content_type or "audio/webm")
    except Exception as e:
        logger.exception("Media upload failed: %s", e)
        raise HTTPException(500, "Upload failed")
    clip = {
        "id": str(uuid.uuid4()),
        "path": result["path"],
        "content_type": file.content_type,
        "size": len(data),
        "at": utcnow().isoformat(),
    }
    await db.panic_sessions.update_one({"id": sos_id}, {"$push": {"media_clips": clip}})
    return {"ok": True, "clip": clip}


@router.post("/stop")
async def panic_stop(sos_id: Optional[str] = None, user=Depends(current_user)):
    query = {"user_id": user["user_id"], "ended_at": None}
    if sos_id:
        query["id"] = sos_id
    res = await db.panic_sessions.update_one(query, {"$set": {"ended_at": utcnow().isoformat()}})
    if res.matched_count == 0:
        raise HTTPException(404, "No active SOS")
    return {"ok": True}


@router.get("/active")
async def panic_active(user=Depends(current_user)):
    """Return the user's currently active SOS session, if any."""
    sos = await db.panic_sessions.find_one({"user_id": user["user_id"], "ended_at": None}, {"_id": 0})
    return {"active": sos}
