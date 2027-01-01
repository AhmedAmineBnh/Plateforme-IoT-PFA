import pytest
from sqlalchemy import create_engine, inspect, text

from app.formats import PayloadError, decode
from app.migrations import add_missing_columns
from app.mqtt_adapter import handle_message

MAPPING = {
    "temperature": {"path": "air.temp", "unit": "°C"},
    "motion": {"path": "motion", "type": "boolean"},
}
MESSAGES = {
    "json": b'{"air": {"temp": 23.5}, "motion": true}',
    "xml": b"<data><air><temp>23.5</temp></air><motion>true</motion></data>",
    "csv": b"air.temp,motion\n23.5,1\n",
}


def create_device(client, data_format):
    body = {"name": data_format, "data_format": data_format, "mapping": MAPPING}
    profile = client.post("/profiles", json=body).json()
    assert profile["data_format"] == data_format
    return client.post("/devices", json={"name": "d", "profile_id": profile["id"]}).json()


@pytest.mark.parametrize("data_format", MESSAGES)
def test_each_format_gives_the_same_measures(admin_client, data_format):
    device = create_device(admin_client, data_format)

    response = admin_client.post(f"/api/v1/{device['token']}/telemetry", content=MESSAGES[data_format])
    assert response.json() == {"saved": 2}
    assert handle_message(f"devices/{device['token']}/telemetry", MESSAGES[data_format]) == 2

    url = f"/devices/{device['id']}/telemetry"
    for key, value in (("temperature", 23.5), ("motion", 1)):
        assert admin_client.get(url, params={"key": key, "limit": 1}).json()[0]["value"] == value


def test_message_in_another_format_is_refused(admin_client):
    device = create_device(admin_client, "xml")
    url = f"/api/v1/{device['token']}/telemetry"
    assert admin_client.post(url, content=MESSAGES["json"]).status_code == 422
    assert handle_message(f"devices/{device['token']}/telemetry", MESSAGES["csv"]) is None


@pytest.mark.parametrize("data_format, raw", [
    ("json", b"[1]"),
    ("json", b"\xff"),
    ("xml", b"<data></data>"),
    ("xml", b"<data><t>1</t><t>2</t></data>"),
    ("xml", b'<!DOCTYPE d [<!ENTITY a "1">]><d><t>&a;</t></d>'),
    ("csv", b"temperature"),
    ("csv", b"a,b\n1"),
    ("csv", b"a,a\n1,2"),
    ("csv", b"a\n1\n2"),
])
def test_invalid_messages(data_format, raw):
    with pytest.raises(PayloadError):
        decode(raw, data_format)


def test_french_csv():
    assert decode(b"temperature;porte\r\n21,5;false\r\n", "csv") == {"temperature": 21.5, "porte": False}


def test_limits_must_be_ordered(admin_client):
    body = {"name": "x", "mapping": {"t": {"path": "t", "min": 10, "max": 0}}}
    assert admin_client.post("/profiles", json=body).status_code == 422


def test_missing_columns_are_added_to_an_old_database(monkeypatch):
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE device_profiles (id INTEGER PRIMARY KEY, name VARCHAR(100))"))
        connection.execute(text("INSERT INTO device_profiles (name) VALUES ('ancien')"))

    monkeypatch.setattr("app.migrations.NEW_COLUMNS", [
        ("device_profiles", "data_format", "VARCHAR(10) NOT NULL DEFAULT 'json'", None),
    ])
    add_missing_columns(engine)
    add_missing_columns(engine)  # sans effet la seconde fois

    assert "data_format" in {column["name"] for column in inspect(engine).get_columns("device_profiles")}
    with engine.connect() as connection:
        assert connection.scalar(text("SELECT data_format FROM device_profiles")) == "json"
