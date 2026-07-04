"""Category selection + plan / mock Razorpay subscription."""
from __future__ import annotations

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from db import db, utcnow
from auth import current_user

router = APIRouter(tags=["plans"])


CATEGORIES = {
    "child": {
        "name": "Child",
        "tagline": "Safety first for growing kids",
        "features": [
            "Geofencing with adjustable radius",
            "Water immersion detection",
            "Travel mode for school & outings",
            "Live location share with parents",
        ],
        "vitals": ["hr", "spo2", "temp", "steps", "gps"],
    },
    "woman": {
        "name": "Woman",
        "tagline": "Emergency ready, always",
        "features": [
            "One-tap panic with live location",
            "Vehicle number verification",
            "Cab/travel monitoring",
            "Silent alert to shadow contacts",
        ],
        "vitals": ["hr", "spo2", "bp", "temp", "steps", "gps"],
    },
    "aged": {
        "name": "Aged",
        "tagline": "Health guardian for seniors",
        "features": [
            "Fall detection & auto-alert",
            "Chronic condition overlays (BP, sugar)",
            "Medication reminders",
            "24/7 vitals monitoring",
        ],
        "vitals": ["hr", "spo2", "bp", "temp", "sleep", "sugar"],
    },
}


PLANS = {
    "live_well": {
        "code": "live_well",
        "name": "Live Well",
        "price_inr": 0,
        "billing": "Free forever",
        "features": [
            "Live + latest vitals",
            "Single dashboard",
            "1 shadow contact",
            "Threshold alerts (in-app)",
        ],
        "paid": False,
    },
    "live_safe": {
        "code": "live_safe",
        "name": "Live Safe",
        "price_inr": 499,
        "billing": "per month",
        "features": [
            "Everything in Live Well",
            "Up to 5 shadow contacts",
            "SMS + IVR emergency dispatch",
            "AI report summaries",
            "108 emergency hook",
            "Advanced threshold customisation",
        ],
        "paid": True,
    },
}


class CategoryIn(BaseModel):
    category: str  # 'child' | 'woman' | 'aged'


class PlanSubscribeIn(BaseModel):
    plan_code: str  # 'live_well' | 'live_safe'


@router.get("/categories")
async def list_categories():
    return list(CATEGORIES.values() if False else [{"code": k, **v} for k, v in CATEGORIES.items()])


@router.get("/plans")
async def list_plans():
    return list(PLANS.values())


@router.post("/category/select")
async def select_category(payload: CategoryIn, user=Depends(current_user)):
    if payload.category not in CATEGORIES:
        raise HTTPException(400, "Unknown category")
    await db.users.update_one(
        {"user_id": user["user_id"]},
        {"$set": {"category": payload.category, "updated_at": utcnow().isoformat()}},
    )
    return {"category": payload.category, "details": CATEGORIES[payload.category]}


@router.post("/plan/subscribe")
async def subscribe(payload: PlanSubscribeIn, user=Depends(current_user)):
    if payload.plan_code not in PLANS:
        raise HTTPException(400, "Unknown plan")
    plan = PLANS[payload.plan_code]

    subscription = {
        "id": str(uuid.uuid4()),
        "user_id": user["user_id"],
        "plan_code": payload.plan_code,
        "amount_inr": plan["price_inr"],
        "status": "ACTIVE",
        "provider": "razorpay-mock" if plan["paid"] else "free",
        "provider_payment_id": f"pay_mock_{uuid.uuid4().hex[:12]}" if plan["paid"] else None,
        "created_at": utcnow().isoformat(),
    }
    await db.subscriptions.insert_one(subscription)
    await db.users.update_one(
        {"user_id": user["user_id"]},
        {"$set": {"plan": payload.plan_code, "updated_at": utcnow().isoformat()}},
    )
    subscription.pop("_id", None)
    return {"subscription": subscription, "plan": plan, "note": ("MOCKED Razorpay payment" if plan["paid"] else None)}


@router.get("/subscription")
async def get_subscription(user=Depends(current_user)):
    sub = await db.subscriptions.find_one(
        {"user_id": user["user_id"]}, {"_id": 0}, sort=[("created_at", -1)]
    )
    plan_code = (sub or {}).get("plan_code") or user.get("plan")
    plan = PLANS.get(plan_code) if plan_code else None
    return {"subscription": sub, "plan": plan}
