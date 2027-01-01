from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.alarms import read_alarms
from app.database import get_db
from app.models import Alarm, User, Widget, page_users
from app.positions import find_position, latest_rows
from app.routers.devices import get_device_or_404
from app.schemas import AlarmOut, DevicePosition, TelemetryReading
from app.security import get_current_user
from app.telemetry_repository import SqlTelemetryRepository

router = APIRouter(prefix="/devices", tags=["télémétrie"])


def can_read(db: Session, user: User, device_id: int, key: str) -> bool:
    """L'admin lit tout ; l'utilisateur seulement les mesures affichées sur ses pages."""
    if user.role == "admin":
        return True
    query = (
        select(Widget.id)
        .join(page_users, page_users.c.page_id == Widget.page_id)
        .where(page_users.c.user_id == user.id, Widget.device_id == device_id, Widget.data_key == key)
        .limit(1)
    )
    return db.scalar(query) is not None


@router.get("/{device_id}/telemetry", response_model=list[TelemetryReading])
def read_telemetry(
    device_id: Annotated[int, Path(gt=0, le=2**31 - 1)],
    key: Annotated[str, Query(min_length=1, max_length=100, pattern=r"^[^\x00]*$")],
    db: Annotated[Session, Depends(get_db)],
    response: Response,
    user: Annotated[User, Depends(get_current_user)],
    limit: Annotated[int, Query(ge=1, le=100)] = 60,
    binary_only: bool = False,
) -> list[TelemetryReading]:
    # Vérifier le droit d'abord : un refus ne révèle pas si l'équipement existe.
    if not can_read(db, user, device_id, key):
        raise HTTPException(403, "Accès refusé à ces mesures")
    get_device_or_404(device_id, db)
    response.headers["Cache-Control"] = "no-store"
    readings = SqlTelemetryRepository(db).history(device_id, key, limit=limit, binary_only=binary_only)
    return [TelemetryReading.model_validate(reading) for reading in readings]


def has_widget(db: Session, user: User, device_id: int, kind: str) -> bool:
    """L'utilisateur lit les alarmes ou la position d'un équipement s'il a le widget correspondant."""
    if user.role == "admin":
        return True
    query = (
        select(Widget.id)
        .join(page_users, page_users.c.page_id == Widget.page_id)
        .where(page_users.c.user_id == user.id, Widget.device_id == device_id, Widget.type == kind)
        .limit(1)
    )
    return db.scalar(query) is not None


@router.get("/{device_id}/alarms", response_model=list[AlarmOut])
def read_device_alarms(
    device_id: Annotated[int, Path(gt=0, le=2**31 - 1)],
    db: Annotated[Session, Depends(get_db)],
    response: Response,
    user: Annotated[User, Depends(get_current_user)],
) -> list[AlarmOut]:
    if not has_widget(db, user, device_id, "alarms"):
        raise HTTPException(403, "Accès refusé à ces alarmes")
    get_device_or_404(device_id, db)
    response.headers["Cache-Control"] = "no-store"
    return read_alarms(db, Alarm.device_id == device_id, limit=20)


@router.get("/{device_id}/position", response_model=DevicePosition)
def read_device_position(
    device_id: Annotated[int, Path(gt=0, le=2**31 - 1)],
    db: Annotated[Session, Depends(get_db)],
    response: Response,
    user: Annotated[User, Depends(get_current_user)],
) -> DevicePosition:
    if not has_widget(db, user, device_id, "map"):
        raise HTTPException(403, "Accès refusé à cette position")
    device = get_device_or_404(device_id, db)
    response.headers["Cache-Control"] = "no-store"
    measures = [TelemetryReading.model_validate(row) for row in latest_rows(db, device_id)]
    return DevicePosition(device_name=device.name, status=device.status, position=find_position(device, measures))
