import json
import logging
import os

import paho.mqtt.client as mqtt

from app.database import SessionLocal
from app.ingestion import ingest

logger = logging.getLogger("uvicorn.error")
TOPIC = "devices/+/telemetry"
_client: mqtt.Client | None = None


def publish_command(token: str, payload: dict) -> bool:
    """Publie une commande. Retourne False si le broker est injoignable."""
    if _client is None or not _client.is_connected():
        return False
    info = _client.publish(f"devices/{token}/commands", json.dumps(payload), qos=1)
    return info.rc == mqtt.MQTT_ERR_SUCCESS


def handle_message(topic: str, raw: bytes) -> int | None:
    token = topic.split("/")[1]
    try:
        payload = json.loads(raw)
    except ValueError:
        logger.warning("MQTT : message ignore (JSON invalide)")
        return None
    if not isinstance(payload, dict):
        logger.warning("MQTT : message ignore (un objet JSON est attendu)")
        return None

    with SessionLocal() as db:
        saved = ingest(db, token, payload)
    if saved is None:
        logger.warning("MQTT : token inconnu")
    else:
        logger.info("MQTT : %s mesure(s) enregistree(s)", saved)
    return saved


def on_connect(client, userdata, flags, reason_code, properties):
    client.subscribe(TOPIC)
    logger.info("MQTT : abonne a %s", TOPIC)


def on_message(client, userdata, message):
    try:
        handle_message(message.topic, message.payload)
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