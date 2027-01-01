"""Lecture d'un message brut (JSON, XML ou CSV) vers un dictionnaire."""
import csv
import io
import json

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
            raise PayloadError(f"balise repetee : {name}")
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
        raise PayloadError("une ligne d'en-tetes et une ligne de valeurs sont attendues")

    headers = [header.strip() for header in rows[0]]
    if not all(headers) or len(set(headers)) != len(headers) or len(headers) != len(rows[1]):
        raise PayloadError("les en-tetes et les valeurs ne correspondent pas")
    cells = rows[1]
    if delimiter == ";":  # export francais : la virgule est decimale
        cells = [cell.replace(",", ".") for cell in cells]
    return dict(zip(headers, map(parse_text, cells)))


DECODERS = {"json": decode_json, "xml": decode_xml, "csv": decode_csv}


def decode(raw: bytes, data_format: str) -> dict:
    """Leve PayloadError si le message est illisible."""
    try:
        return DECODERS[data_format](raw)
    except PayloadError:
        raise
    except (ValueError, csv.Error, ParseError, DefusedXmlException, LookupError, RecursionError):
        raise PayloadError(f"{data_format.upper()} invalide") from None
