def create_profile(client):
    return client.post("/profiles", json={"name": "Capteur"}).json()["id"]


def test_device_crud(client):
    profile_id = create_profile(client)
    created = client.post("/devices", json={"name": "Salle 1", "profile_id": profile_id})
    assert created.status_code == 201
    assert created.json()["status"] == "offline"
    url = f"/devices/{created.json()['id']}"

    updated = client.put(url, json={"name": "Salle 2", "profile_id": profile_id})
    assert updated.json()["name"] == "Salle 2"
    assert updated.json()["token"] == created.json()["token"]

    assert client.delete(url).status_code == 204
    assert client.get(url).status_code == 404


def test_tokens_are_unique(client):
    device = {"name": "Capteur", "profile_id": create_profile(client)}
    tokens = {client.post("/devices", json=device).json()["token"] for _ in range(20)}
    assert len(tokens) == 20


def test_unknown_profile_is_refused(client):
    response = client.post("/devices", json={"name": "X", "profile_id": 999})
    assert response.status_code == 404


def test_used_profile_cannot_be_deleted(client):
    profile_id = create_profile(client)
    client.post("/devices", json={"name": "X", "profile_id": profile_id})
    assert client.delete(f"/profiles/{profile_id}").status_code == 409