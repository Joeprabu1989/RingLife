"""RingLife backend API tests — end-to-end pytest suite.

Covers: rings/OTP, auth (register/login/me/forgot), categories/plans, profile,
documents (upload/list/soft-delete + AI summary polling), vitals (simulate/latest/history),
panic, geofence, shadows, alerts ack, and Google session negative test.
"""
from __future__ import annotations

import base64
import io
import os
import time
import uuid

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://ringlife-health.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

# Unique test identity per run
TS = uuid.uuid4().hex[:8]
USER_ID = f"qa_rl_{TS}"
PASSWORD = "Passw0rd!"
NEW_PASSWORD = "Passw0rd!2"
EMAIL = f"qa_rl_{TS}@example.com"
MOBILE = "+919999900000"
# Try DEMO2 first, then DEMO3, then WOMAN, etc.
RING_CANDIDATES = ["RL-DEMO2", "RL-DEMO3", "RL-DEMO4", "RL-WOMAN", "RL-CHILD", "RL-AGED1", "RL-DEMO1"]


@pytest.fixture(scope="session")
def state():
    return {}


@pytest.fixture(scope="session")
def s():
    sess = requests.Session()
    sess.headers.update({"Content-Type": "application/json"})
    return sess


# ---------- Health ----------
def test_health(s):
    r = s.get(f"{API}/health")
    assert r.status_code == 200
    assert r.json().get("ok") is True


# ---------- Rings ----------
def test_ring_invalid_format(s):
    r = s.post(f"{API}/rings/activate", json={"ring_id": "BAD-RING"})
    assert r.status_code == 400


def test_ring_activate_pending(s, state):
    chosen = None
    for rid in RING_CANDIDATES:
        r = s.post(f"{API}/rings/activate", json={"ring_id": rid})
        if r.status_code == 200:
            data = r.json()
            assert data["status"] == "PENDING"
            assert data["ring_id"] == rid
            chosen = rid
            break
    assert chosen, "No unbound seeded ring available for test"
    state["ring_id"] = chosen


# ---------- OTP ----------
def test_otp_send_mobile(s):
    r = s.post(f"{API}/otp/send", json={"channel": "mobile", "destination": MOBILE})
    assert r.status_code == 200
    j = r.json()
    assert j["mock_code"] == "123456" and j["sent"] is True


def test_otp_send_email(s):
    r = s.post(f"{API}/otp/send", json={"channel": "email", "destination": EMAIL})
    assert r.status_code == 200
    assert r.json()["mock_code"] == "123456"


def test_otp_verify_correct(s):
    r = s.post(f"{API}/otp/verify", json={"channel": "mobile", "destination": MOBILE, "code": "123456"})
    assert r.status_code == 200 and r.json()["verified"] is True


def test_otp_verify_wrong(s):
    r = s.post(f"{API}/otp/verify", json={"channel": "mobile", "destination": MOBILE, "code": "000000"})
    assert r.status_code == 400


# ---------- Auth ----------
def test_check_username_available(s):
    r = s.post(f"{API}/auth/check-username", json={"user_id": USER_ID})
    assert r.status_code == 200
    assert r.json()["available"] is True


def test_register(s, state):
    ring_id = state.get("ring_id")
    assert ring_id
    payload = {
        "ring_id": ring_id,
        "user_id": USER_ID,
        "password": PASSWORD,
        "mobile": MOBILE,
        "email": EMAIL,
        "name": "QA User",
    }
    r = s.post(f"{API}/auth/register", json=payload)
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["token"] and j["user"]["user_id"] == USER_ID
    assert j["user"]["ring_id"] == ring_id
    state["token"] = j["token"]


def test_check_username_taken(s):
    r = s.post(f"{API}/auth/check-username", json={"user_id": USER_ID})
    assert r.json()["available"] is False


def test_register_duplicate_fails(s, state):
    payload = {
        "ring_id": state["ring_id"],
        "user_id": USER_ID,
        "password": PASSWORD,
        "mobile": MOBILE,
        "email": EMAIL,
    }
    r = s.post(f"{API}/auth/register", json=payload)
    assert r.status_code == 400


def test_login_wrong(s):
    r = s.post(f"{API}/auth/login", json={"user_id": USER_ID, "password": "wrongpass"})
    assert r.status_code == 401


def test_login_correct(s, state):
    r = s.post(f"{API}/auth/login", json={"user_id": USER_ID, "password": PASSWORD})
    assert r.status_code == 200
    state["token"] = r.json()["token"]


def _auth_headers(state):
    return {"Authorization": f"Bearer {state['token']}"}


def test_me_no_token(s):
    r = requests.get(f"{API}/auth/me")
    assert r.status_code == 401


def test_me_with_token(s, state):
    r = requests.get(f"{API}/auth/me", headers=_auth_headers(state))
    assert r.status_code == 200
    assert r.json()["user_id"] == USER_ID


# ---------- Forgot password ----------
def test_forgot_identify(s):
    r = s.post(f"{API}/auth/forgot", json={"identifier": EMAIL})
    assert r.status_code == 200
    j = r.json()
    assert j["user_id"] == USER_ID and j["otp_sent"] is True


def test_forgot_reset_and_login(s, state):
    r = s.post(f"{API}/auth/forgot", json={"identifier": USER_ID, "otp": "123456", "new_password": NEW_PASSWORD})
    assert r.status_code == 200 and r.json()["reset"] is True
    # login with new password
    r2 = s.post(f"{API}/auth/login", json={"user_id": USER_ID, "password": NEW_PASSWORD})
    assert r2.status_code == 200
    state["token"] = r2.json()["token"]


# ---------- Categories / Plans ----------
def test_categories(s):
    r = s.get(f"{API}/categories")
    assert r.status_code == 200
    codes = {c["code"] for c in r.json()}
    assert {"child", "woman", "aged"}.issubset(codes)


def test_plans(s):
    r = s.get(f"{API}/plans")
    assert r.status_code == 200
    codes = {p["code"] for p in r.json()}
    assert {"live_well", "live_safe"}.issubset(codes)


def test_category_select(s, state):
    r = requests.post(f"{API}/category/select", json={"category": "aged"}, headers=_auth_headers(state))
    assert r.status_code == 200
    assert r.json()["category"] == "aged"


def test_plan_subscribe(s, state):
    r = requests.post(f"{API}/plan/subscribe", json={"plan_code": "live_well"}, headers=_auth_headers(state))
    assert r.status_code == 200
    sub = r.json()["subscription"]
    assert sub["plan_code"] == "live_well" and sub["status"] == "ACTIVE"


# ---------- Profile ----------
def test_profile_personal_roundtrip(s, state):
    payload = {"full_name": "QA User", "age": 65, "gender": "male", "city": "BLR", "lat": 12.97, "lng": 77.59}
    r = requests.post(f"{API}/profile/personal", json=payload, headers=_auth_headers(state))
    assert r.status_code == 200
    r2 = requests.get(f"{API}/profile/personal", headers=_auth_headers(state))
    assert r2.status_code == 200 and r2.json()["full_name"] == "QA User"


def test_profile_medical_default(s, state):
    r = requests.post(f"{API}/profile/medical", json={"blood_group": "O+", "use_default_thresholds": True},
                     headers=_auth_headers(state))
    assert r.status_code == 200
    med = r.json()["medical"]
    assert med["thresholds"]["hr"]["low"] == 60


def test_profile_medical_custom(s, state):
    custom = {"hr": {"low": 55, "high": 105, "critical_low": 40, "critical_high": 140, "unit": "bpm", "label": "HR"}}
    r = requests.post(f"{API}/profile/medical",
                     json={"use_default_thresholds": False, "thresholds": custom},
                     headers=_auth_headers(state))
    assert r.status_code == 200


# ---------- Documents ----------
# 1x1 PNG
PNG_BYTES = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABAQMAAAAl21bKAAAAA1BMVEX///+nxBvIAAAAC0lEQVQI12NgAAIAAAUAAeImBZsAAAAASUVORK5CYII="
)


def test_document_upload_list_delete(state):
    files = {"file": ("test.png", io.BytesIO(PNG_BYTES), "image/png")}
    data = {"doc_type": "prescription"}
    r = requests.post(f"{API}/documents/upload", files=files, data=data, headers=_auth_headers(state))
    assert r.status_code == 200, r.text
    rec = r.json()
    assert rec["is_deleted"] is False and rec["summarizing"] is True
    doc_id = rec["id"]
    state["doc_id"] = doc_id

    r2 = requests.get(f"{API}/documents", headers=_auth_headers(state))
    assert r2.status_code == 200 and any(d["id"] == doc_id for d in r2.json())

    # Poll for summarization completion (up to ~30s)
    finished = False
    for _ in range(15):
        time.sleep(2)
        docs = requests.get(f"{API}/documents", headers=_auth_headers(state)).json()
        d = next((x for x in docs if x["id"] == doc_id), None)
        if d and (d.get("summarizing") is False or d.get("summary")):
            finished = True
            break
    assert finished, "AI summarization did not complete within 30s"

    r3 = requests.delete(f"{API}/documents/{doc_id}", headers=_auth_headers(state))
    assert r3.status_code == 200 and r3.json()["deleted"] is True

    r4 = requests.get(f"{API}/documents", headers=_auth_headers(state))
    assert not any(d["id"] == doc_id for d in r4.json())


# ---------- Vitals ----------
def test_vitals_simulate(state):
    r = requests.post(f"{API}/vitals/simulate", headers=_auth_headers(state))
    assert r.status_code == 200
    assert "status" in r.json()


def test_vitals_latest(state):
    r = requests.get(f"{API}/vitals/latest", headers=_auth_headers(state))
    assert r.status_code == 200
    j = r.json()
    assert j["latest"] is not None and "thresholds" in j


def test_vitals_history(state):
    r = requests.get(f"{API}/vitals/history", headers=_auth_headers(state))
    assert r.status_code == 200
    assert isinstance(r.json(), list) and len(r.json()) >= 1


# ---------- Panic ----------
def test_panic(state):
    r = requests.post(f"{API}/panic", json={"lat": 12.97, "lng": 77.59, "note": "test"}, headers=_auth_headers(state))
    assert r.status_code == 200
    j = r.json()
    assert j["alert"]["severity"] == "critical"
    assert "shadows_notified" in j
    state["panic_alert_id"] = j["alert"]["id"]


# ---------- Geofence ----------
def test_geofence_roundtrip(state):
    payload = {"enabled": True, "center_lat": 12.97, "center_lng": 77.59, "radius_m": 500, "label": "Home"}
    r = requests.post(f"{API}/geofence", json=payload, headers=_auth_headers(state))
    assert r.status_code == 200
    r2 = requests.get(f"{API}/geofence", headers=_auth_headers(state))
    assert r2.status_code == 200 and r2.json()["radius_m"] == 500


# ---------- Shadows ----------
def test_shadows_crud(state):
    r = requests.post(f"{API}/shadows",
                     json={"name": "QA Shadow", "mobile": "+911111111111", "relation": "friend"},
                     headers=_auth_headers(state))
    assert r.status_code == 200
    sid = r.json()["id"]

    r2 = requests.get(f"{API}/shadows", headers=_auth_headers(state))
    assert any(x["id"] == sid for x in r2.json())

    r3 = requests.delete(f"{API}/shadows/{sid}", headers=_auth_headers(state))
    assert r3.status_code == 200

    r4 = requests.get(f"{API}/shadows", headers=_auth_headers(state))
    assert not any(x["id"] == sid for x in r4.json())


# ---------- Alerts ack ----------
def test_alert_ack(state):
    aid = state.get("panic_alert_id")
    assert aid
    r = requests.post(f"{API}/alerts/{aid}/ack", headers=_auth_headers(state))
    assert r.status_code == 200


# ---------- Google session negative ----------
def test_google_session_invalid():
    r = requests.post(f"{API}/auth/google/session", json={"session_id": "invalid-nonexistent-session-id"})
    assert r.status_code == 400
