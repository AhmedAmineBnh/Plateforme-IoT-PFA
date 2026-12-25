import pytest


def create_device(client):
    profile = client.post("/profiles", json={"name": "Capteur"}).json()
    return client.post("/devices", json={"name": "Salle 1", "profile_id": profile["id"]}).json()


def create_rule(client, device, operator, threshold):
    body = {"profile_id": device["profile_id"], "data_key": "temperature",
            "operator": operator, "threshold": threshold}
    return client.post("/rules", json=body)


def send(client, device, value):
    client.post(f"/api/v1/{device['token']}/telemetry", json={"temperature": value})


@pytest.mark.parametrize("operator, normal, alert", [(">", 30, 31), ("<", 30, 29), ("=", 29, 30)])
def test_rule_creates_an_alarm(admin_client, operator, normal, alert):
    device = create_device(admin_client)
    create_rule(admin_client, device, operator, 30)

    send(admin_client, device, normal)
    assert admin_client.get("/alarms").json() == []

    send(admin_client, device, alert)
    alarm = admin_client.get("/alarms").json()[0]
    assert (alarm["device_name"], alarm["value"]) == ("Salle 1", alert)


def test_deleting_a_rule_removes_its_alarms(admin_client):
    device = create_device(admin_client)
    rule = create_rule(admin_client, device, ">", 30).json()
    send(admin_client, device, 40)

    assert admin_client.delete(f"/rules/{rule['id']}").status_code == 204
    assert admin_client.get("/alarms").json() == []


def test_invalid_operator_is_refused(admin_client):
    device = create_device(admin_client)
    assert create_rule(admin_client, device, ">=", 30).status_code == 422


def test_rules_are_for_admins_only(client, sign_in):
    assert client.get("/alarms").status_code == 401
    assert client.get("/rules", headers=sign_in("user")).status_code == 403