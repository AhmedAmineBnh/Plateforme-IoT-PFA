from datetime import datetime, timedelta, timezone

import pytest

from app.database import SessionLocal
from app.models import Telemetry


def create_device(admin_client, name, *, device_type="sensor"):
    profile = admin_client.post("/profiles", json={"name": name, "device_type": device_type}).json()
    return admin_client.post("/devices", json={"name": name, "profile_id": profile["id"]}).json()


def test_history_limits_to_recent_readings_for_the_requested_device_and_key(admin_client):
    first = create_device(admin_client, "Premier capteur")
    second = create_device(admin_client, "Deuxième capteur")
    start = datetime(2026, 12, 26, tzinfo=timezone.utc)
    with SessionLocal() as db:
        db.add_all(
            Telemetry(device_id=first["id"], data_key="température", value=minute, ts=start + timedelta(minutes=minute))
            for minute in range(61)
        )
        db.add_all([
            Telemetry(device_id=first["id"], data_key="température", value=60.5, ts=start + timedelta(minutes=60)),
            Telemetry(device_id=first["id"], data_key="humidity", value=900, ts=start + timedelta(minutes=120)),
            Telemetry(device_id=second["id"], data_key="température", value=901, ts=start + timedelta(minutes=120)),
        ])
        db.commit()

    path = f"/devices/{first['id']}/telemetry"
    response = admin_client.get(path, params={"key": "température"})
    assert response.status_code == 200
    assert response.headers["Cache-Control"] == "no-store"
    readings = response.json()
    assert [reading["value"] for reading in readings] == [*range(2, 61), 60.5]
    assert all(reading["device_id"] == first["id"] and reading["key"] == "température" for reading in readings)
    assert readings[-2]["ts"] == readings[-1]["ts"] == "2026-12-26T01:00:00+00:00"
    assert readings[-2]["id"] < readings[-1]["id"]
    assert admin_client.get(path, params={"key": "température", "limit": 1}).json() == readings[-1:]
    assert admin_client.get(path, params={"key": "missing"}).json() == []


def test_history_requires_admin_and_rejects_unknown_devices(client, admin_client, sign_in):
    user_headers = sign_in("user")
    path = "/devices/999/telemetry"
    params = {"key": "temperature"}

    assert client.get(path, params=params).status_code == 401
    assert client.get(path, params=params, headers=user_headers).status_code == 403
    assert admin_client.get(path, params=params).status_code == 404


def test_binary_history_finds_the_latest_on_off_state_before_a_newer_nonbinary_value(client, admin_client):
    device = create_device(admin_client, "Actionneur sans mapping", device_type="actuator")
    for value in (0, 1, 9):
        response = client.post(f"/api/v1/{device['token']}/telemetry", json={"power": value})
        assert response.json() == {"saved": 1}

    path = f"/devices/{device['id']}/telemetry"
    params = {"key": "power", "limit": 1}
    latest = admin_client.get(path, params=params)
    binary = admin_client.get(path, params={**params, "binary_only": "true"})
    assert latest.status_code == binary.status_code == 200
    assert [reading["value"] for reading in latest.json()] == [9]
    assert [reading["value"] for reading in binary.json()] == [1]


@pytest.mark.parametrize(
    ("device_id", "params"),
    [
        (1, {}),
        (1, {"key": ""}),
        (1, {"key": "t" * 101}),
        (1, {"key": "bad\x00key"}),
        (1, {"key": "temperature", "limit": 0}),
        (1, {"key": "temperature", "limit": 101}),
        (0, {"key": "temperature"}),
        (2**31, {"key": "temperature"}),
    ],
)
def test_history_validates_path_and_query(admin_client, device_id, params):
    response = admin_client.get(f"/devices/{device_id}/telemetry", params=params)
    assert response.status_code == 422


def test_ingested_reading_has_the_same_identity_in_history_and_live_events(client, admin_client):
    device = create_device(admin_client, "Capteur")
    with client.websocket_connect(f"/ws/telemetry?device_id={device['id']}") as websocket:
        response = client.post(f"/api/v1/{device['token']}/telemetry", json={"temperature": 24.5})
        assert response.json() == {"saved": 1}
        live = websocket.receive_json()

    history = admin_client.get(f"/devices/{device['id']}/telemetry", params={"key": "temperature"})
    assert history.status_code == 200
    assert history.json() == [live]
    assert live["id"] > 0
    assert live["ts"].endswith("+00:00")


def test_reused_sqlite_device_id_does_not_inherit_deleted_device_history(client, admin_client):
    deleted = create_device(admin_client, "Capteur supprimé")
    response = client.post(f"/api/v1/{deleted['token']}/telemetry", json={"temperature": 24.5})
    assert response.json() == {"saved": 1}

    assert admin_client.delete(f"/devices/{deleted['id']}").status_code == 204
    replacement = create_device(admin_client, "Nouveau capteur")
    assert replacement["id"] == deleted["id"]

    history = admin_client.get(f"/devices/{replacement['id']}/telemetry", params={"key": "temperature"})
    assert history.status_code == 200
    assert history.json() == []
