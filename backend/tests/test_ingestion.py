from app.mqtt_adapter import handle_message


def create_device(client):
    profile_id = client.post("/profiles", json={"name": "Capteur"}).json()["id"]
    return client.post("/devices", json={"name": "Salle 1", "profile_id": profile_id}).json()


def test_http_telemetry_marks_device_online(client):
    device = create_device(client)
    url = f"/api/v1/{device['token']}/telemetry"

    response = client.post(url, json={"temperature": 23.4, "humidity": 60, "note": "ok"})

    assert response.json() == {"saved": 2}
    assert client.get(f"/devices/{device['id']}").json()["status"] == "online"


def test_http_invalid_token_is_refused(client):
    response = client.post("/api/v1/inconnu/telemetry", json={"temperature": 1})
    assert response.status_code == 401


def test_mqtt_message_is_saved(client):
    device = create_device(client)
    topic = f"devices/{device['token']}/telemetry"
    assert handle_message(topic, b'{"temperature": 25}') == 1


def test_mqtt_bad_messages_are_ignored(client):
    device = create_device(client)
    assert handle_message("devices/inconnu/telemetry", b'{"temperature": 25}') is None
    assert handle_message(f"devices/{device['token']}/telemetry", b"pas du json") is None