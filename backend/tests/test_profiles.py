PROFILE = {"name": "Capteur temperature", "data_keys": ["temperature"]}


def test_profile_crud(client):
    created = client.post("/profiles", json=PROFILE)
    assert created.status_code == 201
    url = f"/profiles/{created.json()['id']}"

    assert client.get(url).json()["name"] == PROFILE["name"]
    assert len(client.get("/profiles").json()) == 1

    updated = client.put(url, json={**PROFILE, "protocol": "http"})
    assert updated.json()["protocol"] == "http"

    assert client.delete(url).status_code == 204
    assert client.get(url).status_code == 404


def test_duplicate_name_is_refused(client):
    client.post("/profiles", json=PROFILE)
    assert client.post("/profiles", json=PROFILE).status_code == 409


def test_invalid_protocol_is_refused(client):
    response = client.post("/profiles", json={**PROFILE, "protocol": "zigbee"})
    assert response.status_code == 422