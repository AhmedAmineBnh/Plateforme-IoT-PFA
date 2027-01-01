"""Equipements virtuels : remplacent le materiel absent et publient en MQTT comme de vrais appareils."""
import argparse
import json
import os
import random
import secrets
import time

import paho.mqtt.client as mqtt
from sqlalchemy import insert, select
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import Device, DeviceProfile, Page, Rule, User, Widget, page_users
from app.sensor_models import number

PUBLISH_SECONDS = 5
SWITCH = {"power": {"path": "power", "type": "boolean", "unit": "", "min": None, "max": None}}

# "ranges" : valeurs simulees d'un capteur ; "state" : etat de depart d'un actionneur.
CATALOG = [
    {
        "name": "Capteur DHT22 - Salle serveur",
        "profile": "DHT22 - Température et humidité",
        "mapping": {
            "temperature": number("temperature", "°C", 0, 50),
            "humidity": number("humidity", "%", 0, 100),
        },
        "position": (33.5898, -7.6039),
        "rule": ("temperature", ">", 30),
        "ranges": {"temperature": (20, 27), "humidity": (40, 60)},
    },
    {
        "name": "Détecteur de gaz MQ-2 - Cuisine",
        "profile": "MQ-2 - Gaz et fumée",
        "mapping": {"gas": number("gas", "ppm", 0, 2000)},
        "position": (33.5731, -7.5898),
        "rule": ("gas", ">", 1000),
        "ranges": {"gas": (150, 450)},
    },
    {
        "name": "Lampe connectée - Salon",
        "profile": "Relais - Lampe",
        "mapping": SWITCH,
        "position": (33.5820, -7.6320),
        "state": {"power": False},
    },
    {
        "name": "Ventilateur - Atelier",
        "profile": "Variateur - Ventilateur",
        "mapping": {"speed": number("speed", "%", 0, 100)},
        "position": (33.5650, -7.6180),
        "state": {"speed": 40},
    },
]

# Equipement (rang dans CATALOG), type, cle, largeur et hauteur sur grand ecran.
PAGE_TITLE = "Supervision du site"
PAGE_WIDGETS = [
    (0, "dial", "temperature", 4, 9), (1, "gauge", "gas", 4, 9), (2, "switch", "power", 4, 9),
    (0, "line", "temperature", 8, 9), (3, "slider", "speed", 4, 9),
    (0, "map", None, 6, 10), (1, "alarms", None, 6, 10),
]


def page_layouts() -> list[dict]:
    layouts, x, y = [], 0, 0
    for index, (_, _, _, width, height) in enumerate(PAGE_WIDGETS):
        layouts.append({
            "wide": {"x": x, "y": y, "w": width, "h": height},
            "medium": {"x": index % 2 * 3, "y": index // 2 * 10, "w": 3, "h": 10},
            "narrow": {"x": 0, "y": index * 10, "w": 1, "h": 10},
        })
        x += width
        if x == 12:
            x, y = 0, y + height
    return layouts


def install(db: Session) -> None:
    """Ajoute les equipements, leurs regles et une page attribuee aux utilisateurs."""
    names = [item["name"] for item in CATALOG]
    if db.scalar(select(Device.id).where(Device.name.in_(names)).limit(1)):
        raise SystemExit("Les equipements virtuels existent deja.")
    admin_id = db.scalar(select(User.id).where(User.role == "admin").order_by(User.id).limit(1))
    if admin_id is None:
        raise SystemExit("Creez d'abord un compte administrateur.")

    devices = []
    for item in CATALOG:
        profile = DeviceProfile(
            name=item["profile"], device_type="actuator" if "state" in item else "sensor",
            data_keys=list(item["mapping"]), mapping=item["mapping"],
        )
        db.add(profile)
        db.flush()
        latitude, longitude = item["position"]
        devices.append(Device(
            name=item["name"], token=secrets.token_hex(16), profile_id=profile.id,
            latitude=latitude, longitude=longitude,
        ))
        if "rule" in item:
            key, operator, threshold = item["rule"]
            db.add(Rule(profile_id=profile.id, data_key=key, operator=operator, threshold=threshold))
    page = Page(title=PAGE_TITLE, created_by=admin_id)
    db.add_all([*devices, page])
    db.flush()

    for (rank, kind, key, _, _), layout in zip(PAGE_WIDGETS, page_layouts()):
        db.add(Widget(page_id=page.id, device_id=devices[rank].id, type=kind, data_key=key, layout=layout))
    for user_id in db.scalars(select(User.id).where(User.role == "user")):
        db.execute(insert(page_users).values(page_id=page.id, user_id=user_id))
    db.commit()


def next_values(ranges: dict, previous: dict) -> dict:
    """Avance doucement vers une valeur tiree au hasard, comme une vraie mesure."""
    values = {}
    for key, (low, high) in ranges.items():
        current = previous.get(key, (low + high) / 2)
        values[key] = round(current + (random.uniform(low, high) - current) * 0.2, 1)
    return values


def apply_command(state: dict, payload: bytes) -> dict:
    """Garde seulement les cles connues de l'actionneur."""
    try:
        command = json.loads(payload)
    except ValueError:
        return state
    if not isinstance(command, dict):
        return state
    return state | {key: value for key, value in command.items() if key in state}


def load_tokens() -> dict[str, str]:
    names = [item["name"] for item in CATALOG]
    with SessionLocal() as db:
        rows = db.execute(select(Device.name, Device.token).where(Device.name.in_(names)))
        return {name: token for name, token in rows}


def run() -> None:
    states = {item["name"]: item.get("state", {}) for item in CATALOG}
    tokens = load_tokens()

    def publish(client, name):
        client.publish(f"devices/{tokens[name]}/telemetry", json.dumps(states[name]), qos=1)

    def on_connect(client, userdata, flags, reason_code, properties):
        client.subscribe("devices/+/commands", qos=1)
        print(f"{len(tokens)} equipements virtuels connectes", flush=True)

    def on_message(client, userdata, message):
        token = message.topic.split("/")[1]
        for item in CATALOG:
            name = item["name"]
            if "state" in item and tokens.get(name) == token:
                states[name] = apply_command(states[name], message.payload)
                publish(client, name)

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    client.on_connect = on_connect
    client.on_message = on_message
    client.connect_async(os.getenv("MQTT_HOST", "localhost"), int(os.getenv("MQTT_PORT", "1883")))
    client.loop_start()
    while True:
        tokens = load_tokens()  # un equipement supprime dans l'interface cesse d'envoyer
        for item in CATALOG:
            name = item["name"]
            if name not in tokens:
                continue
            if "ranges" in item:
                states[name] = next_values(item["ranges"], states[name])
            publish(client, name)
        time.sleep(PUBLISH_SECONDS)


def main() -> None:
    parser = argparse.ArgumentParser(description="Equipements virtuels de la plateforme IoT")
    parser.add_argument("--install", action="store_true", help="creer les equipements, puis quitter")
    if parser.parse_args().install:
        with SessionLocal() as db:
            install(db)
        print(f"{len(CATALOG)} equipements crees.")
    else:
        run()


if __name__ == "__main__":
    main()
