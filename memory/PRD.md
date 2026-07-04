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
- Landing page (hero + personas + ring block)
- Ring activation (`RL-XXXX` validation + seeded IDs)
- Mock OTP for mobile + email (fixed `123456`)
- Account creation with User-ID availability check
- Password login + Forgot flow with OTP
- Emergent Google social login (`/auth/google/session`, AuthCallback handler)
- Category selection with details
- Plan selection (Live Well free / Live Safe paid via mock Razorpay)
- Personal details form with geolocation capture
- Medical details with default vs custom thresholds (accordion), chronic conditions, meds
- Document upload (Prescriptions/Reports/Scans) with Claude Sonnet 4.5 AI summary
- Emergent Object Storage integration (init at startup, per-user path)
- Dashboard with color-coded vitals (HR, SpO₂, BP, temp, steps, sleep) using thresholds
- Category-specific dashboards:
  - Child: geofence radius setup + water immersion + travel toggle
  - Woman: SOS panic button + vehicle verify + spy-cam placeholder + live location
  - Aged: fall detection status + medications + chronic overlays
- Simulated vitals feeder (`/api/vitals/simulate`)
- Threshold engine emitting warning/critical alerts + panic alert
- Alerts feed with acknowledge action
- Shadow contacts management with share codes
- Account & Subscription pages
- Three-dot menu (Account, Subscription, Documents, Shadow contacts, Logout)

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
