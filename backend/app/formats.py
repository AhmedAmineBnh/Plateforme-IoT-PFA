"""Lecture d'un message brut (JSON, XML, CSV ou format detecte) vers un dictionnaire."""
import csv
import io
import json
import re

from defusedxml.common import DefusedXmlException
from defusedxml.ElementTree import ParseError, fromstring


class PayloadError(ValueError):
    """Le message ne respecte pas le format du profil."""


def parse_text(text: str | None):
    """XML et CSV ne contiennent que du texte : on retrouve le booleen ou le nombre."""
    text = (text or "").strip()
    if text.lower() in ("true", "false"):
        return text.lower() == "true"
    try:
        return float(text)
    except ValueError:
        return text


def decode_json(raw: bytes) -> dict:
    payload = json.loads(raw)
    if not isinstance(payload, dict):
        raise PayloadError("un objet JSON est attendu")
    return payload


def xml_children(element) -> dict:
    values = {}
    for child in element:
        name = child.tag.rsplit("}", 1)[-1]  # sans l'espace de noms
        if name in values:
            raise PayloadError(f"balise répétée : {name}")
        values[name] = xml_children(child) if len(child) else parse_text(child.text)
    return values


def decode_xml(raw: bytes) -> dict:
    """La balise racine est ignoree : <data><temp>23</temp></data> devient {"temp": 23}."""
    values = xml_children(fromstring(raw, forbid_dtd=True))
    if not values:
        raise PayloadError("aucune balise de mesure")
    return values


def decode_csv(raw: bytes) -> dict:
    """Une ligne d'en-tetes puis une ligne de valeurs, separees par , ou ;"""
    text = raw.decode("utf-8-sig")
    delimiter = ";" if ";" in text.split("\n", 1)[0] else ","
    rows = [row for row in csv.reader(io.StringIO(text), delimiter=delimiter) if any(cell.strip() for cell in row)]
    if len(rows) != 2:
        raise PayloadError("une ligne d'en-têtes et une ligne de valeurs sont attendues")

    headers = [header.strip() for header in rows[0]]
    if not all(headers) or len(set(headers)) != len(headers) or len(headers) != len(rows[1]):
        raise PayloadError("les en-têtes et les valeurs ne correspondent pas")
    cells = rows[1]
    if delimiter == ";":  # export francais : la virgule est decimale
        cells = [cell.replace(",", ".") for cell in cells]
    return dict(zip(headers, map(parse_text, cells)))


STATES = {"on": True, "true": True, "yes": True, "open": True, "off": False, "false": False, "no": False, "closed": False}
PAIR = re.compile(r"\s*([^\s=:&;,]+)\s*[=:]\s*([^\s&;,]+)\s*(?:[&;,\s]|$)")


def normalize(value):
    """Format detecte : "23.4" devient un nombre, "ON" un booleen."""
    if isinstance(value, dict):
        return {key: normalize(item) for key, item in value.items()}
    if isinstance(value, list):
        return [normalize(item) for item in value]
    if isinstance(value, str):
        state = STATES.get(value.strip().lower())
        return parse_text(value) if state is None else state
    return value


def read_pairs(text: str) -> dict:
    """temp=23.4&hum=60, temp:23.4;hum:60... Dictionnaire vide si le texte a une autre forme."""
    values, position = {}, 0
    while position < len(text):
        match = PAIR.match(text, position)
        if match is None:
            return {}
        values[match[1]] = match[2]
        position = match.end()
    return values


def decode_auto(raw: bytes) -> dict:
    """Reconnait JSON, XML, CSV, cle=valeur ou une valeur seule (rangee sous "value")."""
    text = raw.decode("utf-8-sig").strip()
    if not text:
        raise PayloadError("message vide")
    if text.startswith("<"):
        return normalize(decode_xml(raw))
    try:
        payload = json.loads(text)
    except ValueError:
        if text[0] in "{[":
            raise PayloadError("JSON invalide") from None
        payload = read_pairs(text) or (decode_csv(raw) if "\n" in text else text)
    if isinstance(payload, list):
        payload = {str(index): item for index, item in enumerate(payload)}
    return normalize(payload if isinstance(payload, dict) else {"value": payload})


DECODERS = {"json": decode_json, "xml": decode_xml, "csv": decode_csv, "auto": decode_auto}


def decode(raw: bytes, data_format: str) -> dict:
    """Leve PayloadError si le message est illisible."""
    try:
        return DECODERS[data_format](raw)
    except PayloadError:
        raise
    except (ValueError, csv.Error, ParseError, DefusedXmlException, LookupError, RecursionError):
        raise PayloadError(f"{data_format.upper()} invalide") from None
