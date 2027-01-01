from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import mqtt_adapter
from app.database import get_db
from app.models import Command, Device, DeviceProfile, User, Widget, page_users
from app.routers.devices import get_device_or_404
from app.schemas import CommandIn, CommandOut
from app.security import get_current_user
from app.translation import to_downlink

router = APIRouter(prefix="/devices", tags=["commandes"], dependencies=[Depends(get_current_user)])
COMMAND_WIDGETS = ("switch", "slider")


def check_access(db: Session, user: User, device_id: int, key: str | None = None) -> None:
    """L'admin commande tout ; l'utilisateur seulement les clés des widgets de commande de ses pages."""
    if user.role == "admin":
        return
    query = (
        select(Widget.id)
        .join(page_users, page_users.c.page_id == Widget.page_id)
        .where(page_users.c.user_id == user.id, Widget.device_id == device_id, Widget.type.in_(COMMAND_WIDGETS))
        .limit(1)
    )
    if key is not None:
        query = query.where(Widget.data_key == key)
    if db.scalar(query) is None:
        raise HTTPException(404, "Device introuvable")


@router.post("/{device_id}/commands", response_model=CommandOut, status_code=201)
def send_command(
    data: CommandIn,
    device: Device = Depends(get_device_or_404),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    check_access(db, user, device.id, data.key)
    profile = db.get(DeviceProfile, device.profile_id)
    if profile.device_type != "actuator":
        raise HTTPException(409, "Ce device n'est pas un actionneur")
    try:
        payload = to_downlink(data.key, data.value, profile.mapping)
    except ValueError as error:
        raise HTTPException(422, str(error))
    if not mqtt_adapter.publish_command(device.token, payload):
        raise HTTPException(503, "Broker MQTT indisponible")

    command = Command(
        device_id=device.id,
        name=data.key,
        params={"value": data.value, "payload": payload},
        status="sent",
    )
    db.add(command)
    db.commit()
    db.refresh(command)
    return command


@router.get("/{device_id}/commands", response_model=list[CommandOut])
def list_commands(
    device: Device = Depends(get_device_or_404),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    check_access(db, user, device.id)
    query = select(Command).where(Command.device_id == device.id).order_by(Command.id.desc()).limit(20)
    return db.scalars(query).all()