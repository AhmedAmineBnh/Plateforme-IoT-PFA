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


def alarms(client, **params):
    return client.get("/alarms", params=params).json()


def test_one_active_alarm_until_the_value_is_normal_again(admin_client):
    device = create_device(admin_client)
    create_rule(admin_client, device, ">", 30)

    for value in (31, 35, 40):
        send(admin_client, device, value)
    assert [alarm["value"] for alarm in alarms(admin_client, active_only=True)] == [31]

    send(admin_client, device, 20)
    assert alarms(admin_client, active_only=True) == []
    assert alarms(admin_client)[0]["resolved_at"] is not None

    send(admin_client, device, 33)
    assert [alarm["value"] for alarm in alarms(admin_client, active_only=True)] == [33]
    assert len(alarms(admin_client)) == 2


def test_alarms_of_two_devices_are_independent(admin_client):
    first = create_device(admin_client)
    second = admin_client.post("/devices", json={"name": "Salle 2", "profile_id": first["profile_id"]}).json()
    create_rule(admin_client, first, ">", 30)
    send(admin_client, first, 40)
    send(admin_client, second, 40)
    send(admin_client, second, 20)

    assert [alarm["device_name"] for alarm in alarms(admin_client, active_only=True)] == ["Salle 1"]


def test_updating_a_rule_resolves_alarms_and_keeps_history(admin_client):
    device = create_device(admin_client)
    rule = create_rule(admin_client, device, ">", 30).json()
    url = f"/rules/{rule['id']}"
    send(admin_client, device, 40)

    assert admin_client.put(url, json=rule).status_code == 200
    assert len(alarms(admin_client, active_only=True)) == 1  # rien n'a change

    assert admin_client.put(url, json={**rule, "threshold": 50}).json()["threshold"] == 50
    assert alarms(admin_client, active_only=True) == []
    assert alarms(admin_client)[0]["threshold"] == 30
    send(admin_client, device, 45)
    assert alarms(admin_client, active_only=True) == []

    admin_client.put(url, json={**rule, "enabled": False})
    send(admin_client, device, 99)
    assert alarms(admin_client, active_only=True) == []
    assert admin_client.put("/rules/999", json=rule).status_code == 404


def test_changing_the_profile_resolves_the_device_alarms(admin_client):
    device = create_device(admin_client)
    create_rule(admin_client, device, ">", 30)
    send(admin_client, device, 40)
    other = admin_client.post("/profiles", json={"name": "Autre"}).json()

    admin_client.put(f"/devices/{device['id']}", json={"name": "Salle 1", "profile_id": other["id"]})
    assert alarms(admin_client, active_only=True) == []


def test_rule_needs_a_measure_of_the_profile(admin_client):
    profile = admin_client.post("/profiles", json={"name": "P", "mapping": {"t": {"path": "t"}}}).json()
    body = {"profile_id": profile["id"], "data_key": "pression", "operator": ">", "threshold": 1}
    assert admin_client.post("/rules", json=body).status_code == 422
    assert admin_client.post("/rules", json={**body, "data_key": "t"}).status_code == 201
