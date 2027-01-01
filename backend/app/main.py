from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import models  # noqa: F401  (enregistre les tables)
from app.database import Base, engine
from app.migrations import add_missing_columns
from app.mqtt_adapter import start_mqtt
from app.routers import (
    assignments, auth, commands, devices, ingest, me, overview, pages, profiles, rules, sensor_models, stream,
    telemetry,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)
    add_missing_columns(engine)
    mqtt_client = start_mqtt()
    yield
    if mqtt_client:
        mqtt_client.disconnect()
        mqtt_client.loop_stop()


app = FastAPI(title="Plateforme IoT API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(profiles.router)
app.include_router(sensor_models.router)
app.include_router(devices.router)
app.include_router(pages.router)
app.include_router(assignments.router)
app.include_router(me.router)
app.include_router(commands.router)
app.include_router(ingest.router)
app.include_router(telemetry.router)
app.include_router(rules.router)
app.include_router(overview.router)
app.include_router(stream.router)


@app.get("/health")
def health():
    return {"status": "ok"}