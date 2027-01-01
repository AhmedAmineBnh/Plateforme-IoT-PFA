from secrets import token_hex

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import discovery
from app.alarms import resolve_alarms
from app.database import get_db
from app.formats import PayloadError, decode
from app.ingestion import find_by_topic
from app.models import Alarm, Device, DeviceProfile, Telemetry, Widget
from app.schemas import DeviceIn, DeviceOut, DiscoveredTopic
from app.security import require_admin
from app.translation import translate

router = APIRouter(prefix="/devices", tags=["devices"])
admin_only = [Depends(require_admin)]
GENERIC_PROFILE = "Appareil générique"


def get_device_or_404(device_id: int, db: Session = Depends(get_db)) -> Device:
    device = db.get(Device, device_id)
    if device is None:
        raise HTTPException(404, "Device introuvable")
    return device


def choose_profile(db: Session, profile_id: int | None) -> int:
    """Sans profil choisi, l'appareil prend le profil generique, cree au premier besoin."""
    if profile_id is not None:
        if db.get(DeviceProfile, profile_id) is None:
            raise HTTPException(404, "Profil introuvable")
        return profile_id
    profile = db.scalar(select(DeviceProfile).where(DeviceProfile.name == GENERIC_PROFILE))
    if profile is None:
        profile = DeviceProfile(name=GENERIC_PROFILE, data_format="auto", data_keys=[], mapping={})
        db.add(profile)
        db.flush()
    return profile.id


def save(db: Session, device: Device) -> Device:
    try:
        db.add(device)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Ce topic est déjà utilisé par un autre équipement")
    db.refresh(device)
    return device


def readable_measures(raw: bytes) -> dict[str, float]:
    try:
        return translate(decode(raw, "auto"), {})[0]
    except PayloadError:
        return {}


@router.post("", response_model=DeviceOut, status_code=201, dependencies=admin_only)
def create_device(data: DeviceIn, db: Session = Depends(get_db)):
    values = data.model_dump() | {"profile_id": choose_profile(db, data.profile_id)}
    return save(db, Device(**values, token=token_hex(16)))


@router.get("", response_model=list[DeviceOut], dependencies=admin_only)
def list_devices(db: Session = Depends(get_db)):
    return db.scalars(select(Device).order_by(Device.id)).all()


@router.get("/discovered", response_model=list[DiscoveredTopic], dependencies=admin_only)
def list_discovered_topics(db: Session = Depends(get_db)):
    """Appareils qui publient sur le broker sans etre encore enregistres."""
    return [
        DiscoveredTopic(
            topic=topic, message=raw[:200].decode(errors="replace"), measures=readable_measures(raw), seen_at=seen,
        )
        for topic, raw, seen in discovery.recent()
        if find_by_topic(db, topic) is None
    ]


@router.get("/{device_id}", response_model=DeviceOut, dependencies=admin_only)
def read_device(device: Device = Depends(get_device_or_404)):
    return device


@router.put("/{device_id}", response_model=DeviceOut, dependencies=admin_only)
def update_device(
    data: DeviceIn,
    device: Device = Depends(get_device_or_404),
    db: Session = Depends(get_db),
):
    values = data.model_dump() | {"profile_id": choose_profile(db, data.profile_id)}
    if device.profile_id != values["profile_id"]:
        resolve_alarms(db, Alarm.device_id == device.id)  # les regles de l'ancien profil ne s'appliquent plus
    for field, value in values.items():
        setattr(device, field, value)
    return save(db, device)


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
