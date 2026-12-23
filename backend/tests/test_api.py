import asyncio
from datetime import date, datetime, timedelta
import os
import sys
from pathlib import Path

import httpx
import pytest

# Use a separate test SQLite DB
TEST_DB = Path(__file__).resolve().parent / "test_messwise.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB}"

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.database import Base, SessionLocal, engine
from app.main import _bootstrap_today_forecasts, app
from app.ml.forecaster import train_and_evaluate_models
from app.seed import seed_database


class SyncASGIClient:
    def __init__(self, asgi_app):
        self.app = asgi_app

    def request(self, method: str, url: str, **kwargs):
        async def _call():
            transport = httpx.ASGITransport(app=self.app)
            async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
                return await ac.request(method, url, **kwargs)

        return asyncio.run(_call())

    def get(self, url: str, **kwargs):
        return self.request("GET", url, **kwargs)

    def post(self, url: str, **kwargs):
        return self.request("POST", url, **kwargs)

    def patch(self, url: str, **kwargs):
        return self.request("PATCH", url, **kwargs)

    def delete(self, url: str, **kwargs):
        return self.request("DELETE", url, **kwargs)


@pytest.fixture(scope="module")
def client():
    if TEST_DB.exists():
        TEST_DB.unlink()

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
        train_and_evaluate_models(db)
        _bootstrap_today_forecasts(db)
    finally:
        db.close()

    yield SyncASGIClient(app)

    if TEST_DB.exists():
        try:
            TEST_DB.unlink()
        except OSError:
            pass


def _login(client, email, password):
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_health(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_auth_and_role_isolation(client):
    assert client.get("/api/manager/dashboard").status_code == 401

    reg = client.post(
        "/api/auth/register",
        json={
            "email": "newstudent@messwise.edu",
            "password": "Password123",
            "full_name": "New Student",
            "hostel_block": "Block C",
        },
    )
    assert reg.status_code == 201
    assert reg.json()["user"]["role"] == "student"
    s_token = reg.json()["access_token"]

    dup = client.post(
        "/api/auth/register",
        json={
            "email": "newstudent@messwise.edu",
            "password": "Password123",
            "full_name": "New Student",
            "hostel_block": "Block C",
        },
    )
    assert dup.status_code == 409

    assert client.get("/api/manager/dashboard", headers={"Authorization": f"Bearer {s_token}"}).status_code == 403
    assert client.get("/api/kitchen/dashboard", headers={"Authorization": f"Bearer {s_token}"}).status_code == 403

    k_token = _login(client, "kitchen@messwise.edu", "Kitchen@123")
    assert client.get("/api/manager/dashboard", headers={"Authorization": f"Bearer {k_token}"}).status_code == 403
    assert client.get("/api/kitchen/dashboard", headers={"Authorization": f"Bearer {k_token}"}).status_code == 200


def test_student_declaration_and_deadline(client):
    s1 = _login(client, "student@messwise.edu", "Student@123")
    s2 = _login(client, "student2@messwise.edu", "Student@123")
    tomorrow = (date.today() + timedelta(days=1)).isoformat()

    res = client.post(
        "/api/student/intentions",
        headers={"Authorization": f"Bearer {s1}"},
        json={"meal_date": tomorrow, "session_code": "lunch", "intention": "eating", "dining_mode": "takeaway"},
    )
    assert res.status_code == 200
    assert res.json()["dining_mode"] == "takeaway"

    res2 = client.post(
        "/api/student/intentions",
        headers={"Authorization": f"Bearer {s1}"},
        json={"meal_date": tomorrow, "session_code": "lunch", "intention": "skipping", "dining_mode": "onsite"},
    )
    assert res2.status_code == 200
    assert res2.json()["intention"] == "skipping"

    s2_list = client.get("/api/student/intentions", headers={"Authorization": f"Bearer {s2}"}).json()
    assert len(s2_list) == 0

    m_token = _login(client, "manager@messwise.edu", "Manager@123")
    past_date = (date.today() + timedelta(days=10)).isoformat()
    past_deadline = (datetime.now() - timedelta(hours=2)).isoformat()
    m_res = client.post(
        "/api/manager/menus",
        headers={"Authorization": f"Bearer {m_token}"},
        json={
            "meal_date": past_date,
            "session_code": "dinner",
            "menu_category": "regular",
            "declaration_deadline": past_deadline,
            "is_published": True,
            "items": [{"item_name": "Roti & Dal", "dietary_type": "veg", "calories_approx": 400}],
        },
    )
    assert m_res.status_code == 200
    expired_try = client.post(
        "/api/student/intentions",
        headers={"Authorization": f"Bearer {s1}"},
        json={"meal_date": past_date, "session_code": "dinner", "intention": "eating", "dining_mode": "onsite"},
    )
    assert expired_try.status_code == 400


def test_forecasting_edge_cases_and_approval(client):
    m_token = _login(client, "manager@messwise.edu", "Manager@123")
    today_str = date.today().isoformat()

    fc = client.post(
        "/api/manager/forecast",
        headers={"Authorization": f"Bearer {m_token}"},
        json={"meal_date": today_str, "session_code": "lunch", "is_holiday": False, "is_exam_period": False, "is_special_event": False},
    )
    assert fc.status_code == 200
    data = fc.json()
    assert data["recommended_preparation"] >= data["coverage_adjusted_estimate"]
    assert data["adaptive_buffer"] >= 2
    assert "explanation" in data

    future_str = (date.today() + timedelta(days=5)).isoformat()
    fc_zero = client.post(
        "/api/manager/forecast",
        headers={"Authorization": f"Bearer {m_token}"},
        json={"meal_date": future_str, "session_code": "lunch", "is_holiday": False, "is_exam_period": False, "is_special_event": False},
    )
    assert fc_zero.status_code == 200
    assert fc_zero.json()["total_declarations"] == 0
    assert fc_zero.json()["recommended_preparation"] > 20

    ap = client.post(
        "/api/manager/plans/approve",
        headers={"Authorization": f"Bearer {m_token}"},
        json={
            "forecast_id": data["id"],
            "meal_date": today_str,
            "session_code": "lunch",
            "approved_quantity": data["recommended_preparation"],
            "buffer_quantity": data["adaptive_buffer"],
            "expected_onsite": data["expected_onsite"],
            "expected_takeaway": data["expected_takeaway"],
        },
    )
    assert ap.status_code == 200
    assert ap.json()["status"] == "approved"


def test_inventory_and_indent_calculation(client):
    m_token = _login(client, "manager@messwise.edu", "Manager@123")
    ings = client.get("/api/inventory/ingredients", headers={"Authorization": f"Bearer {m_token}"}).json()
    assert len(ings) >= 10
    assert any(i["is_low_stock"] for i in ings)

    first_ing = ings[0]
    bad_consume = client.post(
        "/api/inventory/stock",
        headers={"Authorization": f"Bearer {m_token}"},
        json={"ingredient_id": first_ing["id"], "movement_type": "consumption", "quantity": 999999},
    )
    assert bad_consume.status_code == 400

    indent = client.post(
        "/api/inventory/indents/calculate",
        headers={"Authorization": f"Bearer {m_token}"},
        json={"indent_date": date.today().isoformat(), "session_code": "lunch", "planned_servings": 67},
    )
    assert indent.status_code == 200
    assert indent.json()["planned_servings"] == 67
    assert len(indent.json()["items"]) > 0

    # Save Indent persistence & retrieval check
    saved_indent = client.post(
        "/api/inventory/indents/generate",
        headers={"Authorization": f"Bearer {m_token}"},
        json={"indent_date": date.today().isoformat(), "session_code": "lunch", "planned_servings": 67},
    )
    assert saved_indent.status_code == 200
    indents_list = client.get("/api/inventory/indents", headers={"Authorization": f"Bearer {m_token}"}).json()
    assert any(i["planned_servings"] == 67 and i["session_code"] == "lunch" for i in indents_list)

    # Analytics filter re-query check
    a7 = client.get("/api/manager/analytics?days=7&session_code=lunch", headers={"Authorization": f"Bearer {m_token}"})
    assert a7.status_code == 200
    assert len(a7.json()["daily_series"]) <= 8


def test_simulation_telemetry_layout_and_inventory(client):
    m_token = _login(client, "manager@messwise.edu", "Manager@123")
    headers = {"Authorization": f"Bearer {m_token}"}

    # 1. ESP32 status & mode sync
    hw = client.get("/api/hardware/status?session_code=lunch", headers=headers)
    assert hw.status_code == 200
    assert hw.json()["device_code"] == "ESP32-KITCHEN-01"

    # 2. Telemetry ingestion + duplicate sequence guard + out-of-range guard
    pkt = {
        "device_id": "ESP32-KITCHEN-01",
        "sensor_id": "IR-A-B",
        "sensor_type": "IR_ENTRY",
        "reading": 1,
        "unit": "event",
        "timestamp": "2026-12-23T01:50:00Z",
        "status": "active",
        "source": "SIMULATION",
        "sequence_number": 9001,
    }
    t1 = client.post("/api/hardware/telemetry", headers=headers, json=pkt)
    assert t1.status_code == 200
    t_dup = client.post("/api/hardware/telemetry", headers=headers, json=pkt)
    assert t_dup.status_code == 409

    bad_pkt = {**pkt, "sensor_type": "DHT22_TEMP", "reading": 999.0, "sequence_number": 9002}
    assert client.post("/api/hardware/telemetry", headers=headers, json=bad_pkt).status_code == 400

    # 3. Idempotent simulated inventory consumption
    inv1 = client.post(
        "/api/simulation/inventory-preview",
        headers=headers,
        json={"session_code": "lunch", "prepared_servings": 67, "idempotency_key": "sim-test-key-1"},
    )
    assert inv1.status_code == 200
    assert inv1.json()["idempotent_replay"] is False
    inv2 = client.post(
        "/api/simulation/inventory-preview",
        headers=headers,
        json={"session_code": "lunch", "prepared_servings": 67, "idempotency_key": "sim-test-key-1"},
    )
    assert inv2.status_code == 200
    assert inv2.json()["idempotent_replay"] is True

    # 4. 3D layout save & load
    save_res = client.post("/api/simulation/layout/save", headers=headers, json={"objects": [{"id": "table-1", "pos": [1, 0, 2]}]})
    assert save_res.status_code == 200
    load_res = client.get("/api/simulation/layout/load", headers=headers)
    assert load_res.status_code == 200
    assert len(load_res.json()["objects"]) == 1
