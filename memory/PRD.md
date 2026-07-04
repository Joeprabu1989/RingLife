# RingLife — Product Requirements Doc

## Original Problem
A production-grade web app rebuild of a Flutter POC (RingLife). Users onboard a smart ring, pick a persona (Child / Woman / Aged), choose a plan (Live Well free / Live Safe paid), and get a live health + safety dashboard with emergency response (panic, fall detection, geofence breach, water immersion).

## Personas
- **Child** — geofencing, water immersion, travel monitoring
- **Woman** — panic + live location, vehicle verification, silent alerts
- **Aged** — fall detection, meds, chronic condition overlays, 24/7 vitals
- **Shadow contact** — receives alerts, can be given a share link

## User Choices (MVP)
1. Integrations: mocked Twilio/Razorpay/Maps, real Claude Sonnet 4.5 for doc summaries, Emergent Object Storage, English only, all 3 categories
2. Auth: JWT-based (user_id + password) + Emergent-managed Google social login
3. Design: soft blue/green medical, Manrope + IBM Plex Sans, generous spacing, big touch targets

## Architecture
- **Frontend** — React 19 SPA (react-router-dom v7), Shadcn UI, Tailwind, sonner toasts, axios
- **Backend** — FastAPI split into modular routers (`auth`, `rings`, `plans`, `profile`, `docs`, `vitals`), Motor Mongo client, JWT sessions
- **Storage** — Emergent Object Storage via `storage_client.py`
- **AI** — Claude Sonnet 4.5 via `emergentintegrations` (Emergent Universal LLM Key)
- **DB collections**: `released_ring_ids`, `users`, `user_sessions`, `otp_log`, `personal_details`, `medical_details`, `documents`, `vitals`, `alerts`, `shadows`, `geofences`, `subscriptions`

## What's implemented (Feb 2026)
- Landing page (hero + personas + ring block) — using **clipart / SVG illustrations**, not photos
- **RingLife brand logo** in the header, landing, and ring activation
- Ring activation (`RL-NNNNNN` format, 6-digit unique code)
  - Live registry lookup (`GET /api/rings/{id}/status`) with real-time status feedback: format / not-found / already-bound / ready
- Mock OTP for mobile + email (fixed `123456`)
- Account creation with User-ID availability check + fixed post-signup race
- Password login + Forgot flow with OTP
- Emergent Google social login (`/auth/google/session`, AuthCallback handler)
- Category selection with clipart persona cards
- Plan selection — **rich comparison view**: monthly/annual toggle, feature detail cards with icons, side-by-side comparison table, "not included" callouts
- Personal details form with geolocation capture
- Medical details with default vs custom thresholds (accordion), chronic conditions, meds
- Document upload (Prescriptions/Reports/Scans) with Claude Sonnet 4.5 AI summary
- Emergent Object Storage integration
- Dashboard with color-coded vitals
- **Vitals History charts** (recharts): 24h / 7d / 30d ranges, 4 metric switcher (HR / SpO₂ / BP / Temperature), normal-band shading, "Fill demo data" burst
- Category-specific dashboards (Child geofence / Woman SOS / Aged fall + meds)
- Simulated vitals feeder + threshold-based alert engine
- Alerts feed with acknowledge
- Shadow contacts + Account + Subscription pages

## Deferred / Backlog

### P0 (before "prod")
- Real Twilio SMS/IVR OTP + shadow-contact dispatch
- Real Razorpay checkout + webhook signature verification
- Real Google Maps for pincode → city/state autofill and interactive geofence map

### P1
- Streaming Claude responses (SSE) instead of one-shot for doc summary
- Vitals history chart (recharts) with 24h / 7d / 30d ranges
- Shadow-contact secure view page (opens read-only dashboard using share code)
- 108 emergency-dispatch webhook + audit log
- Email deep-link forgot-password (currently token-less mock)

### P2
- Hindi / Tamil language toggle
- PWA install prompt + push notifications
- BLE ring pairing (currently JSON-only ingestion)
- Doctor/family multi-tenant view
