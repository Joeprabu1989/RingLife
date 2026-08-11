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
- **Web Bluetooth ring pairing** (Feb 14, 2026): Global `BluetoothContext` lifts BLE state above router so the ring stays connected while user navigates between Pair Ring page, Dashboard, and other routes. Live vitals stream directly into the dashboard from BLE notifications with a "Live from ring" ribbon.
- **Client-side threshold + fall detection** (Feb 14, 2026): HR / SpO₂ / body-temp breaches trigger immediate toasts (30 s cooldown per metric). Fall detected either from firmware `fall=1` bit or client-side motion-magnitude threshold (≥2.5 g impact).
- **Real Google Maps embed** (Feb 14, 2026): `REACT_APP_GOOGLE_MAPS_KEY` wired in; inline `<GoogleMap>` and `<GoogleDirectionsMap>` components using Google Maps Embed API. Child dashboard "Last location" card now shows the live location on an inline map instead of a link-out.
- **Mobile Bluetooth guidance**: Pair Ring page explains browser support — Chrome on Android (native), Bluefy on iOS (Safari doesn't support Web Bluetooth), Chrome/Edge on desktop.
- **Fall Alarm UX + firmware hardening** (Jul 18, 2026): Full-screen red modal with siren (Web Audio) + phone vibration + 15 s auto-panic countdown. Firmware requires two-phase fall (free-fall → impact → 2.2 s stillness with low gyro + upright orientation) AND web app requires two consecutive `fall=1` packets before opening. Kills false positives from arm swings.
- **Twilio SMS + IVR + Ambulance directory** (Aug 4, 2026): Real Twilio integration for mobile OTP, shadow-contact SMS alerts, and outbound IVR voice calls (TwiML `<Say>` in Indian English). Graceful mock-mode when `TWILIO_FROM_NUMBER` unset. Admin can maintain an ambulance directory keyed by district (`/admin/ambulance` endpoints); panic/fall flow auto-looks up ambulance based on user's saved district and includes phone number in the SMS + IVR script. New `POST /api/panic/fall` endpoint.
- **Medicines module + AI scan + Emergency panel** (Aug 5, 2026): New `/medicines` page — camera-scan a strip → Claude Sonnet 4.5 vision extracts `{name, generic_name, dosage, frequency, is_emergency, confidence}` and auto-saves. Manual add + edit + is-emergency toggle. Dashboard now renders a big red **Emergency Medicines** panel at the top of the Vitals tab showing up to 6 rescue meds as tap-friendly tiles (nitroglycerin, salbutamol, insulin, etc.). Admin `/admin` gets a new **Ambulance** tab with search + inline CRUD form for district→phone rows.
- **Shadow-viewer read-only flow** (Aug 11, 2026):
  - Adding a shadow contact now generates an `invite_token` and Twilio-SMS's a tap-to-view link (`/shadow-invite?token=…`) to their mobile.
  - Shadow taps the link → new **/shadow-invite** page → phone OTP → gets a 90-day `shadow_token` → opens **/shadow-view** (read-only dashboard: vitals, emergency meds, daily meds, alerts, GPS, active-SOS banner).
  - Backend endpoints: `POST /api/shadow-view/otp/send`, `POST /api/shadow-view/accept`, `GET /api/shadow-view/lookup`, `GET /api/shadow-view/dashboard`. Shadow tokens are separate namespace — any attempt to call user-write endpoints (`POST /meds`, `POST /profile/*`, etc.) with a shadow token returns **401**. Verified via curl.
  - Existing `/shadows` page now shows "Invite sent" / "Viewing" badges + a **Copy invite link** button so the primary user can share the link over any channel if SMS didn't reach.
  - `TWILIO_FROM_NUMBER=+17372508034` wired; SMS + IVR now dispatched for real on panic/fall (Auth-Token path used because API-Key threw 70051 on trial). Trial only reaches numbers verified in Twilio Console.
  - **Google-auth Ring-ID gate**: `OnboardingGate` + new `/bind-ring` page require every user (password or Google) to link a physical ring before the dashboard opens. Backend `POST /api/auth/bind-ring`.
  - **Fall Handover sheet**: public HTML page at `/api/handover/{sos_id}?t=<share_token>` — patient snapshot + emergency meds + daily meds + latest vitals + shadow contacts + ambulance phone + printable stylesheet. Auto-included in every fall/panic SMS to shadow contacts so bystanders can open it from their phone.
  - **Medicine-scan fix**: system prompt tightened for strict JSON, Gemini 2.5-flash tried first (best pharma OCR) then Claude Sonnet 4.5 fallback, error preview returned in 422 body so users can see what the AI actually read.
  - **BLE live vitals fix**: when the ring is paired, the dashboard now only shows values coming from the ring (HR/SpO₂/Temp/Steps). If the ring reports `-1` (no finger contact) the card shows "—" instead of stale simulated numbers.

## Deferred / Backlog

### P0 (before "prod")
- Real Twilio SMS/IVR OTP + shadow-contact dispatch
- Real Razorpay checkout + webhook signature verification
- Google Maps geofence draw / interactive marker (currently place embed only)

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
