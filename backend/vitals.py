"""Vitals ingestion + alert engine + panic + geofence + simulator."""
from __future__ import annotations

import asyncio
import logging
import random
import uuid
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from db import db, utcnow
from auth import current_user
from profile import DEFAULT_THRESHOLDS

logger = logging.getLogger(__name__)
router = APIRouter(tags=["vitals"])


class GPS(BaseModel):
    lat: float
    lng: float
    accuracy_m: Optional[float] = None


class VitalsIn(BaseModel):
    user_id: Optional[str] = None
    hr: Optional[float] = None
    spo2: Optional[float] = None
    bp_sys: Optional[float] = None
    bp_dia: Optional[float] = None
    temp: Optional[float] = None
    sugar: Optional[float] = None
    steps: Optional[int] = None
    sleep_hours: Optional[float] = None
    gps: Optional[GPS] = None
    water_immersion: bool = False
    fall_detected: bool = False
    device_id: Optional[str] = None


class PanicIn(BaseModel):
    lat: Optional[float] = None
    lng: Optional[float] = None
    vehicle_number: Optional[str] = None
    note: Optional[str] = None


class GeofenceIn(BaseModel):
    enabled: bool
    center_lat: float
    center_lng: float
    radius_m: int = Field(ge=50, le=20000)
    label: Optional[str] = "Home"


def _status_for(metric: str, value: float, thresholds: Dict[str, Any]) -> str:
    t = thresholds.get(metric)
    if not t or value is None:
        return "unknown"
    if value <= t["critical_low"] or value >= t["critical_high"]:
        return "critical"
    if value < t["low"] or value > t["high"]:
        return "warning"
    return "normal"


async def _user_thresholds(user_id: str) -> Dict[str, Any]:
    med = await db.medical_details.find_one({"user_id": user_id}, {"_id": 0})
    if med and not med.get("use_default_thresholds", True) and med.get("thresholds"):
        merged = {**DEFAULT_THRESHOLDS, **med["thresholds"]}
        return merged
    return DEFAULT_THRESHOLDS


async def _emit_alert(user_id: str, kind: str, severity: str, message: str, meta: Optional[dict] = None):
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "kind": kind,
        "severity": severity,
        "message": message,
        "meta": meta or {},
        "acknowledged": False,
        "created_at": utcnow().isoformat(),
    }
    await db.alerts.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.post("/vitals/ingest")
async def ingest_vitals(payload: VitalsIn, user=Depends(current_user)):
    uid = user["user_id"]
    thresholds = await _user_thresholds(uid)
    now = utcnow().isoformat()

    reading = payload.model_dump()
    reading["user_id"] = uid
    reading["created_at"] = now

    # Compute per-metric status
    status = {}
    for metric in ("hr", "spo2", "bp_sys", "bp_dia", "temp", "sugar"):
        val = reading.get(metric)
        if val is not None:
            status[metric] = _status_for(metric, val, thresholds)
    reading["status"] = status
    await db.vitals.insert_one(reading)

    # Emit threshold-breach alerts
    for metric, s in status.items():
        if s == "critical":
            label = thresholds[metric]["label"]
            await _emit_alert(
                uid,
                kind=f"{metric}_critical",
                severity="critical",
                message=f"{label} is critical: {reading[metric]}{thresholds[metric]['unit']}",
                meta={"metric": metric, "value": reading[metric]},
            )
        elif s == "warning":
            label = thresholds[metric]["label"]
            await _emit_alert(
                uid,
                kind=f"{metric}_warning",
                severity="warning",
                message=f"{label} out of normal range: {reading[metric]}{thresholds[metric]['unit']}",
                meta={"metric": metric, "value": reading[metric]},
            )

    # Category-specific alerts + auto-panic for woman
    cat = user.get("category")
    if reading.get("fall_detected") and cat == "aged":
        await _emit_alert(uid, "fall_detected", "critical", "Fall detected — check on user immediately", {"gps": reading.get("gps")})
    if reading.get("water_immersion") and cat == "child":
        await _emit_alert(uid, "water_immersion", "critical", "Water immersion detected", {"gps": reading.get("gps")})

    # ---- Woman auto-panic triggers ----
    if cat == "woman":
        from panic import start_panic_session

        gps = reading.get("gps") or {}
        lat, lng = gps.get("lat"), gps.get("lng")

        # (a) Biometric distress: HR critical + SpO2 critical, or fall_detected
        critical_bio = (
            status.get("hr") == "critical" and status.get("spo2") == "critical"
        ) or reading.get("fall_detected")
        if critical_bio:
            await start_panic_session(uid, "auto_bio", lat, lng,
                                      extra={"reading_status": status})

        # (b) Active travel deviation OR dwell > 5 min at one place
        route = await db.travel_routes.find_one(
            {"user_id": uid, "is_active": True, "is_deleted": {"$ne": True}}, {"_id": 0}
        )
        if route and lat is not None and lng is not None:
            from math import radians, sin, cos, asin, sqrt, hypot
            import math

            def hav(lat1, lng1, lat2, lng2):
                R = 6371000
                a1, a2, a3, a4 = map(radians, [lat1, lng1, lat2, lng2])
                dlat = a3 - a1
                dlng = a4 - a2
                a = sin(dlat / 2) ** 2 + cos(a1) * cos(a3) * sin(dlng / 2) ** 2
                return 2 * R * asin(sqrt(a))

            def to_xy(la, ln, ref):
                x = math.radians(ln) * math.cos(math.radians(ref)) * 6371000
                y = math.radians(la) * 6371000
                return x, y

            ref = (route["from_lat"] + route["to_lat"]) / 2
            ax, ay = to_xy(route["from_lat"], route["from_lng"], ref)
            bx, by = to_xy(route["to_lat"], route["to_lng"], ref)
            px, py = to_xy(lat, lng, ref)
            dx, dy = bx - ax, by - ay
            seg2 = dx * dx + dy * dy
            if seg2 > 1e-6:
                t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / seg2))
                cx, cy = ax + t * dx, ay + t * dy
                dev = hypot(px - cx, py - cy)
            else:
                dev = hav(route["from_lat"], route["from_lng"], lat, lng)
            corridor = route.get("corridor_m", 200)
            if dev > corridor:
                await start_panic_session(uid, "auto_deviation", lat, lng,
                                          extra={"route_id": route["id"], "deviation_m": int(dev)})
            else:
                # Dwell check: previous readings in last 5 min all within 25m ?
                from datetime import datetime, timedelta
                cutoff = (utcnow() - timedelta(minutes=5)).isoformat()
                prev = await db.vitals.find(
                    {"user_id": uid, "created_at": {"$gte": cutoff}, "gps.lat": {"$ne": None}},
                    {"_id": 0, "gps": 1, "created_at": 1},
                ).sort("created_at", 1).to_list(60)
                if len(prev) >= 3:
                    ok_dwell = all(
                        hav(lat, lng, p["gps"]["lat"], p["gps"]["lng"]) < 25 for p in prev
                    )
                    span_min = (
                        datetime.fromisoformat(prev[-1]["created_at"]).timestamp()
                        - datetime.fromisoformat(prev[0]["created_at"]).timestamp()
                    ) / 60.0
                    if ok_dwell and span_min >= 5:
                        await start_panic_session(uid, "auto_dwell", lat, lng,
                                                  extra={"route_id": route["id"], "dwell_min": round(span_min, 1)})

    # Geofence breach (child) + Travel-route deviation (child)
    if reading.get("gps") and cat == "child":
        from math import radians, sin, cos, asin, sqrt

        def hav(lat1, lng1, lat2, lng2):
            R = 6371000
            lat1, lng1, lat2, lng2 = map(radians, [lat1, lng1, lat2, lng2])
            dlat = lat2 - lat1
            dlng = lng2 - lng1
            a = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlng / 2) ** 2
            return 2 * R * asin(sqrt(a))

        # Geofence
        gf = await db.geofences.find_one({"user_id": uid, "enabled": True}, {"_id": 0})
        if gf:
            dist = hav(gf["center_lat"], gf["center_lng"], reading["gps"]["lat"], reading["gps"]["lng"])
            if dist > gf["radius_m"]:
                await _emit_alert(uid, "geofence_breach", "warning",
                                  f"Outside safe zone (~{int(dist)}m from {gf.get('label','home')})",
                                  {"distance_m": int(dist), "gps": reading["gps"]})

        # Route deviation: distance from point to line segment (from → to)
        route = await db.travel_routes.find_one(
            {"user_id": uid, "is_active": True, "is_deleted": {"$ne": True}}, {"_id": 0}
        )
        if route:
            # Approximate segment distance via equirectangular projection (fine for short trips)
            import math
            gps = reading["gps"]
            def _to_xy(lat, lng, ref_lat):
                x = math.radians(lng) * math.cos(math.radians(ref_lat)) * 6371000
                y = math.radians(lat) * 6371000
                return x, y
            ref_lat = (route["from_lat"] + route["to_lat"]) / 2
            ax, ay = _to_xy(route["from_lat"], route["from_lng"], ref_lat)
            bx, by = _to_xy(route["to_lat"], route["to_lng"], ref_lat)
            px, py = _to_xy(gps["lat"], gps["lng"], ref_lat)
            dx, dy = bx - ax, by - ay
            seg_len2 = dx * dx + dy * dy
            if seg_len2 <= 1e-6:
                dist_m = hav(route["from_lat"], route["from_lng"], gps["lat"], gps["lng"])
            else:
                t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / seg_len2))
                cx, cy = ax + t * dx, ay + t * dy
                dist_m = math.hypot(px - cx, py - cy)
            corridor = route.get("corridor_m", 200)
            if dist_m > corridor:
                await _emit_alert(
                    uid, "route_deviation", "warning",
                    f"Off planned route to {route.get('label','trip')} (~{int(dist_m)}m from path)",
                    {"distance_m": int(dist_m), "gps": gps, "route_id": route["id"], "label": route.get("label")},
                )

    reading.pop("_id", None)
    return {"ingested": True, "status": status}


@router.get("/vitals/latest")
async def latest_vitals(user=Depends(current_user)):
    doc = await db.vitals.find_one(
        {"user_id": user["user_id"]}, {"_id": 0}, sort=[("created_at", -1)]
    )
    thresholds = await _user_thresholds(user["user_id"])
    return {"latest": doc, "thresholds": thresholds}


@router.get("/vitals/history")
async def history(user=Depends(current_user), limit: int = 50):
    docs = await db.vitals.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return docs


@router.post("/vitals/simulate")
async def simulate(user=Depends(current_user)):
    """Insert one realistic simulated reading for demo."""
    cat = user.get("category") or "aged"
    # Base normal values, with occasional excursions
    r = random.random()
    reading = VitalsIn(
        hr=round(random.gauss(78, 8), 1) if r < 0.7 else round(random.gauss(135, 5), 1),  # sometimes critical
        spo2=round(random.gauss(97, 1.2), 1) if r < 0.9 else round(random.gauss(89, 1), 1),
        bp_sys=round(random.gauss(118, 8), 0),
        bp_dia=round(random.gauss(78, 5), 0),
        temp=round(random.gauss(36.8, 0.3), 1),
        sugar=round(random.gauss(105, 15), 0) if cat == "aged" else None,
        steps=random.randint(30, 800),
        sleep_hours=round(random.gauss(6.8, 0.8), 1),
        gps=GPS(lat=12.9716 + random.uniform(-0.01, 0.01), lng=77.5946 + random.uniform(-0.01, 0.01)),
        water_immersion=(cat == "child" and random.random() < 0.05),
        fall_detected=(cat == "aged" and random.random() < 0.05),
        device_id="sim-ring-01",
    )
    return await ingest_vitals(reading, user)


@router.post("/panic")
async def panic(payload: PanicIn, user=Depends(current_user)):
    meta = payload.model_dump()
    uid = user["user_id"]
    alert = await _emit_alert(
        uid,
        kind="panic",
        severity="critical",
        message="PANIC triggered — dispatching shadow contacts & emergency response",
        meta=meta,
    )
    shadows = await db.shadows.find({"user_id": uid, "is_deleted": {"$ne": True}}, {"_id": 0}).to_list(50)
    # MOCKED — real Twilio SMS + IVR + 108 dispatch would happen here
    logger.info("PANIC for %s -> notifying %d shadows", uid, len(shadows))
    return {"alert": alert, "shadows_notified": len(shadows), "dispatch": "MOCKED — Twilio SMS/IVR + 108 hook"}


@router.get("/alerts")
async def alerts(user=Depends(current_user), limit: int = 30):
    return await db.alerts.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(limit)


@router.post("/alerts/{alert_id}/ack")
async def ack_alert(alert_id: str, user=Depends(current_user)):
    res = await db.alerts.update_one(
        {"id": alert_id, "user_id": user["user_id"]},
        {"$set": {"acknowledged": True, "acknowledged_at": utcnow().isoformat()}},
    )
    if res.matched_count == 0:
        raise HTTPException(404, "Not found")
    return {"ok": True}


@router.post("/geofence")
async def set_geofence(payload: GeofenceIn, user=Depends(current_user)):
    now = utcnow().isoformat()
    doc = payload.model_dump()
    doc["user_id"] = user["user_id"]
    doc["updated_at"] = now
    await db.geofences.update_one(
        {"user_id": user["user_id"]},
        {"$set": doc, "$setOnInsert": {"created_at": now}},
        upsert=True,
    )
    return {"ok": True, "geofence": doc}


@router.get("/geofence")
async def get_geofence(user=Depends(current_user)):
    return await db.geofences.find_one({"user_id": user["user_id"]}, {"_id": 0}) or {}
