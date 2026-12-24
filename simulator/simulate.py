"""Simulateur de capteur et d'actionneur."""
import argparse
import json
import random
import time
import urllib.error
import urllib.request

import paho.mqtt.client as mqtt


def measure() -> dict:
    return {
        "temperature": round(random.uniform(18, 32), 1),
        "humidity": round(random.uniform(35, 75), 1),
    }


def send_mqtt(args, payload):
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    client.connect(args.host, args.mqtt_port)
    client.loop_start()
    info = client.publish(f"devices/{args.token}/telemetry", json.dumps(payload), qos=1)
    info.wait_for_publish(timeout=5)
    client.disconnect()
    client.loop_stop()


def send_http(args, payload):
    request = urllib.request.Request(
        f"http://{args.host}:{args.http_port}/api/v1/{args.token}/telemetry",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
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
        client.publish(f"devices/{args.token}/telemetry", message.payload, qos=1)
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
        payload = measure()
        try:
            send(args, payload)
        except urllib.error.HTTPError as error:
            raise SystemExit(f"Refuse par l'API : {error.code} (token invalide ?)")
        except OSError as error:
            raise SystemExit(f"Connexion impossible : {error}")
        print(f"{args.protocol.upper()} {number}/{args.count} envoye : {payload}")
        if number < args.count:
            time.sleep(args.interval)


if __name__ == "__main__":
    main()