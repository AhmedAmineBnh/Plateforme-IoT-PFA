def create_device(client, name, mapping):
    profile = client.post("/profiles", json={"name": f"Profil {name}", "mapping": mapping}).json()
    return client.post("/devices", json={"name": name, "profile_id": profile["id"]}).json()


def test_overview_of_an_empty_platform(admin_client):
    assert admin_client.get("/overview").json() == {
        "devices": [], "active_alarm_count": 0, "active_alarms": [], "measures_last_24h": 0,
    }


def test_overview_gathers_devices_alarms_and_latest_measures(admin_client):
    mapping = {"temperature": {"path": "t", "unit": "°C"}, "door": {"path": "d", "type": "boolean"}}
    online = create_device(admin_client, "Serre", mapping)
    create_device(admin_client, "Cave", mapping)
    rule = {"profile_id": online["profile_id"], "data_key": "temperature", "operator": ">", "threshold": 30}
    admin_client.post("/rules", json=rule)
    for value in (20, 35):
        admin_client.post(f"/api/v1/{online['token']}/telemetry", json={"t": value, "d": True})

    overview = admin_client.get("/overview").json()

    cave, serre = overview["devices"]
    assert (cave["name"], cave["status"], cave["measures"]) == ("Cave", "offline", [])
    assert (serre["name"], serre["status"], serre["profile_name"]) == ("Serre", "online", "Profil Serre")
    assert [(m["key"], m["value"], m["unit"], m["type"]) for m in serre["measures"]] == [
        ("door", 1, "", "boolean"), ("temperature", 35, "°C", "number"),
    ]
    assert overview["active_alarm_count"] == 1
    assert overview["active_alarms"][0]["device_name"] == "Serre"
    assert overview["measures_last_24h"] == 4


def test_overview_is_for_admins_only(client, sign_in):
    assert client.get("/overview").status_code == 401
    assert client.get("/overview", headers=sign_in("user")).status_code == 403
