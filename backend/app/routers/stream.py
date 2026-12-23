import asyncio

from fastapi import APIRouter, WebSocket

from app.realtime import subscribe

router = APIRouter(tags=["temps reel"])


@router.websocket("/ws/telemetry")
async def telemetry_stream(websocket: WebSocket, device_id: int | None = None):
    with subscribe() as queue:
        await websocket.accept()

        async def forward():
            while True:
                message = await queue.get()
                if device_id is None or message["device_id"] == device_id:
                    await websocket.send_json(message)

        sender = asyncio.create_task(forward())
        try:
            while (await websocket.receive())["type"] != "websocket.disconnect":
                pass
        finally:
            sender.cancel()