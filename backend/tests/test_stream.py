def create_device(client, name):
    profile = client.post("/profiles", json={"name": name}).json()
    return client.post("/devices", json={"name": name, "profile_id": profile["id"]}).json()


def send(client, device, value):
    client.post(f"/api/v1/{device['token']}/telemetry", json={"temperature": value})


def test_new_measure_is_broadcast(client):
    device = create_device(client, "A")

    with client.websocket_connect("/ws/telemetry") as websocket:
        send(client, device, 21)
        message = websocket.receive_json()

    assert message["device_id"] == device["id"]
    assert message["key"] == "temperature"
    assert message["value"] == 21
    assert message["ts"].endswith("+00:00")


def test_stream_can_be_filtered_by_device(client):
    first, second = create_device(client, "A"), create_device(client, "B")

    with client.websocket_connect(f"/ws/telemetry?device_id={second['id']}") as websocket:
        send(client, first, 1)
        send(client, second, 2)
        assert websocket.receive_json()["value"] == 2