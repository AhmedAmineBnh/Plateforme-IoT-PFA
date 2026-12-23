import logging
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Device, DeviceProfile
from app.telemetry_repository import SqlTelemetryRepository
from app.translation import translate

logger = logging.getLogger("uvicorn.error")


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
        repo.save(device.id, key, value)

    device.last_seen = datetime.now(timezone.utc)
    db.commit()
    return len(measures)