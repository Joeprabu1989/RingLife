"""Child-mode routes: travel routes CRUD + free geocoding via Nominatim."""
from __future__ import annotations

import logging
import uuid
from typing import Optional

import requests
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from auth import current_user
from db import db, utcnow

logger = logging.getLogger(__name__)

router = APIRouter(tags=["child"])


class GeoPoint(BaseModel):
    lat: float
    lng: float
    label: Optional[str] = None


class TravelRouteIn(BaseModel):
    label: str = Field(min_length=1, max_length=64)
    frm: GeoPoint  # 'from' is reserved in some contexts; use frm alias
    to: GeoPoint
    corridor_m: int = Field(default=200, ge=50, le=2000)
    is_active: bool = True


@router.get("/geo/search")
async def geo_search(q: str, limit: int = 5):
    """Free geocoding via OpenStreetMap Nominatim (no API key)."""
    if not q or len(q.strip()) < 3:
        return {"results": []}
    try:
        resp = requests.get(
            "https://nominatim.openstreetmap.org/search",
            params={"q": q, "format": "json", "limit": max(1, min(limit, 10)), "addressdetails": 0},
            headers={"User-Agent": "RingLife/1.0 (contact@ringlife.app)"},
            timeout=10,
        )
        resp.raise_for_status()
        rows = resp.json()
        return {
            "results": [
                {
                    "label": r.get("display_name"),
                    "lat": float(r["lat"]),
                    "lng": float(r["lon"]),
                    "type": r.get("type"),
                }
                for r in rows
            ]
        }
    except Exception as e:
        logger.warning("Nominatim failed: %s", e)
        return {"results": [], "error": "Geocoding unavailable — try again in a moment."}


@router.get("/child/travel")
async def list_travel(user=Depends(current_user)):
    docs = await db.travel_routes.find(
        {"user_id": user["user_id"], "is_deleted": {"$ne": True}}, {"_id": 0}
    ).sort("created_at", -1).to_list(50)
    return docs


@router.post("/child/travel")
async def save_travel(payload: TravelRouteIn, user=Depends(current_user)):
    now = utcnow().isoformat()
    # If this route is active, deactivate all others (only one active at a time)
    if payload.is_active:
        await db.travel_routes.update_many(
            {"user_id": user["user_id"], "is_deleted": {"$ne": True}},
            {"$set": {"is_active": False}},
        )
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user["user_id"],
        "label": payload.label,
        "from_lat": payload.frm.lat,
        "from_lng": payload.frm.lng,
        "from_label": payload.frm.label,
        "to_lat": payload.to.lat,
        "to_lng": payload.to.lng,
        "to_label": payload.to.label,
        "corridor_m": payload.corridor_m,
        "is_active": payload.is_active,
        "is_deleted": False,
        "created_at": now,
        "updated_at": now,
    }
    await db.travel_routes.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.post("/child/travel/{route_id}/activate")
async def activate_travel(route_id: str, user=Depends(current_user)):
    r = await db.travel_routes.find_one(
        {"id": route_id, "user_id": user["user_id"], "is_deleted": {"$ne": True}}, {"_id": 0}
    )
    if not r:
        raise HTTPException(404, "Not found")
    await db.travel_routes.update_many(
        {"user_id": user["user_id"], "is_deleted": {"$ne": True}},
        {"$set": {"is_active": False}},
    )
    await db.travel_routes.update_one(
        {"id": route_id}, {"$set": {"is_active": True, "updated_at": utcnow().isoformat()}}
    )
    return {"ok": True}


@router.post("/child/travel/{route_id}/deactivate")
async def deactivate_travel(route_id: str, user=Depends(current_user)):
    res = await db.travel_routes.update_one(
        {"id": route_id, "user_id": user["user_id"]},
        {"$set": {"is_active": False, "updated_at": utcnow().isoformat()}},
    )
    if res.matched_count == 0:
        raise HTTPException(404, "Not found")
    return {"ok": True}


@router.delete("/child/travel/{route_id}")
async def delete_travel(route_id: str, user=Depends(current_user)):
    res = await db.travel_routes.update_one(
        {"id": route_id, "user_id": user["user_id"]},
        {"$set": {"is_deleted": True, "updated_at": utcnow().isoformat()}},
    )
    if res.matched_count == 0:
        raise HTTPException(404, "Not found")
    return {"deleted": True}
