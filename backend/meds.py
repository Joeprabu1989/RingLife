"""Patient medicine list + AI-powered medicine-strip scanner.

Endpoints (all under /api):
- GET    /meds                    — list current user's meds
- POST   /meds                    — create manually
- POST   /meds/scan               — upload strip image → AI extracts name + dosage → save
- PATCH  /meds/{id}               — edit (name, dosage, is_emergency, freq, notes)
- DELETE /meds/{id}
- GET    /meds/emergency          — shortcut: only meds flagged is_emergency=True
"""
from __future__ import annotations

import base64
import json
import logging
import os
import re
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from db import db, utcnow
from auth import current_user

logger = logging.getLogger("ringlife.meds")
router = APIRouter(tags=["meds"])

ALLOWED_IMG = {"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"}


class MedIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    dosage: Optional[str] = None
    frequency: Optional[str] = None
    is_emergency: bool = False
    notes: Optional[str] = None
    generic_name: Optional[str] = None


class MedPatch(BaseModel):
    name: Optional[str] = None
    dosage: Optional[str] = None
    frequency: Optional[str] = None
    is_emergency: Optional[bool] = None
    notes: Optional[str] = None
    generic_name: Optional[str] = None


async def _to_out(d: dict) -> dict:
    d.pop("_id", None)
    return d


@router.get("/meds")
async def list_meds(user=Depends(current_user)):
    docs = await db.meds.find(
        {"user_id": user["user_id"], "is_deleted": {"$ne": True}}, {"_id": 0}
    ).sort([("is_emergency", -1), ("created_at", -1)]).to_list(200)
    return docs


@router.get("/meds/emergency")
async def list_emergency_meds(user=Depends(current_user)):
    docs = await db.meds.find(
        {"user_id": user["user_id"], "is_emergency": True, "is_deleted": {"$ne": True}},
        {"_id": 0},
    ).sort("name", 1).to_list(50)
    return docs


@router.post("/meds")
async def create_med(payload: MedIn, user=Depends(current_user)):
    now = utcnow().isoformat()
    doc = payload.model_dump()
    doc.update({
        "id": str(uuid.uuid4()),
        "user_id": user["user_id"],
        "source": "manual",
        "is_deleted": False,
        "created_at": now,
        "updated_at": now,
    })
    await db.meds.insert_one(doc)
    return await _to_out(doc)


@router.patch("/meds/{med_id}")
async def patch_med(med_id: str, payload: MedPatch, user=Depends(current_user)):
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(400, "Nothing to update")
    updates["updated_at"] = utcnow().isoformat()
    res = await db.meds.update_one(
        {"id": med_id, "user_id": user["user_id"]}, {"$set": updates},
    )
    if res.matched_count == 0:
        raise HTTPException(404, "Not found")
    return {"updated": True}


@router.delete("/meds/{med_id}")
async def delete_med(med_id: str, user=Depends(current_user)):
    res = await db.meds.update_one(
        {"id": med_id, "user_id": user["user_id"]},
        {"$set": {"is_deleted": True, "updated_at": utcnow().isoformat()}},
    )
    if res.matched_count == 0:
        raise HTTPException(404, "Not found")
    return {"deleted": True}


# ---------- AI SCAN ----------
def _extract_json(text: str) -> Optional[dict]:
    """Grab the first {...} JSON block from Claude's response."""
    if not text:
        return None
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        return None
    try:
        return json.loads(m.group(0))
    except Exception:
        return None


@router.post("/meds/scan")
async def scan_med(
    file: UploadFile = File(...),
    is_emergency: bool = Form(False),
    user=Depends(current_user),
):
    """Take a photo of a medicine strip, AI extracts name + dosage, saves it."""
    ctype = file.content_type or ""
    if ctype not in ALLOWED_IMG:
        raise HTTPException(400, "Please upload a JPG/PNG/WEBP/HEIC image of the medicine strip")
    data = await file.read()
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(400, "Image too large (max 8MB)")

    api_key = os.environ.get("EMERGENT_LLM_KEY")
    if not api_key:
        raise HTTPException(500, "AI key missing")

    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent
    except Exception as e:
        logger.error("emergentintegrations import failed: %s", e)
        raise HTTPException(500, "AI scanning unavailable")

    system = (
        "You are a pharmacist assistant. The user shows you a photograph of a medicine strip, "
        "blister pack, or bottle label. Extract the drug details and reply STRICTLY as compact JSON "
        'with keys: name, generic_name, dosage, frequency (leave blank if unclear), '
        'is_emergency (true only if this is clearly a rescue/emergency drug like nitroglycerin, epinephrine, '
        'salbutamol inhaler, insulin, aspirin 300mg tablets, ORS, etc), confidence (0-1). '
        'Example: {"name":"Metformin","generic_name":"Metformin HCl","dosage":"500 mg","frequency":"","is_emergency":false,"confidence":0.92}. '
        "If the image is unreadable or not a medicine, reply: {\"error\":\"unreadable\"}."
    )

    try:
        chat = (
            LlmChat(api_key=api_key, session_id=f"medscan-{uuid.uuid4().hex[:8]}", system_message=system)
            .with_model("anthropic", "claude-sonnet-4-5-20250929")
        )
        b64 = base64.b64encode(data).decode()
        msg = UserMessage(
            text="Extract the drug details from this medicine photo. Reply as JSON only.",
            image_contents=[ImageContent(base64=b64, mime_type=ctype)],
        )
        raw = str(await chat.send_message(msg)).strip()
    except Exception as e:
        logger.exception("Medicine scan AI failed: %s", e)
        raise HTTPException(502, f"AI scan failed: {e.__class__.__name__}")

    parsed = _extract_json(raw) or {}
    if parsed.get("error") or not parsed.get("name"):
        raise HTTPException(
            422,
            f"Could not read the medicine — try a clearer photo. AI said: {raw[:180]}",
        )

    now = utcnow().isoformat()
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user["user_id"],
        "name": str(parsed.get("name"))[:120].strip(),
        "generic_name": (parsed.get("generic_name") or "")[:120].strip() or None,
        "dosage": (parsed.get("dosage") or "")[:60].strip() or None,
        "frequency": (parsed.get("frequency") or "")[:60].strip() or None,
        "is_emergency": bool(is_emergency or parsed.get("is_emergency", False)),
        "notes": None,
        "source": "scan",
        "confidence": float(parsed.get("confidence") or 0.0),
        "raw_ai": raw[:400],
        "is_deleted": False,
        "created_at": now,
        "updated_at": now,
    }
    await db.meds.insert_one(doc)
    return await _to_out(doc)
