import importlib.util
from pathlib import Path

import pytest

from app.formats import decode
from app.sensor_models import SENSOR_MODELS
from app.translation import flatten, translate

SIMULATOR = Path(__file__).parents[2] / "simulator" / "simulate.py"
spec = importlib.util.spec_from_file_location("simulate", SIMULATOR)
simulator = importlib.util.module_from_spec(spec)
spec.loader.exec_module(simulator)


def test_models_create_valid_profiles(admin_client):
    models = admin_client.get("/sensor-models").json()
    assert [model["name"] for model in models] == ["DHT22", "DS18B20", "BMP280", "HC-SR04", "PIR", "MQ-2"]
    for model in models:
        response = admin_client.post("/profiles", json={"name": model["name"], "mapping": model["mapping"]})
        assert response.status_code == 201, response.text


def test_models_are_for_admins_only(client, sign_in):
    assert client.get("/sensor-models").status_code == 401
    assert client.get("/sensor-models", headers=sign_in("user")).status_code == 403


@pytest.mark.parametrize("data_format", ["json", "xml", "csv"])
@pytest.mark.parametrize("model", SENSOR_MODELS, ids=lambda model: model["id"])
def test_simulator_matches_every_model(model, data_format):
    message = simulator.encode(simulator.MODELS[model["id"]](), data_format).encode()
    measures, errors = translate(decode(message, data_format), model["mapping"])
    assert errors == []
    assert set(measures) == set(model["mapping"])


@pytest.mark.parametrize("data_format", ["json", "xml", "csv"])
def test_simulated_actuator_state_keeps_its_structure(data_format):
    message = simulator.encode({"relay": {"on": True}}, data_format).encode()
    assert flatten(decode(message, data_format)) == {"relay.on": True}
