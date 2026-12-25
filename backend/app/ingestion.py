import logging
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.alarms import evaluate_rules
from app.models import Command, Device, DeviceProfile
from app.realtime import publish
from app.telemetry_repository import SqlTelemetryRepository
from app.translation import translate

logger = logging.getLogger("uvicorn.error")


def confirm_commands(db: Session, device_id: int, measures: dict[str, float]):
    """L'etat renvoye par l'actionneur confirme les commandes en attente."""
    pending = db.scalars(select(Command).where(Command.device_id == device_id, Command.status == "sent"))
    for command in pending:
        if measures.get(command.name) == float(command.params["value"]):
            command.status = "confirmed"


def ingest(db: Session, token: str, payload: dict) -> int | None:
    """Enregistre les mesures d'un device. Retourne None si le token est inconnu."""
    device = db.scalar(select(Device).where(Device.token == token))
    if device is None:
        return None

    profile = db.get(DeviceProfile, device.profile_id)
    measures, errors = translate(payload, profile.mapping)
    for error in errors:
        logger.warning("Device %s, mesure rejetee : %s", device.id, error)

    repo = SqlTelemetryRepository(db)
    for key, value in measures.items():
        saved = repo.save(device.id, key, value)
        ts = saved.ts if saved.ts.tzinfo else saved.ts.replace(tzinfo=timezone.utc)
        publish({"device_id": device.id, "key": key, "value": value, "ts": ts.isoformat()})

    confirm_commands(db, device.id, measures)
    evaluate_rules(db, device, measures)
    device.last_seen = datetime.now(timezone.utc)
    db.commit()
    return len(measures)