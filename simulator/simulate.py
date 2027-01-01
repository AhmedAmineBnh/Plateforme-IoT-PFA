"""Simulateur de capteur et d'actionneur."""
import argparse
import json
import random
import time
import urllib.error
import urllib.request

import paho.mqtt.client as mqtt


# Valeurs plausibles pour chaque modele propose par la plateforme (GET /sensor-models).
MODELS = {
    "dht22": lambda: {
        "temperature": round(random.uniform(18, 32), 1),
        "humidity": round(random.uniform(35, 75), 1),
    },
    "ds18b20": lambda: {"temperature": round(random.uniform(15, 60), 2)},
    "bmp280": lambda: {
        "pressure": round(random.uniform(990, 1030), 1),
        "temperature": round(random.uniform(18, 32), 1),
    },
    "hc-sr04": lambda: {"distance": round(random.uniform(5, 200), 1)},
    "pir": lambda: {"motion": random.random() < 0.3},
    "mq-2": lambda: {"gas": random.randint(200, 1500)},
}
CONTENT_TYPES = {"json": "application/json", "xml": "application/xml", "csv": "text/csv"}


def to_xml(payload: dict) -> str:
    return "".join(
        f"<{key}>{to_xml(value) if isinstance(value, dict) else str(value).lower()}</{key}>"
        for key, value in payload.items()
    )


def to_columns(payload: dict, prefix: str = "") -> dict[str, str]:
    columns = {}
    for key, value in payload.items():
        if isinstance(value, dict):
            columns.update(to_columns(value, f"{prefix}{key}."))
        else:
            columns[prefix + key] = str(value).lower()
    return columns


def encode(payload: dict, data_format: str) -> str:
    if data_format == "json":
        return json.dumps(payload)
    if data_format == "xml":
        return f"<data>{to_xml(payload)}</data>"
    values = to_columns(payload)
    return ",".join(values) + "\n" + ",".join(values.values()) + "\n"


def send_mqtt(args, payload):
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    client.connect(args.host, args.mqtt_port)
    client.loop_start()
    info = client.publish(f"devices/{args.token}/telemetry", payload, qos=1)
    info.wait_for_publish(timeout=5)
    client.disconnect()
    client.loop_stop()


def send_http(args, payload):
    request = urllib.request.Request(
        f"http://{args.host}:{args.http_port}/api/v1/{args.token}/telemetry",
        data=payload.encode(),
        headers={"Content-Type": CONTENT_TYPES[args.format]},
    )
    with urllib.request.urlopen(request, timeout=5):
        pass


def run_actuator(args):
    """Joue un actionneur : applique chaque commande et renvoie son nouvel etat."""

    def on_connect(client, userdata, flags, reason_code, properties):
        client.subscribe(f"devices/{args.token}/commands", qos=1)
        print("Actionneur pret, en attente de commandes (Ctrl+C pour arreter)")

    def on_message(client, userdata, message):
        print(f"Commande recue : {message.payload.decode()}")
        # Les commandes arrivent en JSON ; l'etat repart au format du profil.
        state = encode(json.loads(message.payload), args.format)
        client.publish(f"devices/{args.token}/telemetry", state, qos=1)
        print("Etat renvoye")

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    client.on_connect = on_connect
    client.on_message = on_message
    try:
        client.connect(args.host, args.mqtt_port)
        client.loop_forever()
    except OSError as error:
        raise SystemExit(f"Connexion impossible : {error}")
    except KeyboardInterrupt:
        client.disconnect()


def main():
    parser = argparse.ArgumentParser(description="Simulateur de capteur IoT")
    parser.add_argument("--token", required=True, help="token du device")
    parser.add_argument("--protocol", choices=["mqtt", "http"], default="mqtt")
    parser.add_argument("--model", choices=sorted(MODELS), default="dht22", help="capteur simule")
    parser.add_argument("--format", choices=sorted(CONTENT_TYPES), default="json", help="format du profil")
    parser.add_argument("--count", type=int, default=5, help="nombre de mesures")
    parser.add_argument("--interval", type=float, default=2, help="secondes entre deux mesures")
    parser.add_argument("--host", default="localhost")
    parser.add_argument("--mqtt-port", type=int, default=1883)
    parser.add_argument("--http-port", type=int, default=8000)
    parser.add_argument("--actuator", action="store_true", help="jouer un actionneur (MQTT)")
    args = parser.parse_args()
    if args.actuator:
        return run_actuator(args)
    send = send_mqtt if args.protocol == "mqtt" else send_http

    for number in range(1, args.count + 1):
        payload = encode(MODELS[args.model](), args.format)
        try:
            send(args, payload)
        except urllib.error.HTTPError as error:
            raise SystemExit(f"Refuse par l'API : {error.code} (token ou format invalide ?)")
        except OSError as error:
            raise SystemExit(f"Connexion impossible : {error}")
        print(f"{args.protocol.upper()} {number}/{args.count} envoye : {payload.strip()}")
        if number < args.count:
            time.sleep(args.interval)


if __name__ == "__main__":
    main()