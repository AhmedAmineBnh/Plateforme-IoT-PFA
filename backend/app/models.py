from datetime import datetime, timedelta, timezone

from sqlalchemy import JSON, Column, DateTime, ForeignKey, Index, String, Table, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


DEFAULT_INTERVAL = 60  # secondes entre deux messages, si le profil ne precise rien
MISSED_MESSAGES = 2  # un seul message en retard ne met pas l'equipement hors ligne


def created_at_column():
    return mapped_column(DateTime(timezone=True), server_default=func.now())


page_users = Table(
    "page_users",
    Base.metadata,
    Column("page_id", ForeignKey("pages.id", ondelete="CASCADE"), primary_key=True),
    Column("user_id", ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(10), default="user")
    created_at: Mapped[datetime] = created_at_column()


class DeviceProfile(Base):
    __tablename__ = "device_profiles"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)
    device_type: Mapped[str] = mapped_column(String(20), default="sensor")
    protocol: Mapped[str] = mapped_column(String(10), default="mqtt")
    data_format: Mapped[str] = mapped_column(String(10), default="json", server_default="json")
    data_keys: Mapped[list] = mapped_column(JSON, default=list)
    mapping: Mapped[dict] = mapped_column(JSON, default=dict)
    # Frequence d'envoi attendue, en secondes.
    expected_interval: Mapped[int] = mapped_column(default=DEFAULT_INTERVAL, server_default=str(DEFAULT_INTERVAL))
    created_at: Mapped[datetime] = created_at_column()


class Device(Base):
    __tablename__ = "devices"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    token: Mapped[str] = mapped_column(String(64), unique=True)
    profile_id: Mapped[int] = mapped_column(ForeignKey("device_profiles.id"))
    # Numero de serie ou adresse MAC : evite les doublons a l'import.
    identifier: Mapped[str | None] = mapped_column(String(100), unique=True)
    last_seen: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # dernier message, meme refuse
    last_measure_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # derniere mesure valide
    # Topic MQTT propre a l'appareil ; vide, il publie sur devices/{token}/telemetry.
    topic: Mapped[str | None] = mapped_column(String(200), unique=True)
    latitude: Mapped[float | None]
    longitude: Mapped[float | None]
    created_at: Mapped[datetime] = created_at_column()
    profile: Mapped[DeviceProfile] = relationship(lazy="joined", innerjoin=True)

    @property
    def status(self) -> str:
        """En ligne si une mesure valide est arrivee dans le delai du profil."""
        measured = self.last_measure_at
        if measured is None:
            return "offline"
        if measured.tzinfo is None:
            measured = measured.replace(tzinfo=timezone.utc)
        delay = timedelta(seconds=self.profile.expected_interval * MISSED_MESSAGES)
        return "online" if datetime.now(timezone.utc) - measured < delay else "offline"


class Telemetry(Base):
    __tablename__ = "telemetry"
    __table_args__ = (Index("ix_telemetry_device_key_ts", "device_id", "data_key", "ts"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    device_id: Mapped[int] = mapped_column(ForeignKey("devices.id", ondelete="CASCADE"))
    data_key: Mapped[str] = mapped_column(String(100))
    value: Mapped[float]
    ts: Mapped[datetime] = created_at_column()


class Command(Base):
    __tablename__ = "commands"

    id: Mapped[int] = mapped_column(primary_key=True)
    device_id: Mapped[int] = mapped_column(ForeignKey("devices.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(100))
    params: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(20), default="pending")
    created_at: Mapped[datetime] = created_at_column()


class Rule(Base):
    __tablename__ = "rules"

    id: Mapped[int] = mapped_column(primary_key=True)
    profile_id: Mapped[int] = mapped_column(ForeignKey("device_profiles.id", ondelete="CASCADE"))
    data_key: Mapped[str] = mapped_column(String(100))
    operator: Mapped[str] = mapped_column(String(2))
    threshold: Mapped[float]
    enabled: Mapped[bool] = mapped_column(default=True)


class Alarm(Base):
    __tablename__ = "alarms"

    id: Mapped[int] = mapped_column(primary_key=True)
    rule_id: Mapped[int] = mapped_column(ForeignKey("rules.id", ondelete="CASCADE"))
    device_id: Mapped[int] = mapped_column(ForeignKey("devices.id", ondelete="CASCADE"))
    # Copie de la condition : modifier la regle ne reecrit pas l'historique.
    data_key: Mapped[str | None] = mapped_column(String(100))
    operator: Mapped[str | None] = mapped_column(String(2))
    threshold: Mapped[float | None]
    value: Mapped[float]
    created_at: Mapped[datetime] = created_at_column()
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Page(Base):
    __tablename__ = "pages"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(150))
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = created_at_column()


class Widget(Base):
    __tablename__ = "widgets"

    id: Mapped[int] = mapped_column(primary_key=True)
    page_id: Mapped[int] = mapped_column(ForeignKey("pages.id", ondelete="CASCADE"))
    device_id: Mapped[int | None] = mapped_column(ForeignKey("devices.id", ondelete="SET NULL"))
    type: Mapped[str] = mapped_column(String(30))
    data_key: Mapped[str | None] = mapped_column(String(100))
    config: Mapped[dict] = mapped_column(JSON, default=dict)
    layout: Mapped[dict] = mapped_column(JSON, default=dict)