"""Un appareil quelconque : format detecte, topic libre, decouverte et position."""
import pytest

from app import discovery
from app.formats import PayloadError, decode
from app.mqtt_adapter import handle_message
from tests.test_access import assign_to_first_user, create_page
from tests.test_widgets import widget


@pytest.fixture(autouse=True)
def no_discovered_topic():
    discovery.clear()


def add(client, **values):
    response = client.post("/devices", json={"name": "Appareil", **values})
    assert response.status_code == 201, response.text
    return response.json()


def measures(client, device):
    found = next(item for item in client.get("/overview").json()["devices"] if item["id"] == device["id"])
    return {item["key"]: item["value"] for item in found["measures"]}


@pytest.mark.parametrize("raw, expected", [
    (b'{"temp": "23.4", "relay": "ON"}', {"temp": 23.4, "relay": True}),
    (b"<data><temp>23.4</temp></data>", {"temp": 23.4}),
    (b"temp,hum\n23.4,60", {"temp": 23.4, "hum": 60}),
    (b"temp=23.4&hum=60", {"temp": 23.4, "hum": 60}),
    (b"temp: 23.4; hum: 60", {"temp": 23.4, "hum": 60}),
    (b"23.4", {"value": 23.4}),
    (b"OFF", {"value": False}),
    (b"[1, 2]", {"0": 1, "1": 2}),
])
def test_format_is_detected(raw, expected):
    assert decode(raw, "auto") == expected


@pytest.mark.parametrize("raw", [b"", b"  ", b'{"temp": ', b"\xff\xfe\x00"])
def test_unreadable_message_is_refused(raw):
    with pytest.raises(PayloadError):
        decode(raw, "auto")


def test_device_without_profile_uses_one_generic_profile(admin_client):
    first, second = add(admin_client), add(admin_client)
    assert first["profile_id"] == second["profile_id"]
    assert admin_client.get(f"/profiles/{first['profile_id']}").json()["data_format"] == "auto"

    body = '{"data": [{"temp": 21}], "state": "ON", "model": "X1"}'
    assert admin_client.post(f"/api/v1/{first['token']}/telemetry", content=body).json() == {"saved": 2}
    assert measures(admin_client, first) == {"data.0.temp": 21, "state": 1}


def test_device_keeps_its_own_topic(admin_client):
    device = add(admin_client, topic="tele/prise/SENSOR")
    assert handle_message("tele/prise/SENSOR", b'{"AM2301": {"Temperature": 22.5}}') == 1
    assert measures(admin_client, device) == {"AM2301.Temperature": 22.5}


def test_one_value_per_subtopic(admin_client):
    device = add(admin_client, topic="maison/salon/#")
    handle_message("maison/salon/temperature", b"21.5")
    handle_message("maison/salon/air/co2", b'{"ppm": 600}')
    assert handle_message("maison/salonbis/temperature", b"5") is None
    assert measures(admin_client, device) == {"temperature": 21.5, "air.co2.ppm": 600}


def test_retained_message_is_not_a_new_measure(admin_client):
    device = add(admin_client, topic="capteur/1")
    assert handle_message("capteur/1", b"21", retained=True) is None
    assert measures(admin_client, device) == {}


@pytest.mark.parametrize("topic", ["#", "/#", "a/+/b", "a/#/b", "devices/x/telemetry", "$SYS/broker"])
def test_invalid_topic_is_refused(admin_client, topic):
    assert admin_client.post("/devices", json={"name": "X", "topic": topic}).status_code == 422


def test_topic_belongs_to_one_device(admin_client):
    add(admin_client, topic="capteur/1")
    other = add(admin_client, topic=" ")
    assert other["topic"] is None
    body = {"name": "X", "topic": "capteur/1"}
    assert admin_client.post("/devices", json=body).status_code == 409
    assert admin_client.put(f"/devices/{other['id']}", json=body).status_code == 409


def test_unknown_topics_are_listed_until_added(admin_client, sign_in):
    handle_message("shelly/porte", b'{"battery": 87}')
    handle_message("devices/secret/commands", b"{}")
    found = admin_client.get("/devices/discovered").json()
    assert [(item["topic"], item["measures"]) for item in found] == [("shelly/porte", {"battery": 87})]
    assert admin_client.get("/devices/discovered", headers=sign_in("user")).status_code == 403

    add(admin_client, topic="shelly/porte")
    assert admin_client.get("/devices/discovered").json() == []


def test_position_is_fixed_then_gps(admin_client):
    device = add(admin_client, latitude=33.57, longitude=-7.59)
    url = f"/devices/{device['id']}/position"
    assert admin_client.get(url).json()["position"] == {"latitude": 33.57, "longitude": -7.59, "ts": None}

    admin_client.post(f"/api/v1/{device['token']}/telemetry", json={"gps": {"lat": 34.02, "lng": -6.84}})
    position = admin_client.get(url).json()["position"]
    assert (position["latitude"], position["longitude"]) == (34.02, -6.84)
    assert position["ts"] is not None
    assert admin_client.get("/overview").json()["devices"][0]["position"] == position


@pytest.mark.parametrize("values", [{"latitude": 33}, {"latitude": 91, "longitude": 0}])
def test_invalid_position_is_refused(admin_client, values):
    assert admin_client.post("/devices", json={"name": "X", **values}).status_code == 422


def test_user_reads_position_only_with_a_map_widget(admin_client, sign_in):
    user = sign_in("user")
    device = add(admin_client, latitude=33.57, longitude=-7.59)
    url = f"/devices/{device['id']}/position"
    assign_to_first_user(admin_client, create_page(admin_client, "P", [widget("value", device["id"], "x")]))
    assert admin_client.get(url, headers=user).status_code == 403
    assign_to_first_user(admin_client, create_page(admin_client, "Q", [widget("map", device["id"], None)]))
    assert admin_client.get(url, headers=user).status_code == 200
