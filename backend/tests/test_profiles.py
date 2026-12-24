PROFILE = {"name": "Capteur temperature", "data_keys": ["temperature"]}


def test_profile_crud(admin_client):
    created = admin_client.post("/profiles", json=PROFILE)
    assert created.status_code == 201
    url = f"/profiles/{created.json()['id']}"

    assert admin_client.get(url).json()["name"] == PROFILE["name"]
    assert len(admin_client.get("/profiles").json()) == 1

    updated = admin_client.put(url, json={**PROFILE, "protocol": "http"})
    assert updated.json()["protocol"] == "http"

    assert admin_client.delete(url).status_code == 204
    assert admin_client.get(url).status_code == 404


def test_duplicate_name_is_refused(admin_client):
    admin_client.post("/profiles", json=PROFILE)
    assert admin_client.post("/profiles", json=PROFILE).status_code == 409


def test_invalid_protocol_is_refused(admin_client):
    response = admin_client.post("/profiles", json={**PROFILE, "protocol": "zigbee"})
    assert response.status_code == 422
