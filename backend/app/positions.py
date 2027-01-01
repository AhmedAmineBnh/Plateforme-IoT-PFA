"""Position d'un equipement : GPS recu en telemetrie, sinon position fixe saisie par l'admin."""
from collections.abc import Iterable

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Device, Telemetry
from app.schemas import PositionOut

LATITUDE_KEYS = {"latitude", "lat"}
LONGITUDE_KEYS = {"longitude", "lon", "lng", "long"}


def find_position(device: Device, measures: Iterable) -> PositionOut | None:
    """`measures` : la derniere mesure de chaque cle (attributs key, value et ts)."""
    pairs: dict[str, dict] = {}
    for measure in measures:
        prefix, _, name = measure.key.rpartition(".")
        axis = name.lower()
        if axis in LATITUDE_KEYS and -90 <= measure.value <= 90:
            pairs.setdefault(prefix, {})["latitude"] = measure
        elif axis in LONGITUDE_KEYS and -180 <= measure.value <= 180:
            pairs.setdefault(prefix, {})["longitude"] = measure

    complete = [pair for pair in pairs.values() if len(pair) == 2]
    if complete:
        pair = max(complete, key=lambda item: item["latitude"].ts)
        return PositionOut(
            latitude=pair["latitude"].value, longitude=pair["longitude"].value, ts=pair["latitude"].ts,
        )
    if device.latitude is not None and device.longitude is not None:
        return PositionOut(latitude=device.latitude, longitude=device.longitude)
    return None


def latest_rows(db: Session, device_id: int | None = None) -> list[Telemetry]:
    """Derniere mesure de chaque cle, par equipement."""
    newest = select(func.max(Telemetry.id)).group_by(Telemetry.device_id, Telemetry.data_key)
    if device_id is not None:
        newest = newest.where(Telemetry.device_id == device_id)
    return list(db.scalars(select(Telemetry).where(Telemetry.id.in_(newest)).order_by(Telemetry.data_key)))
