"""Ambulance directory — admin CRUD + user-side lookup by district.

Used by the emergency flow: on panic/fall, we look up the ambulance number
that matches the user's saved district and include it in the SMS + IVR call
to shadow contacts, plus surface it on the dashboard alert card."""
from __future__ import annotations

import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from db import db, utcnow
from auth import current_user
from admin import require_admin

router = APIRouter(tags=["ambulance"])


# ---------- Models ----------
class AmbulanceIn(BaseModel):
    district: str = Field(min_length=2, max_length=80)
    state: Optional[str] = None
    phone: str = Field(min_length=3, max_length=20)
    provider: Optional[str] = None       # e.g. "108 Karnataka"
    notes: Optional[str] = None


class AmbulancePatch(BaseModel):
    district: Optional[str] = None
    state: Optional[str] = None
    phone: Optional[str] = None
    provider: Optional[str] = None
    notes: Optional[str] = None


def _norm_district(s: str) -> str:
    return (s or "").strip().lower()


# ---------- Public lookup (used by panic engine + frontend alert card) ----------
async def find_ambulance_for_district(district: Optional[str]) -> Optional[dict]:
    if not district:
        return None
    doc = await db.ambulance_directory.find_one(
        {"district_norm": _norm_district(district)}, {"_id": 0}
    )
    return doc


@router.get("/ambulance/lookup")
async def lookup(district: str, _user=Depends(current_user)):
    doc = await find_ambulance_for_district(district)
    return {"district": district, "match": doc}


# ---------- Admin CRUD ----------
@router.get("/admin/ambulance")
async def list_ambulance(_admin=Depends(require_admin), q: Optional[str] = None) -> dict:
    query = {}
    if q:
        query = {"$or": [
            {"district": {"$regex": q, "$options": "i"}},
            {"state":    {"$regex": q, "$options": "i"}},
            {"provider": {"$regex": q, "$options": "i"}},
        ]}
    total = await db.ambulance_directory.count_documents(query)
    docs = await db.ambulance_directory.find(query, {"_id": 0}).sort("district", 1).limit(500).to_list(500)
    return {"total": total, "items": docs}


@router.post("/admin/ambulance")
async def create_ambulance(payload: AmbulanceIn, _admin=Depends(require_admin)):
    now = utcnow().isoformat()
    doc = payload.model_dump()
    doc["district_norm"] = _norm_district(doc["district"])
    doc["id"] = str(uuid.uuid4())
    doc["updated_at"] = now
    # Upsert on district_norm — created_at only on first insert
    await db.ambulance_directory.update_one(
        {"district_norm": doc["district_norm"]},
        {"$set": doc, "$setOnInsert": {"created_at": now}},
        upsert=True,
    )
    saved = await db.ambulance_directory.find_one({"district_norm": doc["district_norm"]}, {"_id": 0})
    return {"created": True, "item": saved}


@router.patch("/admin/ambulance/{item_id}")
async def patch_ambulance(item_id: str, payload: AmbulancePatch, _admin=Depends(require_admin)):
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(400, "Nothing to update")
    if "district" in updates:
        updates["district_norm"] = _norm_district(updates["district"])
    updates["updated_at"] = utcnow().isoformat()
    res = await db.ambulance_directory.update_one({"id": item_id}, {"$set": updates})
    if res.matched_count == 0:
        raise HTTPException(404, "Not found")
    return {"updated": True}


@router.delete("/admin/ambulance/{item_id}")
async def delete_ambulance(item_id: str, _admin=Depends(require_admin)):
    res = await db.ambulance_directory.delete_one({"id": item_id})
    if res.deleted_count == 0:
        raise HTTPException(404, "Not found")
    return {"deleted": True}
