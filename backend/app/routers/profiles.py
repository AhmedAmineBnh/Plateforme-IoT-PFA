from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Device, DeviceProfile
from app.schemas import ProfileIn, ProfileOut
from app.security import require_admin

router = APIRouter(prefix="/profiles", tags=["profiles"])
admin_only = [Depends(require_admin)]


def get_profile_or_404(profile_id: int, db: Session = Depends(get_db)) -> DeviceProfile:
    profile = db.get(DeviceProfile, profile_id)
    if profile is None:
        raise HTTPException(404, "Profil introuvable")
    return profile


def save(db: Session, profile: DeviceProfile) -> DeviceProfile:
    try:
        db.add(profile)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Un profil porte deja ce nom")
    db.refresh(profile)
    return profile


@router.post("", response_model=ProfileOut, status_code=201, dependencies=admin_only)
def create_profile(data: ProfileIn, db: Session = Depends(get_db)):
    return save(db, DeviceProfile(**data.model_dump()))


@router.get("", response_model=list[ProfileOut], dependencies=admin_only)
def list_profiles(db: Session = Depends(get_db)):
    return db.scalars(select(DeviceProfile).order_by(DeviceProfile.id)).all()


@router.get("/{profile_id}", response_model=ProfileOut, dependencies=admin_only)
def read_profile(profile: DeviceProfile = Depends(get_profile_or_404)):
    return profile


@router.put("/{profile_id}", response_model=ProfileOut, dependencies=admin_only)
def update_profile(
    data: ProfileIn,
    profile: DeviceProfile = Depends(get_profile_or_404),
    db: Session = Depends(get_db),
):
    for field, value in data.model_dump().items():
        setattr(profile, field, value)
    return save(db, profile)


@router.delete("/{profile_id}", status_code=204, dependencies=admin_only)
def delete_profile(
    profile: DeviceProfile = Depends(get_profile_or_404),
    db: Session = Depends(get_db),
):
    if db.scalar(select(Device.id).where(Device.profile_id == profile.id).limit(1)):
        raise HTTPException(409, "Profil utilise par au moins un device")
    db.delete(profile)
    db.commit()
