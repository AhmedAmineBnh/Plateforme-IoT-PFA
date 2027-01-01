"""Modeles de capteurs reels : mapping propose, avec les plages de mesure des fiches techniques."""


def number(path: str, unit: str, minimum: float, maximum: float) -> dict:
    return {"path": path, "type": "number", "unit": unit, "min": minimum, "max": maximum}


SENSOR_MODELS = [
    {
        "id": "dht22",
        "name": "DHT22",
        "description": "Température et humidité de l’air",
        "mapping": {
            "temperature": number("temperature", "°C", -40, 80),
            "humidity": number("humidity", "%", 0, 100),
        },
    },
    {
        "id": "ds18b20",
        "name": "DS18B20",
        "description": "Température, sonde étanche",
        "mapping": {"temperature": number("temperature", "°C", -55, 125)},
    },
    {
        "id": "bmp280",
        "name": "BMP280",
        "description": "Pression atmosphérique et température",
        "mapping": {
            "pressure": number("pressure", "hPa", 300, 1100),
            "temperature": number("temperature", "°C", -40, 85),
        },
    },
    {
        "id": "hc-sr04",
        "name": "HC-SR04",
        "description": "Distance par ultrasons",
        "mapping": {"distance": number("distance", "cm", 2, 400)},
    },
    {
        "id": "pir",
        "name": "PIR",
        "description": "Détection de mouvement",
        "mapping": {"motion": {"path": "motion", "type": "boolean", "unit": "", "min": None, "max": None}},
    },
    {
        "id": "mq-2",
        "name": "MQ-2",
        "description": "Gaz et fumée, valeur convertie en ppm par la carte",
        "mapping": {"gas": number("gas", "ppm", 0, 10000)},
    },
]
