from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.formats import PayloadError, decode
from app.models import Device, DeviceProfile
from app.schemas import MessageTest, MessageTestResult, ProfileIn, ProfileOut, RejectedValue, TestedMeasure
from app.security import require_admin
from app.translation import flatten, sort_measures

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


@router.post("/test-message", response_model=MessageTestResult, dependencies=admin_only)
def test_message(data: MessageTest):
    """Lit un message comme a la reception, sans rien enregistrer."""
    mapping = {key: rule.model_dump() for key, rule in data.mapping.items()}
    try:
        payload = decode(data.message.encode(), data.data_format)
    except PayloadError as error:
        return MessageTestResult(error=str(error))
    measures, rejected = sort_measures(payload, mapping)
    received = flatten(payload)
    return MessageTestResult(
        measures=[
            TestedMeasure(
                key=key, value=value,
                unit=mapping.get(key, {}).get("unit", ""), type=mapping.get(key, {}).get("type", "number"),
            )
            for key, value in measures.items()
        ],
        rejected=[RejectedValue(key=key, reason=reason) for key, reason in rejected],
        missing=[key for key, rule in mapping.items() if rule["path"] not in received],
    )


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
    values = data.model_dump()
    if "expected_interval" not in data.model_fields_set:
        del values["expected_interval"]  # un client qui ignore ce champ ne le remet pas a 60
    for field, value in values.items():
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
