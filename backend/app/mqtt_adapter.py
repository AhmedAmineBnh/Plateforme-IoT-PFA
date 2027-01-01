import json
import logging
import os

import paho.mqtt.client as mqtt

from app import discovery
from app.database import SessionLocal
from app.formats import PayloadError
from app.ingestion import find_by_topic, ingest, store

logger = logging.getLogger("uvicorn.error")
TOPIC = "#"  # tous les topics : un appareil du commerce ne permet pas toujours de choisir le sien
_client: mqtt.Client | None = None


def publish_command(token: str, payload: dict) -> bool:
    """Publie une commande. Retourne False si le broker est injoignable."""
    if _client is None or not _client.is_connected():
        return False
    info = _client.publish(f"devices/{token}/commands", json.dumps(payload), qos=1)
    return info.rc == mqtt.MQTT_ERR_SUCCESS


def handle_message(topic: str, raw: bytes, retained: bool = False) -> int | None:
    if not topic.startswith("devices/"):
        return handle_custom_topic(topic, raw, retained)
    parts = topic.split("/")
    if len(parts) != 3 or parts[2] != "telemetry":
        return None  # nos propres commandes
    token = parts[1]
    with SessionLocal() as db:
        try:
            saved = ingest(db, token, raw)
        except PayloadError as error:
            logger.warning("MQTT : message ignore (%s)", error)
            return None
    if saved is None:
        logger.warning("MQTT : token inconnu")
    else:
        logger.info("MQTT : %s mesure(s) enregistree(s)", saved)
    return saved


def handle_custom_topic(topic: str, raw: bytes, retained: bool) -> int | None:
    with SessionLocal() as db:
        found = find_by_topic(db, topic)
        if found is None:
            discovery.remember(topic, raw)
            return None
        if retained:  # ancienne valeur gardee par le broker, pas une nouvelle mesure
            return None
        device, subtopic = found
        try:
            return store(db, device, raw, subtopic)
        except PayloadError as error:
            logger.warning("MQTT : message ignore sur %s (%s)", topic, error)
            return None


def on_connect(client, userdata, flags, reason_code, properties):
    client.subscribe(TOPIC)
    logger.info("MQTT : abonne a %s", TOPIC)


def on_message(client, userdata, message):
    try:
        handle_message(message.topic, message.payload, message.retain)
    except Exception:
        logger.exception("MQTT : erreur de traitement")


def start_mqtt() -> mqtt.Client | None:
    host = os.getenv("MQTT_HOST")
    if not host:
        return None  # pas de broker configure (tests)
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    client.on_connect = on_connect
    client.on_message = on_message
    client.connect_async(host, int(os.getenv("MQTT_BROKER_PORT", "1883")))
    client.loop_start()
    global _client
    _client = client
    return client