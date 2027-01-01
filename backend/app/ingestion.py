import logging
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.alarms import evaluate_rules
from app.formats import PayloadError, decode
from app.models import Command, Device, DeviceProfile
from app.realtime import publish
from app.schemas import TelemetryReading
from app.telemetry_repository import SqlTelemetryRepository
from app.translation import translate

logger = logging.getLogger("uvicorn.error")


def confirm_commands(db: Session, device_id: int, measures: dict[str, float]):
    """L'etat renvoye par l'actionneur confirme les commandes en attente."""
    pending = db.scalars(select(Command).where(Command.device_id == device_id, Command.status == "sent"))
    for command in pending:
        if measures.get(command.name) == float(command.params["value"]):
            command.status = "confirmed"


def ingest(db: Session, token: str, raw: bytes) -> int | None:
    """Enregistre les mesures d'un device. Retourne None si le token est inconnu."""
    device = db.scalar(select(Device).where(Device.token == token))
    return None if device is None else store(db, device, raw)


def find_by_topic(db: Session, topic: str) -> tuple[Device, str] | None:
    """Equipement qui publie sur son propre topic, et la fin du topic s'il est declare avec /#."""
    best = None
    for device in db.scalars(select(Device).where(Device.topic.is_not(None))):
        if device.topic == topic:
            return device, ""
        prefix = device.topic.removesuffix("#")
        if prefix != device.topic and topic.startswith(prefix) and len(topic) > len(prefix):
            if best is None or len(device.topic) > len(best[0].topic):
                best = device, topic[len(prefix):]
    return best


def store(db: Session, device: Device, raw: bytes, subtopic: str = "") -> int:
    """Traduit et enregistre un message. Leve PayloadError s'il ne respecte pas le format du profil."""
    profile = db.get(DeviceProfile, device.profile_id)
    now = datetime.now(timezone.utc)
    device.last_seen = now
    try:
        payload = decode(raw, profile.data_format)
    except PayloadError:
        db.commit()  # le message est illisible, mais l'equipement a bien parle
        raise
    if subtopic:  # maison/salon/# : la fin du topic nomme la mesure
        payload = {subtopic.replace("/", "."): payload["value"] if set(payload) == {"value"} else payload}
    measures, errors = translate(payload, profile.mapping)
    for error in errors:
        logger.warning("Device %s, mesure rejetee : %s", device.id, error)

    if measures:
        device.last_measure_at = now
    repo = SqlTelemetryRepository(db)
    for key, value in measures.items():
        saved = repo.save(device.id, key, value)
        publish(TelemetryReading.model_validate(saved).model_dump(mode="json"))

    confirm_commands(db, device.id, measures)
    evaluate_rules(db, device, measures)
    db.commit()
    return len(measures)
