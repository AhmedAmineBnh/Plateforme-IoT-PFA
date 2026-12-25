from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Alarm, Device, DeviceProfile, Rule
from app.schemas import AlarmOut, RuleIn, RuleOut
from app.security import require_admin

router = APIRouter(tags=["regles et alarmes"], dependencies=[Depends(require_admin)])


@router.post("/rules", response_model=RuleOut, status_code=201)
def create_rule(data: RuleIn, db: Session = Depends(get_db)):
    if db.get(DeviceProfile, data.profile_id) is None:
        raise HTTPException(404, "Profil introuvable")
    rule = Rule(**data.model_dump())
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return rule


@router.get("/rules", response_model=list[RuleOut])
def list_rules(db: Session = Depends(get_db)):
    return db.scalars(select(Rule).order_by(Rule.id)).all()


@router.delete("/rules/{rule_id}", status_code=204)
def delete_rule(rule_id: int, db: Session = Depends(get_db)):
    rule = db.get(Rule, rule_id)
    if rule is None:
        raise HTTPException(404, "Regle introuvable")
    db.execute(delete(Alarm).where(Alarm.rule_id == rule_id))
    db.delete(rule)
    db.commit()


@router.get("/alarms", response_model=list[AlarmOut])
def list_alarms(db: Session = Depends(get_db)):
    query = (
        select(Alarm, Rule, Device.name)
        .join(Rule, Alarm.rule_id == Rule.id)
        .join(Device, Alarm.device_id == Device.id)
        .order_by(Alarm.id.desc())
        .limit(100)
    )
    return [
        AlarmOut(
            id=alarm.id,
            device_id=alarm.device_id,
            device_name=device_name,
            data_key=rule.data_key,
            operator=rule.operator,
            threshold=rule.threshold,
            value=alarm.value,
            created_at=alarm.created_at,
        )
        for alarm, rule, device_name in db.execute(query)
    ]