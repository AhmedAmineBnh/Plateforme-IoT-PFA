import math
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Device, DeviceProfile
from app.telemetry_repository import SqlTelemetryRepository


def translate(payload: dict, profile: DeviceProfile) -> dict[str, float]:
    """Version simple : garde les valeurs numeriques. Le mapping viendra avec US-05-01."""
    return {
        key: float(value)
        for key, value in payload.items()
        if isinstance(value, (int, float)) and math.isfinite(value) and len(key) <= 100
    }


def ingest(db: Session, token: str, payload: dict) -> int | None:
    """Enregistre les mesures d'un device. Retourne None si le token est inconnu."""
    device = db.scalar(select(Device).where(Device.token == token))
    if device is None:
        return None

    measures = translate(payload, db.get(DeviceProfile, device.profile_id))
    repo = SqlTelemetryRepository(db)
    for key, value in measures.items():
        repo.save(device.id, key, value)

    device.last_seen = datetime.now(timezone.utc)
    db.commit()
    return len(measures)