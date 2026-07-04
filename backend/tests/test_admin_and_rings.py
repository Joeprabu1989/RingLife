"""Backend tests for admin ring registry + RL-123741 activation bugfix."""
import os
import time
import pytest
import requests

BASE = os.environ.get("REACT_APP_BACKEND_URL", "https://ringlife-health.preview.emergentagent.com").rstrip("/")
API = f"{BASE}/api"
ADMIN_PASSWORD = "ringlife-admin-2026"


@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/admin/login", json={"password": ADMIN_PASSWORD}, timeout=10)
    assert r.status_code == 200, r.text
    data = r.json()
    assert "token" in data and data.get("expires_in_hours") == 12
    return data["token"]


@pytest.fixture(scope="module")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}"}


# --- RL-123741 activation bugfix ---
class TestRL123741:
    def test_status_exists(self):
        r = requests.get(f"{API}/rings/RL-123741/status", timeout=10)
        assert r.status_code == 200
        j = r.json()
        assert j["exists"] is True
        assert j["valid_format"] is True
        assert j.get("already_bound") is False

    def test_activate(self):
        r = requests.post(f"{API}/rings/activate", json={"ring_id": "RL-123741"}, timeout=10)
        assert r.status_code == 200, r.text
        j = r.json()
        assert j["ring_id"] == "RL-123741"
        assert j["status"] == "PENDING"


# --- Admin auth ---
class TestAdminAuth:
    def test_wrong_password(self):
        r = requests.post(f"{API}/admin/login", json={"password": "nope"}, timeout=10)
        assert r.status_code == 401

    def test_correct_password(self):
        r = requests.post(f"{API}/admin/login", json={"password": ADMIN_PASSWORD}, timeout=10)
        assert r.status_code == 200
        assert "token" in r.json()

    def test_rings_requires_auth(self):
        r = requests.get(f"{API}/admin/rings", timeout=10)
        assert r.status_code == 401

    def test_rings_with_auth(self, admin_headers):
        r = requests.get(f"{API}/admin/rings", headers=admin_headers, timeout=10)
        assert r.status_code == 200
        j = r.json()
        for k in ("total", "bound", "unbound", "rings"):
            assert k in j
        assert isinstance(j["rings"], list)


# --- Admin ring CRUD ---
class TestAdminRings:
    NEW_RING = "RL-999901"
    BAD_RING = "BAD-123"

    def test_add_single_created(self, admin_headers):
        # Clean up first
        requests.delete(f"{API}/admin/rings/{self.NEW_RING}", headers=admin_headers, timeout=10)
        r = requests.post(f"{API}/admin/rings", json={"ring_id": self.NEW_RING}, headers=admin_headers, timeout=10)
        assert r.status_code == 200, r.text
        j = r.json()
        assert j["created"] is True
        assert j["ring"]["ring_id"] == self.NEW_RING

    def test_add_single_duplicate(self, admin_headers):
        r = requests.post(f"{API}/admin/rings", json={"ring_id": self.NEW_RING}, headers=admin_headers, timeout=10)
        assert r.status_code == 200
        j = r.json()
        assert j["created"] is False

    def test_add_single_invalid(self, admin_headers):
        r = requests.post(f"{API}/admin/rings", json={"ring_id": self.BAD_RING}, headers=admin_headers, timeout=10)
        assert r.status_code == 400

    def test_bulk_add(self, admin_headers):
        # Delete RL-999902 first to ensure clean state
        requests.delete(f"{API}/admin/rings/RL-999902", headers=admin_headers, timeout=10)
        payload = {"ring_ids": ["RL-999902", self.NEW_RING, "BAD-XYZ"]}
        r = requests.post(f"{API}/admin/rings/bulk", json=payload, headers=admin_headers, timeout=10)
        assert r.status_code == 200
        j = r.json()
        assert j["added_count"] == 1
        assert j["skipped_count"] == 1
        assert j["invalid_count"] == 1

    def test_range(self, admin_headers):
        # Clean these first
        for i in range(5):
            requests.delete(f"{API}/admin/rings/RL-{950000+i:06d}", headers=admin_headers, timeout=10)
        r = requests.post(f"{API}/admin/rings/range", json={"start": 950000, "count": 5},
                          headers=admin_headers, timeout=10)
        assert r.status_code == 200, r.text
        j = r.json()
        assert j["added_count"] == 5
        # Verify one of them exists
        s = requests.get(f"{API}/rings/RL-950003/status", timeout=10)
        assert s.status_code == 200 and s.json()["exists"] is True

    def test_delete_unbound(self, admin_headers):
        r = requests.delete(f"{API}/admin/rings/{self.NEW_RING}", headers=admin_headers, timeout=10)
        assert r.status_code == 200
        assert r.json()["deleted"] is True
        # verify gone
        s = requests.get(f"{API}/rings/{self.NEW_RING}/status", timeout=10)
        assert s.json()["exists"] is False

    def test_delete_bound_forbidden(self, admin_headers):
        # Seed a bound ring: add + set bound_user_id
        import pymongo
        client = pymongo.MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))
        db = client[os.environ.get("DB_NAME", "test_database")]
        rid = "RL-888888"
        db.released_ring_ids.delete_one({"ring_id": rid})
        db.released_ring_ids.insert_one({"ring_id": rid, "status": "BOUND", "bound_user_id": "user123", "released_at": "x"})
        try:
            r = requests.delete(f"{API}/admin/rings/{rid}", headers=admin_headers, timeout=10)
            assert r.status_code == 400
        finally:
            db.released_ring_ids.delete_one({"ring_id": rid})
            client.close()

    def test_stats(self, admin_headers):
        r = requests.get(f"{API}/admin/stats", headers=admin_headers, timeout=10)
        assert r.status_code == 200
        j = r.json()
        for k in ("rings_total", "rings_bound", "users", "subscriptions",
                  "vitals_readings", "documents", "alerts"):
            assert k in j and isinstance(j[k], int)

    def test_cleanup(self, admin_headers):
        # Cleanup ranges we created
        for rid in ["RL-999902"] + [f"RL-{950000+i:06d}" for i in range(5)]:
            requests.delete(f"{API}/admin/rings/{rid}", headers=admin_headers, timeout=10)
