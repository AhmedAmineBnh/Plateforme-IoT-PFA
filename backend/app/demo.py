from uuid import uuid4

from sqlalchemy import delete

from app.database import Base, SessionLocal, engine
from app.models import Device, DeviceProfile, Telemetry
from app.telemetry_repository import SqlTelemetryRepository


def main():
    Base.metadata.create_all(engine)
    print("Base utilisee :", engine.dialect.name)

    with SessionLocal() as db:
        profile = DeviceProfile(name=f"demo-{uuid4().hex[:8]}")
        db.add(profile)
        db.commit()
        device = Device(name="capteur demo", token=uuid4().hex, profile_id=profile.id)
        db.add(device)
        db.commit()

        repo = SqlTelemetryRepository(db)
        for value in (21.5, 22.0, 23.4):
            repo.save(device.id, "temperature", value)

        print("Derniere valeur :", repo.latest(device.id, "temperature").value)
        print("Historique      :", [m.value for m in repo.history(device.id, "temperature")])

        db.execute(delete(Telemetry).where(Telemetry.device_id == device.id))
        db.delete(device)
        db.delete(profile)
        db.commit()


if __name__ == "__main__":
    main()