"""Backend tests for admin ring registry + activation/reset/cascade-delete bug fixes.

Covers the 3 fixes:
1. /api/rings/activate no longer flips status to PENDING
2. POST /api/admin/rings/{id}/reset — unbinds ring + wipes user
3. DELETE /api/admin/rings/{id}?cascade=true — cascade delete
"""
import os
import time
import uuid
import pytest
import pymongo
import requests

BASE = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE}/api"
ADMIN_PASSWORD = "ringlife-admin-2026"

MONGO = pymongo.MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))
DB = MONGO[os.environ.get("DB_NAME", "test_database")]


@pytest.fixture(scope="module")
def admin_headers():
    r = requests.post(f"{API}/admin/login", json={"password": ADMIN_PASSWORD}, timeout=10)
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['token']}"}


# ---- Bug 1: activation should NOT flip status to PENDING ----
class TestActivateNoPending:
    def test_activate_unbound_ring_stays_new(self, admin_headers):
        rid = "RL-880001"
        # Ensure fresh state
        requests.delete(f"{API}/admin/rings/{rid}", headers=admin_headers, params={"cascade": True}, timeout=10)
        requests.post(f"{API}/admin/rings", json={"ring_id": rid}, headers=admin_headers, timeout=10)
        # Activate
        r = requests.post(f"{API}/rings/activate", json={"ring_id": rid}, timeout=10)
        assert r.status_code == 200
        j = r.json()
        assert j["ring_id"] == rid
        assert j["status"] == "NEW"
        # DB row must still be NEW
        doc = DB.released_ring_ids.find_one({"ring_id": rid})
        assert doc["status"] == "NEW"
        assert doc.get("bound_user_id") is None
        # Idempotent — repeat
        r2 = requests.post(f"{API}/rings/activate", json={"ring_id": rid}, timeout=10)
        assert r2.status_code == 200
        assert r2.json()["status"] == "NEW"
        # cleanup
        requests.delete(f"{API}/admin/rings/{rid}", headers=admin_headers, timeout=10)

    def test_rl_100004_is_new_not_pending(self):
        r = requests.get(f"{API}/rings/RL-100004/status", timeout=10)
        assert r.status_code == 200
        j = r.json()
        assert j["exists"] is True
        # Verified from DB - should be NEW after bug fix
        assert j["status"] == "NEW", f"RL-100004 stuck stale: {j}"
        assert j["already_bound"] is False


# ---- Full signup binds ring to ACTIVE ----
class TestFullSignupFlow:
    def test_register_binds_ring_active(self, admin_headers):
        rid = "RL-880002"
        # Fresh ring
        requests.delete(f"{API}/admin/rings/{rid}", headers=admin_headers, params={"cascade": True}, timeout=10)
        r = requests.post(f"{API}/admin/rings", json={"ring_id": rid}, headers=admin_headers, timeout=10)
        assert r.status_code == 200

        uniq = f"qa{int(time.time())}{uuid.uuid4().hex[:4]}"
        payload = {
            "ring_id": rid,
            "user_id": uniq,
            "password": "Passw0rd!",
            "mobile": "+919000000001",
            "email": f"TEST_{uniq}@example.com",
            "name": "QA Signup",
        }
        r = requests.post(f"{API}/auth/register", json=payload, timeout=15)
        assert r.status_code == 200, r.text
        assert "token" in r.json()

        # Ring row should now be ACTIVE
        doc = DB.released_ring_ids.find_one({"ring_id": rid})
        assert doc["status"] == "ACTIVE"
        assert doc["bound_user_id"] == uniq

        # Cleanup — cascade wipe
        d = requests.delete(f"{API}/admin/rings/{rid}", headers=admin_headers, params={"cascade": True}, timeout=10)
        assert d.status_code == 200
        assert d.json()["cascaded_user"] == uniq
        assert DB.users.find_one({"user_id": uniq}) is None


# ---- Bug 2: DELETE cascade ----
class TestDeleteCascade:
    def test_delete_unbound_ok(self, admin_headers):
        rid = "RL-880003"
        requests.delete(f"{API}/admin/rings/{rid}", headers=admin_headers, timeout=10)
        requests.post(f"{API}/admin/rings", json={"ring_id": rid}, headers=admin_headers, timeout=10)
        r = requests.delete(f"{API}/admin/rings/{rid}", headers=admin_headers, timeout=10)
        assert r.status_code == 200
        j = r.json()
        assert j["deleted"] is True
        assert j["cascaded_user"] is None
        assert DB.released_ring_ids.find_one({"ring_id": rid}) is None

    def test_delete_bound_without_cascade_400(self, admin_headers):
        rid = "RL-880004"
        DB.released_ring_ids.delete_one({"ring_id": rid})
        DB.released_ring_ids.insert_one({"ring_id": rid, "status": "ACTIVE",
                                          "bound_user_id": "TEST_stubuser", "released_at": "x"})
        try:
            r = requests.delete(f"{API}/admin/rings/{rid}", headers=admin_headers, timeout=10)
            assert r.status_code == 400
            detail = r.json().get("detail", "").lower()
            assert "cascade" in detail or "reset" in detail
        finally:
            DB.released_ring_ids.delete_one({"ring_id": rid})

    def test_delete_bound_with_cascade_wipes_user(self, admin_headers):
        # Full signup, then cascade delete, verify all collections wiped
        rid = "RL-880005"
        requests.delete(f"{API}/admin/rings/{rid}", headers=admin_headers, params={"cascade": True}, timeout=10)
        requests.post(f"{API}/admin/rings", json={"ring_id": rid}, headers=admin_headers, timeout=10)
        uniq = f"qa{int(time.time())}{uuid.uuid4().hex[:4]}"
        reg = requests.post(f"{API}/auth/register", json={
            "ring_id": rid, "user_id": uniq, "password": "Passw0rd!",
            "mobile": "+919000000002", "email": f"TEST_{uniq}@example.com",
        }, timeout=15)
        assert reg.status_code == 200

        # Seed some auxiliary rows to prove cascade
        DB.vitals.insert_one({"user_id": uniq, "hr": 72})
        DB.alerts.insert_one({"user_id": uniq, "type": "test"})
        DB.personal_details.insert_one({"user_id": uniq, "gender": "F"})

        r = requests.delete(f"{API}/admin/rings/{rid}", headers=admin_headers,
                            params={"cascade": True}, timeout=10)
        assert r.status_code == 200
        assert r.json()["cascaded_user"] == uniq

        # Verify cascade
        assert DB.released_ring_ids.find_one({"ring_id": rid}) is None
        assert DB.users.find_one({"user_id": uniq}) is None
        assert DB.vitals.find_one({"user_id": uniq}) is None
        assert DB.alerts.find_one({"user_id": uniq}) is None
        assert DB.personal_details.find_one({"user_id": uniq}) is None


# ---- Bug 3: RESET endpoint ----
class TestResetEndpoint:
    def test_reset_bound_ring_unbinds_and_wipes(self, admin_headers):
        rid = "RL-880006"
        requests.delete(f"{API}/admin/rings/{rid}", headers=admin_headers, params={"cascade": True}, timeout=10)
        requests.post(f"{API}/admin/rings", json={"ring_id": rid}, headers=admin_headers, timeout=10)
        uniq = f"qa{int(time.time())}{uuid.uuid4().hex[:4]}"
        reg = requests.post(f"{API}/auth/register", json={
            "ring_id": rid, "user_id": uniq, "password": "Passw0rd!",
            "mobile": "+919000000003", "email": f"TEST_{uniq}@example.com",
        }, timeout=15)
        assert reg.status_code == 200

        DB.vitals.insert_one({"user_id": uniq, "hr": 66})

        r = requests.post(f"{API}/admin/rings/{rid}/reset", headers=admin_headers, timeout=10)
        assert r.status_code == 200, r.text
        j = r.json()
        assert j["reset"] is True
        assert j["removed_user"] == uniq
        assert j["status"] == "NEW"

        # Ring should still exist but be NEW/unbound
        doc = DB.released_ring_ids.find_one({"ring_id": rid})
        assert doc is not None
        assert doc["status"] == "NEW"
        assert doc.get("bound_user_id") is None
        assert "activated_at" not in doc

        # user data wiped
        assert DB.users.find_one({"user_id": uniq}) is None
        assert DB.vitals.find_one({"user_id": uniq}) is None

        # cleanup
        requests.delete(f"{API}/admin/rings/{rid}", headers=admin_headers, timeout=10)

    def test_reset_unbound_ring_idempotent(self, admin_headers):
        rid = "RL-880007"
        requests.delete(f"{API}/admin/rings/{rid}", headers=admin_headers, timeout=10)
        requests.post(f"{API}/admin/rings", json={"ring_id": rid}, headers=admin_headers, timeout=10)

        r = requests.post(f"{API}/admin/rings/{rid}/reset", headers=admin_headers, timeout=10)
        assert r.status_code == 200
        j = r.json()
        assert j["reset"] is True
        assert j["removed_user"] is None
        assert j["status"] == "NEW"

        # cleanup
        requests.delete(f"{API}/admin/rings/{rid}", headers=admin_headers, timeout=10)

    def test_reset_missing_ring_404(self, admin_headers):
        r = requests.post(f"{API}/admin/rings/RL-000000/reset", headers=admin_headers, timeout=10)
        assert r.status_code == 404

    def test_reset_requires_auth(self):
        r = requests.post(f"{API}/admin/rings/RL-100003/reset", timeout=10)
        assert r.status_code == 401


# ---- Admin auth regression ----
class TestAdminAuth:
    def test_wrong_password(self):
        r = requests.post(f"{API}/admin/login", json={"password": "nope"}, timeout=10)
        assert r.status_code == 401

    def test_rings_requires_auth(self):
        r = requests.get(f"{API}/admin/rings", timeout=10)
        assert r.status_code == 401

    def test_list_rings_shape(self, admin_headers):
        r = requests.get(f"{API}/admin/rings", headers=admin_headers, timeout=10)
        assert r.status_code == 200
        j = r.json()
        for k in ("total", "bound", "unbound", "rings"):
            assert k in j
