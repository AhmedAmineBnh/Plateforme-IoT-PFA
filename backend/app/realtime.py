"""Diffusion en temps reel : chaque client WebSocket a sa file d'attente."""
import asyncio
from contextlib import contextmanager

clients: set[tuple[asyncio.AbstractEventLoop, asyncio.Queue]] = set()


@contextmanager
def subscribe():
    client = (asyncio.get_running_loop(), asyncio.Queue(maxsize=100))
    clients.add(client)
    try:
        yield client[1]
    finally:
        clients.discard(client)


def _put(queue: asyncio.Queue, message: dict):
    if not queue.full():  # client trop lent : on ignore la mesure
        queue.put_nowait(message)


def publish(message: dict):
    """Peut etre appelee depuis n'importe quel thread (HTTP ou MQTT)."""
    for loop, queue in list(clients):
        loop.call_soon_threadsafe(_put, queue, message)