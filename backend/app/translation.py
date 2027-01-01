"""Traduction d'un message brut vers le modele unique, selon le mapping du profil."""
import math


def flatten(payload: dict, prefix: str = "") -> dict:
    """{"data": [{"temp_c": 23}]} devient {"data.0.temp_c": 23}."""
    flat = {}
    for key, value in payload.items():
        path = f"{prefix}{key}"
        if isinstance(value, list):
            value = dict(enumerate(value))
        if isinstance(value, dict):
            flat.update(flatten(value, f"{path}."))
        else:
            flat[path] = value
    return flat


def to_number(value) -> float | None:
    if not isinstance(value, (int, float)):
        return None
    try:
        number = float(value)
    except OverflowError:
        return None
    return number if math.isfinite(number) else None


def convert(value, rule: dict) -> float:
    """Convertit une valeur selon sa regle. Leve ValueError si elle est invalide."""
    if rule.get("type", "number") == "boolean":
        if not isinstance(value, bool):
            raise ValueError("booléen attendu")
        return float(value)

    number = None if isinstance(value, bool) else to_number(value)
    if number is None:
        raise ValueError("nombre attendu")
    if rule.get("min") is not None and number < rule["min"]:
        raise ValueError(f"inférieur au minimum {rule['min']:.10g}")
    if rule.get("max") is not None and number > rule["max"]:
        raise ValueError(f"supérieur au maximum {rule['max']:.10g}")
    return number


def sort_measures(payload: dict, mapping: dict) -> tuple[dict[str, float], list[tuple[str, str]]]:
    """Retourne les mesures valides et les rejets : (cle, raison)."""
    flat = flatten(payload)
    measures, errors = {}, []

    if not mapping:  # profil sans mapping : on garde les valeurs numeriques
        for key, value in flat.items():
            number = to_number(value)
            if number is None or len(key) > 100:
                errors.append((key, "nom trop long" if number is not None else "valeur non numérique"))
            else:
                measures[key] = number
        return measures, errors

    used = set()
    for name, rule in mapping.items():
        path = rule["path"]
        if path not in flat:
            continue
        used.add(path)
        try:
            value = flat[path]
            if rule.get("type") == "boolean" and value in (0, 1):  # beaucoup de capteurs envoient 0 ou 1
                value = bool(value)
            measures[name] = convert(value, rule)
        except ValueError as error:
            errors.append((name, str(error)))

    errors.extend((path, "clé inconnue") for path in flat if path not in used)
    return measures, errors


def translate(payload: dict, mapping: dict) -> tuple[dict[str, float], list[str]]:
    """Comme sort_measures, avec des rejets en texte pour le journal."""
    measures, errors = sort_measures(payload, mapping)
    return measures, [f"{key}: {reason}" for key, reason in errors]


def to_downlink(key: str, value: bool | float, mapping: dict) -> dict:
    """Traduit une commande vers le format de l'actionneur (mapping inverse)."""
    if not mapping:
        return {key: value}
    if key not in mapping:
        raise ValueError(f"{key}: clé inconnue")
    rule = mapping[key]
    try:
        convert(value, rule)
    except ValueError as error:
        raise ValueError(f"{key}: {error}") from None

    *parents, last = rule["path"].split(".")
    payload = node = {}
    for part in parents:
        node[part] = {}
        node = node[part]
    node[last] = value
    return payload