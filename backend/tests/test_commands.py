import pytest

from app import mqtt_adapter

MAPPING = {"power": {"path": "relay.on", "type": "boolean"}}


@pytest.fixture
def published(monkeypatch):
    """Remplace le broker : memorise les commandes publiees."""
    messages = []
    monkeypatch.setattr(
        mqtt_adapter, "publish_command", lambda token, payload: messages.append((token, payload)) or True
    )
    return messages


def create_device(client, device_type="actuator"):
    profile = client.post(
        "/profiles", json={"name": "Lampe", "device_type": device_type, "mapping": MAPPING}
    ).json()
    return client.post("/devices", json={"name": "L1", "profile_id": profile["id"]}).json()


def test_command_is_translated_and_published(admin_client, published):
    device = create_device(admin_client)

    response = admin_client.post(f"/devices/{device['id']}/commands", json={"key": "power", "value": True})

    assert response.status_code == 201
    assert response.json()["status"] == "sent"
    assert published == [(device["token"], {"relay": {"on": True}})]


@pytest.mark.parametrize("body", [{"key": "speed", "value": 1}, {"key": "power", "value": 3}])
def test_invalid_command_is_refused(admin_client, published, body):
    device = create_device(admin_client)

    response = admin_client.post(f"/devices/{device['id']}/commands", json=body)

    assert response.status_code == 422
    assert published == []


def test_sensor_cannot_receive_commands(admin_client, published):
    device = create_device(admin_client, "sensor")

    response = admin_client.post(f"/devices/{device['id']}/commands", json={"key": "power", "value": True})

    assert response.status_code == 409


def test_command_requires_login(client):
    assert client.post("/devices/1/commands", json={"key": "power", "value": True}).status_code == 401


def test_broker_down_is_reported(admin_client):
    device = create_device(admin_client)

    response = admin_client.post(f"/devices/{device['id']}/commands", json={"key": "power", "value": True})

    assert response.status_code == 503 


def test_returned_state_confirms_the_command(admin_client, published):
    device = create_device(admin_client)
    url = f"/devices/{device['id']}/commands"
    admin_client.post(url, json={"key": "power", "value": True})
    telemetry = f"/api/v1/{device['token']}/telemetry"

    admin_client.post(telemetry, json={"relay": {"on": False}})
    assert admin_client.get(url).json()[0]["status"] == "sent"

    admin_client.post(telemetry, json={"relay": {"on": True}})
    assert admin_client.get(url).json()[0]["status"] == "confirmed"