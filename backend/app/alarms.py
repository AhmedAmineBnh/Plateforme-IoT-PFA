"""Evaluation des regles de seuil d'un profil."""
import operator
from datetime import datetime, timezone

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models import Alarm, Device, Rule
from app.schemas import AlarmOut

OPERATORS = {">": operator.gt, "<": operator.lt, "=": operator.eq}


def resolve_alarms(db: Session, *conditions) -> None:
    """Passe les alarmes actives concernees a l'etat resolu."""
    db.execute(
        update(Alarm).where(Alarm.resolved_at.is_(None), *conditions).values(resolved_at=datetime.now(timezone.utc))
    )


def evaluate_rules(db: Session, device: Device, measures: dict[str, float]):
    """Ouvre une alarme quand une mesure depasse une regle, la resout au retour a la normale."""
    rules = db.scalars(select(Rule).where(Rule.profile_id == device.profile_id, Rule.enabled)).all()
    for rule in rules:
        value = measures.get(rule.data_key)
        if value is None:
            continue
        same_alarm = (Alarm.rule_id == rule.id, Alarm.device_id == device.id)
        if not OPERATORS[rule.operator](value, rule.threshold):
            resolve_alarms(db, *same_alarm)
        elif db.scalar(select(Alarm.id).where(Alarm.resolved_at.is_(None), *same_alarm).limit(1)) is None:
            db.add(Alarm(
                rule_id=rule.id, device_id=device.id, value=value,
                data_key=rule.data_key, operator=rule.operator, threshold=rule.threshold,
            ))


def read_alarms(db: Session, *conditions, active_only: bool = False, limit: int = 100) -> list[AlarmOut]:
    """Les alarmes les plus recentes d'abord."""
    query = select(Alarm, Device.name).join(Device, Alarm.device_id == Device.id).where(*conditions)
    if active_only:
        query = query.where(Alarm.resolved_at.is_(None))
    return [
        AlarmOut(
            id=alarm.id,
            device_id=alarm.device_id,
            device_name=device_name,
            data_key=alarm.data_key,
            operator=alarm.operator,
            threshold=alarm.threshold,
            value=alarm.value,
            created_at=alarm.created_at,
            resolved_at=alarm.resolved_at,
        )
        for alarm, device_name in db.execute(query.order_by(Alarm.id.desc()).limit(limit))
    ]
