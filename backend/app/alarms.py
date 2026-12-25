"""Evaluation des regles de seuil d'un profil."""
import operator

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Alarm, Device, Rule

OPERATORS = {">": operator.gt, "<": operator.lt, "=": operator.eq}


def evaluate_rules(db: Session, device: Device, measures: dict[str, float]):
    """Cree une alarme pour chaque mesure qui depasse une regle active."""
    rules = db.scalars(select(Rule).where(Rule.profile_id == device.profile_id, Rule.enabled))
    for rule in rules:
        value = measures.get(rule.data_key)
        if value is not None and OPERATORS[rule.operator](value, rule.threshold):
            db.add(Alarm(rule_id=rule.id, device_id=device.id, value=value))