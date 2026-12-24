from app.translation import translate

MAPPING = {"temperature": {"path": "data.temp_c", "type": "number", "unit": "C"}}


def test_two_formats_give_the_same_measure():
    nested, _ = translate({"data": {"temp_c": 23.4}}, MAPPING)
    flat, _ = translate({"temp": 23.4}, {"temperature": {"path": "temp"}})
    assert nested == flat == {"temperature": 23.4}


def test_wrong_type_and_unknown_key_are_rejected():
    measures, errors = translate({"data": {"temp_c": "chaud"}, "bruit": 3}, MAPPING)
    assert measures == {}
    assert errors == ["temperature: nombre attendu", "bruit: cle inconnue"]


def test_boolean_and_limits():
    mapping = {
        "porte": {"path": "door", "type": "boolean"},
        "humidite": {"path": "h", "min": 0, "max": 100},
    }
    measures, errors = translate({"door": True, "h": 250}, mapping)
    assert measures == {"porte": 1.0}
    assert errors == ["humidite: superieur au maximum 100"]


def test_profile_mapping_is_applied_on_http(client, admin_client):
    profile = admin_client.post("/profiles", json={"name": "B", "mapping": MAPPING}).json()
    device = admin_client.post("/devices", json={"name": "d", "profile_id": profile["id"]}).json()

    response = client.post(f"/api/v1/{device['token']}/telemetry", json={"data": {"temp_c": 20}})

    assert response.json() == {"saved": 1}


def test_mapping_without_path_is_refused(admin_client):
    response = admin_client.post("/profiles", json={"name": "C", "mapping": {"t": {}}})
    assert response.status_code == 422
