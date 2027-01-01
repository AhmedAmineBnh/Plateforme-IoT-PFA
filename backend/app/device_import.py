"""Import d'equipements par lot : un CSV avec une colonne nom et une colonne identifiant."""
import csv
import io
from secrets import token_hex

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Device
from app.schemas import DeviceIn, ImportedLine

MAX_BYTES = 1_000_000
MAX_LINES = 1000
NAME_TITLES = {"nom", "name"}
IDENTIFIER_TITLES = {"identifiant", "identifier"}


class ImportFileError(ValueError):
    """Le fichier entier est inutilisable."""


def read_text(raw: bytes) -> str:
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("cp1252", errors="replace")  # CSV enregistre par Excel sous Windows


def find_column(titles: list[str], accepted: set[str]) -> int:
    found = [index for index, title in enumerate(titles) if title.strip().lower() in accepted]
    if len(found) != 1:
        raise ImportFileError("Le fichier doit avoir une colonne nom et une colonne identifiant")
    return found[0]


def read_lines(raw: bytes) -> list[tuple[int, str, str]]:
    """Retourne (numero de ligne, nom, identifiant), sans les lignes vides."""
    if len(raw) > MAX_BYTES:
        raise ImportFileError("Le fichier dépasse 1 Mo")
    text = read_text(raw)
    header = text.split("\n", 1)[0]
    reader = csv.reader(io.StringIO(text, newline=""), delimiter=max(";,\t", key=header.count))
    try:
        titles = next(reader, [])
        name_column = find_column(titles, NAME_TITLES)
        identifier_column = find_column(titles, IDENTIFIER_TITLES)
        lines = []
        for row in reader:
            if not any(cell.strip() for cell in row):
                continue
            cells = [cell.strip() for cell in row] + [""] * len(titles)
            lines.append((reader.line_num, cells[name_column], cells[identifier_column]))
    except csv.Error:
        raise ImportFileError("CSV invalide") from None
    if not lines:
        raise ImportFileError("Le fichier ne contient aucun équipement")
    if len(lines) > MAX_LINES:
        raise ImportFileError(f"Le fichier dépasse {MAX_LINES} équipements")
    return lines


def find_problem(name: str, identifier: str) -> str | None:
    if not name:
        return "Nom manquant"
    if not identifier:
        return "Identifiant manquant"
    try:
        DeviceIn(name=name, identifier=identifier)
    except ValidationError:
        return "Le nom et l'identifiant sont limités à 100 caractères"
    return None


def import_devices(db: Session, profile_id: int, raw: bytes) -> list[ImportedLine]:
    """Cree les equipements nouveaux. Une ligne en erreur ne bloque pas les autres."""
    lines = read_lines(raw)
    known = {
        identifier.lower(): name
        for identifier, name in db.execute(select(Device.identifier, Device.name).where(Device.identifier.is_not(None)))
    }
    results, created = [], []
    for number, name, identifier in lines:
        result = ImportedLine(line=number, name=name, identifier=identifier, status="created")
        problem = find_problem(name, identifier)
        owner = known.get(identifier.lower())
        if problem:
            result.status, result.detail = "error", problem
        elif owner is not None:
            result.status, result.detail = "duplicate", f"Identifiant déjà utilisé par {owner}"
        else:
            device = Device(name=name, identifier=identifier, profile_id=profile_id, token=token_hex(16))
            created.append((result, device))
            known[identifier.lower()] = name
        results.append(result)

    db.add_all(device for _, device in created)
    db.commit()
    for result, device in created:
        result.device_id, result.token = device.id, device.token
    return results
