from datetime import datetime, timedelta, timezone

import pytest

from app.database import SessionLocal
from app.models import Device

MAPPING = {"temperature": {"path": "t", "min": 0, "max": 50}}


def create_device(admin_client, **profile):
    profile = admin_client.post("/profiles", json={"name": "Sonde", "mapping": MAPPING, **profile}).json()
    return admin_client.post("/devices", json={"name": "Serre", "profile_id": profile["id"]}).json()


def read(admin_client, device):
    return admin_client.get(f"/devices/{device['id']}").json()


@pytest.mark.parametrize("message, status_code", [('{"t": 99}', 200), ("illisible", 422)])
def test_rejected_message_is_seen_but_not_online(admin_client, message, status_code):
    device = create_device(admin_client)
    response = admin_client.post(f"/api/v1/{device['token']}/telemetry", content=message)
    assert response.status_code == status_code

    current = read(admin_client, device)
    assert current["last_seen"] is not None
    assert (current["last_measure_at"], current["status"]) == (None, "offline")
    overview = admin_client.get("/overview").json()["devices"][0]
    assert overview["last_seen"] is not None and overview["last_measure_at"] is None


def test_valid_measure_updates_both_dates(admin_client):
    device = create_device(admin_client)
    admin_client.post(f"/api/v1/{device['token']}/telemetry", json={"t": 20})
    first = read(admin_client, device)
    assert first["status"] == "online" and first["last_seen"] == first["last_measure_at"]

    admin_client.post(f"/api/v1/{device['token']}/telemetry", json={"t": 99})
    second = read(admin_client, device)
    assert second["last_seen"] > first["last_seen"]
    assert second["last_measure_at"] == first["last_measure_at"]


@pytest.mark.parametrize("interval, age, status", [
    (60, 110, "online"), (60, 130, "offline"), (600, 1100, "online"), (600, 1300, "offline"),
])
def test_delay_follows_the_profile(admin_client, interval, age, status):
    device = create_device(admin_client, expected_interval=interval)
    with SessionLocal() as db:
        db.get(Device, device["id"]).last_measure_at = datetime.now(timezone.utc) - timedelta(seconds=age)
        db.commit()
    assert read(admin_client, device)["status"] == status


def test_interval_has_a_default_and_survives_an_old_client(admin_client):
    profile = admin_client.post("/profiles", json={"name": "Sonde"}).json()
    assert profile["expected_interval"] == 60
    url = f"/profiles/{profile['id']}"
    admin_client.put(url, json={"name": "Sonde", "expected_interval": 600})
    assert admin_client.put(url, json={"name": "Sonde 2"}).json()["expected_interval"] == 600
    assert admin_client.put(url, json={"name": "Sonde", "expected_interval": 0}).status_code == 422
