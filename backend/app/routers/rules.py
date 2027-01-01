from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.alarms import read_alarms, resolve_alarms
from app.database import get_db
from app.models import Alarm, DeviceProfile, Rule
from app.schemas import AlarmOut, RuleIn, RuleOut
from app.security import require_admin

router = APIRouter(tags=["regles et alarmes"], dependencies=[Depends(require_admin)])


def get_rule_or_404(rule_id: int, db: Session = Depends(get_db)) -> Rule:
    rule = db.get(Rule, rule_id)
    if rule is None:
        raise HTTPException(404, "Regle introuvable")
    return rule


def check_measure(db: Session, data: RuleIn) -> None:
    profile = db.get(DeviceProfile, data.profile_id)
    if profile is None:
        raise HTTPException(404, "Profil introuvable")
    if profile.mapping and data.data_key not in profile.mapping:
        raise HTTPException(422, "Cette mesure n'existe pas dans le profil")


@router.post("/rules", response_model=RuleOut, status_code=201)
def create_rule(data: RuleIn, db: Session = Depends(get_db)):
    check_measure(db, data)
    rule = Rule(**data.model_dump())
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return rule


@router.get("/rules", response_model=list[RuleOut])
def list_rules(db: Session = Depends(get_db)):
    return db.scalars(select(Rule).order_by(Rule.id)).all()


@router.put("/rules/{rule_id}", response_model=RuleOut)
def update_rule(data: RuleIn, rule: Rule = Depends(get_rule_or_404), db: Session = Depends(get_db)):
    check_measure(db, data)
    changes = {field: value for field, value in data.model_dump().items() if getattr(rule, field) != value}
    if changes:
        # La condition a change : la prochaine mesure rouvrira une alarme si besoin.
        resolve_alarms(db, Alarm.rule_id == rule.id)
    for field, value in changes.items():
        setattr(rule, field, value)
    db.commit()
    db.refresh(rule)
    return rule


@router.delete("/rules/{rule_id}", status_code=204)
def delete_rule(rule: Rule = Depends(get_rule_or_404), db: Session = Depends(get_db)):
    db.execute(delete(Alarm).where(Alarm.rule_id == rule.id))
    db.delete(rule)
    db.commit()


@router.get("/alarms", response_model=list[AlarmOut])
def list_alarms(active_only: bool = False, db: Session = Depends(get_db)):
    return read_alarms(db, active_only=active_only)
