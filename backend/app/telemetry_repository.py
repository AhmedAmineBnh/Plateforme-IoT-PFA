from abc import ABC, abstractmethod
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Telemetry


class TelemetryRepository(ABC):
    @abstractmethod
    def save(self, device_id: int, data_key: str, value: float, ts: datetime | None = None) -> Telemetry: ...

    @abstractmethod
    def latest(self, device_id: int, data_key: str) -> Telemetry | None: ...

    @abstractmethod
    def history(
        self, device_id: int, data_key: str, limit: int = 100, *, binary_only: bool = False,
    ) -> list[Telemetry]: ...


class SqlTelemetryRepository(TelemetryRepository):
    """Implementation SQLAlchemy : PostgreSQL, SQLite ou MySQL selon DATABASE_URL."""

    def __init__(self, db: Session):
        self.db = db

    def save(self, device_id, data_key, value, ts=None):
        measure = Telemetry(device_id=device_id, data_key=data_key, value=value, ts=ts)
        self.db.add(measure)
        self.db.commit()
        self.db.refresh(measure)
        return measure

    def latest(self, device_id, data_key):
        rows = self.history(device_id, data_key, limit=1)
        return rows[0] if rows else None

    def history(self, device_id, data_key, limit=100, *, binary_only=False):
        query = select(Telemetry).where(Telemetry.device_id == device_id, Telemetry.data_key == data_key)
        if binary_only:
            query = query.where(Telemetry.value.in_((0.0, 1.0)))
        query = query.order_by(Telemetry.ts.desc(), Telemetry.id.desc()).limit(limit)
        return list(reversed(self.db.scalars(query).all()))
