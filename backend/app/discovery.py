"""Topics MQTT recus sans equipement associe : l'admin peut les ajouter en un clic."""
from collections import OrderedDict
from datetime import datetime, timezone
from threading import Lock

MAX_TOPICS = 30
PREVIEW_BYTES = 2000

_lock = Lock()  # ecrit par le thread MQTT, lu par les requetes HTTP
_topics: OrderedDict[str, tuple[bytes, datetime]] = OrderedDict()


def remember(topic: str, raw: bytes) -> None:
    with _lock:
        _topics[topic] = (raw[:PREVIEW_BYTES], datetime.now(timezone.utc))
        _topics.move_to_end(topic)
        while len(_topics) > MAX_TOPICS:
            _topics.popitem(last=False)


def recent() -> list[tuple[str, bytes, datetime]]:
    """Du plus recent au plus ancien."""
    with _lock:
        return [(topic, raw, seen) for topic, (raw, seen) in reversed(_topics.items())]


def clear() -> None:
    with _lock:
        _topics.clear()
