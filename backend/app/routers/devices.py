from secrets import token_hex

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.alarms import resolve_alarms
from app.database import get_db
from app.models import Alarm, Device, DeviceProfile, Telemetry, Widget
from app.schemas import DeviceIn, DeviceOut
from app.security import require_admin

router = APIRouter(prefix="/devices", tags=["devices"])
admin_only = [Depends(require_admin)]


def get_device_or_404(device_id: int, db: Session = Depends(get_db)) -> Device:
    device = db.get(Device, device_id)
    if device is None:
        raise HTTPException(404, "Device introuvable")
    return device


def check_profile(db: Session, profile_id: int) -> None:
    if db.get(DeviceProfile, profile_id) is None:
        raise HTTPException(404, "Profil introuvable")


@router.post("", response_model=DeviceOut, status_code=201, dependencies=admin_only)
def create_device(data: DeviceIn, db: Session = Depends(get_db)):
    check_profile(db, data.profile_id)
    device = Device(**data.model_dump(), token=token_hex(16))
    db.add(device)
    db.commit()
    db.refresh(device)
    return device


@router.get("", response_model=list[DeviceOut], dependencies=admin_only)
def list_devices(db: Session = Depends(get_db)):
    return db.scalars(select(Device).order_by(Device.id)).all()


@router.get("/{device_id}", response_model=DeviceOut, dependencies=admin_only)
def read_device(device: Device = Depends(get_device_or_404)):
    return device


@router.put("/{device_id}", response_model=DeviceOut, dependencies=admin_only)
def update_device(
    data: DeviceIn,
    device: Device = Depends(get_device_or_404),
    db: Session = Depends(get_db),
):
    check_profile(db, data.profile_id)
    if device.profile_id != data.profile_id:
        resolve_alarms(db, Alarm.device_id == device.id)  # les regles de l'ancien profil ne s'appliquent plus
    device.name = data.name
    device.profile_id = data.profile_id
    db.commit()
    db.refresh(device)
    return device


@router.delete("/{device_id}", status_code=204, dependencies=admin_only)
def delete_device(
    device: Device = Depends(get_device_or_404),
    db: Session = Depends(get_db),
):
    # Match the foreign key actions when SQLite constraints are disabled.
    db.execute(update(Widget).where(Widget.device_id == device.id).values(device_id=None))
    db.execute(delete(Telemetry).where(Telemetry.device_id == device.id))
    db.delete(device)
    db.commit()
