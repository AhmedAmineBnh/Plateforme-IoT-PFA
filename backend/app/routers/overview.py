from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.alarms import read_alarms
from app.database import get_db
from app.models import Alarm, Device, DeviceProfile, Telemetry
from app.positions import find_position, latest_rows
from app.schemas import LatestMeasure, OverviewDevice, OverviewOut
from app.security import require_admin

router = APIRouter(tags=["vue d'ensemble"], dependencies=[Depends(require_admin)])


def latest_measures(db: Session, mappings: dict[int, dict]) -> dict[int, list[LatestMeasure]]:
    """Derniere mesure de chaque cle, par equipement."""
    measures: dict[int, list[LatestMeasure]] = {}
    for row in latest_rows(db):
        rule = mappings.get(row.device_id, {}).get(row.data_key, {})
        measures.setdefault(row.device_id, []).append(LatestMeasure(
            key=row.data_key, value=row.value, ts=row.ts,
            unit=rule.get("unit") or "", type=rule.get("type") or "number",
        ))
    return measures


@router.get("/overview", response_model=OverviewOut)
def read_overview(db: Session = Depends(get_db)):
    rows = db.execute(
        select(Device, DeviceProfile).join(DeviceProfile, Device.profile_id == DeviceProfile.id).order_by(Device.name)
    ).all()
    measures = latest_measures(db, {device.id: profile.mapping or {} for device, profile in rows})
    since = datetime.now(timezone.utc) - timedelta(hours=24)

    return OverviewOut(
        devices=[
            OverviewDevice(
                id=device.id, name=device.name, profile_name=profile.name, status=device.status,
                last_seen=device.last_seen, last_measure_at=device.last_measure_at,
                measures=measures.get(device.id, []),
                position=find_position(device, measures.get(device.id, [])),
            )
            for device, profile in rows
        ],
        active_alarm_count=db.scalar(select(func.count(Alarm.id)).where(Alarm.resolved_at.is_(None))),
        active_alarms=read_alarms(db, active_only=True, limit=8),
        measures_last_24h=db.scalar(select(func.count(Telemetry.id)).where(Telemetry.ts >= since)),
    )
