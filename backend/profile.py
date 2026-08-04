"""Personal + Medical profile endpoints."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from db import db, utcnow
from auth import current_user

router = APIRouter(tags=["profile"])


# Default medical thresholds (clinical reference ranges)
DEFAULT_THRESHOLDS = {
    "hr": {"low": 60, "high": 100, "critical_low": 45, "critical_high": 130, "unit": "bpm", "label": "Heart Rate"},
    "spo2": {"low": 95, "high": 100, "critical_low": 90, "critical_high": 100, "unit": "%", "label": "SpO2"},
    "bp_sys": {"low": 90, "high": 130, "critical_low": 80, "critical_high": 160, "unit": "mmHg", "label": "BP Systolic"},
    "bp_dia": {"low": 60, "high": 85, "critical_low": 50, "critical_high": 105, "unit": "mmHg", "label": "BP Diastolic"},
    "temp": {"low": 36.1, "high": 37.5, "critical_low": 35.0, "critical_high": 39.5, "unit": "°C", "label": "Temperature"},
    "sugar": {"low": 70, "high": 140, "critical_low": 55, "critical_high": 200, "unit": "mg/dL", "label": "Blood Sugar"},
}


class PersonalIn(BaseModel):
    full_name: str
    age: int = Field(ge=0, le=120)
    gender: str
    dob: Optional[str] = None
    address: Optional[str] = None
    pincode: Optional[str] = None
    city: Optional[str] = None
    district: Optional[str] = None
    state: Optional[str] = None
    country: Optional[str] = "India"
    lat: Optional[float] = None
    lng: Optional[float] = None


class MedicalIn(BaseModel):
    blood_group: Optional[str] = None
    use_default_thresholds: bool = True
    thresholds: Optional[dict] = None
    chronic_conditions: Optional[list] = None
    medications: Optional[list] = None
    notes: Optional[str] = None


@router.get("/thresholds/default")
async def default_thresholds():
    return DEFAULT_THRESHOLDS


@router.get("/profile/personal")
async def get_personal(user=Depends(current_user)):
    doc = await db.personal_details.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return doc or {}


@router.post("/profile/personal")
async def save_personal(payload: PersonalIn, user=Depends(current_user)):
    now = utcnow().isoformat()
    doc = payload.model_dump()
    doc["user_id"] = user["user_id"]
    doc["updated_at"] = now
    await db.personal_details.update_one(
        {"user_id": user["user_id"]},
        {"$set": doc, "$setOnInsert": {"created_at": now}},
        upsert=True,
    )
    return {"ok": True, "personal": doc}


@router.get("/profile/medical")
async def get_medical(user=Depends(current_user)):
    doc = await db.medical_details.find_one({"user_id": user["user_id"]}, {"_id": 0})
    if not doc:
        return {"use_default_thresholds": True, "thresholds": DEFAULT_THRESHOLDS}
    if doc.get("use_default_thresholds") or not doc.get("thresholds"):
        doc["thresholds"] = DEFAULT_THRESHOLDS
    return doc


@router.post("/profile/medical")
async def save_medical(payload: MedicalIn, user=Depends(current_user)):
    now = utcnow().isoformat()
    doc = payload.model_dump()
    if doc.get("use_default_thresholds") or not doc.get("thresholds"):
        doc["thresholds"] = DEFAULT_THRESHOLDS
    doc["user_id"] = user["user_id"]
    doc["updated_at"] = now
    await db.medical_details.update_one(
        {"user_id": user["user_id"]},
        {"$set": doc, "$setOnInsert": {"created_at": now}},
        upsert=True,
    )
    return {"ok": True, "medical": doc}
