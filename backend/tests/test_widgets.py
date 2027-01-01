import pytest

from app import mqtt_adapter
from tests.test_access import LAYOUT, assign_to_first_user, create_page

MAPPING = {
    "power": {"path": "on", "type": "boolean"},
    "speed": {"path": "speed", "unit": "%", "min": 0, "max": 100},
}


def create_fan(client):
    body = {"name": "Ventilateur", "device_type": "actuator", "mapping": MAPPING}
    profile = client.post("/profiles", json=body).json()
    return client.post("/devices", json={"name": "Fan", "profile_id": profile["id"]}).json()


def widget(kind, device_id, data_key):
    return {"type": kind, "device_id": device_id, "data_key": data_key, "layout": LAYOUT}


@pytest.mark.parametrize("kind", [
    "switch", "slider", "value", "gauge", "line", "bar", "history", "alarms",
    "map", "dial", "level", "battery", "signal",
])
def test_every_widget_type_is_saved(admin_client, kind):
    page_id = create_page(admin_client, "Page", [widget(kind, None, None)])
    assert admin_client.get(f"/pages/{page_id}").json()["widgets"][0]["type"] == kind


def test_unknown_widget_type_is_refused(admin_client):
    body = {"title": "Page", "widgets": [widget("camembert", None, None)]}
    assert admin_client.post("/pages", json=body).status_code == 422


def test_viewer_gets_device_name_unit_and_range(admin_client):
    device = create_fan(admin_client)
    page_id = create_page(admin_client, "Page", [widget("gauge", device["id"], "speed")])
    saved = admin_client.get(f"/me/pages/{page_id}").json()["widgets"][0]
    assert saved["source"] == {"device_name": "Fan", "unit": "%", "min": 0, "max": 100}


def test_slider_only_allows_its_own_key(admin_client, sign_in, monkeypatch):
    monkeypatch.setattr(mqtt_adapter, "publish_command", lambda token, payload: True)
    user = sign_in("user")
    device = create_fan(admin_client)
    url = f"/devices/{device['id']}/commands"
    assign_to_first_user(admin_client, create_page(admin_client, "P", [widget("slider", device["id"], "speed")]))

    def send(key, value):
        return admin_client.post(url, json={"key": key, "value": value}, headers=user).status_code

    assert send("speed", 42) == 201
    assert send("speed", 142) == 422
    assert send("power", True) == 404


def test_user_reads_alarms_only_with_an_alarm_widget(admin_client, sign_in):
    user = sign_in("user")
    device = create_fan(admin_client)
    rule = {"profile_id": device["profile_id"], "data_key": "speed", "operator": ">", "threshold": 50}
    admin_client.post("/rules", json=rule)
    admin_client.post(f"/api/v1/{device['token']}/telemetry", json={"speed": 80})
    url = f"/devices/{device['id']}/alarms"

    assign_to_first_user(admin_client, create_page(admin_client, "P", [widget("gauge", device["id"], "speed")]))
    assert admin_client.get(url, headers=user).status_code == 403

    assign_to_first_user(admin_client, create_page(admin_client, "Q", [widget("alarms", device["id"], None)]))
    assert [alarm["value"] for alarm in admin_client.get(url, headers=user).json()] == [80]
