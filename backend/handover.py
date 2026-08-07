"""Fall / SOS handover sheet — printable HTML at a public share URL.

Any bystander (paramedic, neighbour, family) can open the SMS link during a
fall event and immediately see: patient snapshot, vitals, current meds,
emergency meds, shadow contacts, ambulance number, last GPS.

Access is by opaque `share_token` per SOS session — no auth needed."""
from __future__ import annotations

import logging
import os
import uuid
from html import escape

from fastapi import APIRouter, HTTPException
from fastapi.responses import HTMLResponse

from db import db

logger = logging.getLogger("ringlife.handover")
router = APIRouter(tags=["handover"])


def _get_backend_base(request_host: str = "") -> str:
    return os.environ.get("APP_PUBLIC_URL", "").rstrip("/") or request_host


async def build_share_url(sos_id: str, share_token: str) -> str:
    base = os.environ.get("APP_PUBLIC_URL", "").rstrip("/")
    if not base:
        # Best-effort: try the frontend URL if we know it, else relative
        base = os.environ.get("PUBLIC_URL", "").rstrip("/") or ""
    return f"{base}/api/handover/{sos_id}?t={share_token}"


@router.get("/handover/{sos_id}", response_class=HTMLResponse)
async def handover_sheet(sos_id: str, t: str = ""):
    sos = await db.panic_sessions.find_one({"id": sos_id}, {"_id": 0})
    if not sos:
        raise HTTPException(404, "Not found")
    if not t or t != sos.get("share_token"):
        raise HTTPException(403, "Invalid or missing share token")

    uid = sos["user_id"]
    user = await db.users.find_one({"user_id": uid}, {"_id": 0}) or {}
    personal = await db.personal_details.find_one({"user_id": uid}, {"_id": 0}) or {}
    medical = await db.medical_details.find_one({"user_id": uid}, {"_id": 0}) or {}
    meds = await db.meds.find({"user_id": uid, "is_deleted": {"$ne": True}}, {"_id": 0}).to_list(50)
    shadows = await db.shadows.find({"user_id": uid, "is_deleted": {"$ne": True}}, {"_id": 0}).to_list(20)
    latest_vitals = await db.vitals.find_one({"user_id": uid}, {"_id": 0}, sort=[("created_at", -1)]) or {}

    emergency_meds = [m for m in meds if m.get("is_emergency")]
    daily_meds = [m for m in meds if not m.get("is_emergency")]
    ambulance = sos.get("ambulance") or {}
    first_loc = sos.get("first_location") or {}
    lat, lng = first_loc.get("lat"), first_loc.get("lng")

    def _row(label, value):
        if not value: return ""
        return f'<div class="row"><span class="lbl">{escape(str(label))}</span><span class="val">{escape(str(value))}</span></div>'

    def _med_pill(m, red=False):
        cls = "pill pill-red" if red else "pill"
        parts = [escape(m.get("name") or "?")]
        if m.get("dosage"): parts.append(escape(m["dosage"]))
        if m.get("frequency"): parts.append(escape(m["frequency"]))
        return f'<span class="{cls}">{" · ".join(parts)}</span>'

    gps_link = f"https://maps.google.com/?q={lat},{lng}" if (lat is not None and lng is not None) else ""
    gps_html = f'<a href="{escape(gps_link)}" target="_blank">Open in Maps</a>' if gps_link else "—"

    reason = sos.get("reason", "panic").upper()
    started = sos.get("started_at", "")

    html = f"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>RingLife Emergency Handover — {escape(user.get('name') or uid)}</title>
<style>
  * {{ box-sizing: border-box; }}
  body {{ font-family: -apple-system, "Segoe UI", Roboto, sans-serif; margin: 0; background: #f5f7fb; color: #0f172a; }}
  .wrap {{ max-width: 780px; margin: 0 auto; padding: 24px; }}
  .banner {{ background: linear-gradient(135deg, #dc2626, #991b1b); color: white; border-radius: 20px; padding: 24px; box-shadow: 0 8px 24px rgba(220,38,38,.25); }}
  .banner h1 {{ margin: 0; font-size: 32px; font-weight: 900; letter-spacing: -0.5px; }}
  .banner .tag {{ font-size: 12px; letter-spacing: .18em; text-transform: uppercase; opacity: .85; font-weight: 700; }}
  .banner .sub {{ margin-top: 6px; font-size: 14px; opacity: .95; }}
  .grid {{ display: grid; grid-template-columns: 1fr; gap: 12px; margin-top: 16px; }}
  @media (min-width: 640px) {{ .grid.two {{ grid-template-columns: 1fr 1fr; }} }}
  .card {{ background: white; border: 1px solid #e2e8f0; border-radius: 16px; padding: 16px 18px; }}
  .card h3 {{ margin: 0 0 10px 0; font-size: 12px; letter-spacing: .18em; text-transform: uppercase; color: #64748b; font-weight: 800; }}
  .row {{ display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px dashed #e2e8f0; font-size: 14px; }}
  .row:last-child {{ border-bottom: 0; }}
  .lbl {{ color: #64748b; }}
  .val {{ font-weight: 600; text-align: right; }}
  .pill {{ display: inline-block; margin: 3px 4px 3px 0; padding: 6px 10px; border-radius: 999px; background: #f1f5f9; border: 1px solid #e2e8f0; font-size: 13px; font-weight: 600; }}
  .pill-red {{ background: #fef2f2; border-color: #fecaca; color: #991b1b; }}
  .amb {{ background: linear-gradient(135deg, #fef2f2, #ffffff); border-color: #fecaca; }}
  .amb .phone {{ font-size: 28px; font-weight: 900; color: #991b1b; letter-spacing: 1px; margin-top: 4px; }}
  .btn {{ display: inline-block; margin-top: 8px; padding: 12px 18px; border-radius: 12px; background: #0f172a; color: white; font-weight: 700; text-decoration: none; }}
  @media print {{ body {{ background: white; }} .wrap {{ padding: 0; }} .btn {{ display: none; }} }}
  footer {{ margin-top: 20px; text-align: center; font-size: 11px; color: #94a3b8; }}
</style>
</head><body>
<div class="wrap">
  <div class="banner">
    <div class="tag">RingLife Emergency Handover</div>
    <h1>{escape(user.get('name') or uid)}</h1>
    <div class="sub">Reason: <b>{escape(reason)}</b> · Started {escape(started[:19].replace('T', ' '))} UTC</div>
  </div>

  <div class="grid two">
    <div class="card amb">
      <h3>Ambulance</h3>
      {("<div>" + escape(ambulance.get("provider") or ambulance.get("district") or "") + "</div><div class='phone'>" + escape(ambulance.get("phone") or "") + "</div>") if ambulance else "<div class='val'>Not configured for this district</div>"}
    </div>
    <div class="card">
      <h3>Last known location</h3>
      <div class="val" style="text-align:left; font-family: monospace;">{f"{lat:.5f}, {lng:.5f}" if (lat is not None and lng is not None) else "—"}</div>
      <div>{gps_html}</div>
    </div>
  </div>

  <div class="card" style="margin-top:12px;">
    <h3>Patient snapshot</h3>
    {_row("Age", personal.get("age"))}
    {_row("Gender", personal.get("gender"))}
    {_row("Blood group", medical.get("blood_group"))}
    {_row("District", personal.get("district") or personal.get("city"))}
    {_row("Address", personal.get("address"))}
    {_row("Chronic conditions", ", ".join(medical.get("chronic_conditions") or []))}
  </div>

  {"<div class='card' style='margin-top:12px;'><h3>Emergency / rescue meds</h3><div>" + "".join(_med_pill(m, red=True) for m in emergency_meds) + "</div></div>" if emergency_meds else ""}

  {"<div class='card' style='margin-top:12px;'><h3>Daily medications</h3><div>" + "".join(_med_pill(m) for m in daily_meds) + "</div></div>" if daily_meds else ""}

  <div class="card" style="margin-top:12px;">
    <h3>Latest vitals</h3>
    {_row("Heart rate", (str(int(latest_vitals["hr"])) + " bpm") if latest_vitals.get("hr") else None)}
    {_row("SpO₂", (str(int(latest_vitals["spo2"])) + "%") if latest_vitals.get("spo2") else None)}
    {_row("Temp", (str(latest_vitals["temp"]) + " °C") if latest_vitals.get("temp") else None)}
    {_row("Steps today", latest_vitals.get("steps"))}
  </div>

  <div class="card" style="margin-top:12px;">
    <h3>Shadow contacts</h3>
    {"".join(_row(s.get("relation") or s.get("name") or "Contact", (s.get("name") or "") + " — " + (s.get("mobile") or "")) for s in shadows) or "<div class='val'>None saved</div>"}
  </div>

  <a href="javascript:window.print()" class="btn">Print / Save PDF</a>

  <footer>RingLife · Emergency handover · {escape(sos_id[:8])}</footer>
</div></body></html>
"""
    return HTMLResponse(html)
