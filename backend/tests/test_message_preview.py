import pytest
from sqlalchemy import func, select

from app.database import SessionLocal
from app.models import DeviceProfile, Telemetry

URL = "/profiles/test-message"
MAPPING = {
    "temperature": {"path": "air.temp", "unit": "°C", "min": -40, "max": 80},
    "humidity": {"path": "air.hum", "unit": "%", "min": 0, "max": 100},
    "door": {"path": "door", "type": "boolean"},
}


@pytest.mark.parametrize("data_format, message", [
    ("json", '{"air": {"temp": 23.4, "hum": 140}, "noise": 3}'),
    ("xml", "<d><air><temp>23.4</temp><hum>140</hum></air><noise>3</noise></d>"),
    ("csv", "air.temp;air.hum;noise\n23,4;140;3"),
])
def test_preview_explains_every_value(admin_client, data_format, message):
    body = {"data_format": data_format, "mapping": MAPPING, "message": message}
    result = admin_client.post(URL, json=body).json()
    assert result["error"] is None
    assert result["measures"] == [{"key": "temperature", "value": 23.4, "unit": "°C", "type": "number"}]
    assert result["rejected"] == [
        {"key": "humidity", "reason": "supérieur au maximum 100"},
        {"key": "noise", "reason": "clé inconnue"},
    ]
    assert result["missing"] == ["door"]


def test_preview_saves_nothing(admin_client):
    admin_client.post(URL, json={"message": '{"temperature": 20}'})
    with SessionLocal() as db:
        assert db.scalar(select(func.count(Telemetry.id))) == 0
        assert db.scalar(select(func.count(DeviceProfile.id))) == 0


def test_unreadable_message_gives_the_reason(admin_client):
    result = admin_client.post(URL, json={"data_format": "xml", "message": "{}"}).json()
    assert result == {"error": "XML invalide", "measures": [], "rejected": [], "missing": []}


def test_preview_is_admin_only(client, sign_in):
    assert client.post(URL, json={"message": "{}"}).status_code == 401
    assert client.post(URL, json={"message": "{}"}, headers=sign_in("user")).status_code == 403
