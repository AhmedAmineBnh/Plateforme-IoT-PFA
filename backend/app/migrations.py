"""Ajoute les colonnes manquantes : create_all ne modifie pas une table existante."""
from sqlalchemy import Engine, inspect, text

# (table, colonne, type SQL, requete de reprise des lignes existantes)
NEW_COLUMNS = [
    ("device_profiles", "data_format", "VARCHAR(10) NOT NULL DEFAULT 'json'", None),
]


def add_missing_columns(engine: Engine) -> None:
    inspector = inspect(engine)
    with engine.begin() as connection:
        for table, column, sql_type, backfill in NEW_COLUMNS:
            if column in {existing["name"] for existing in inspector.get_columns(table)}:
                continue
            connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {sql_type}"))
            if backfill:
                connection.execute(text(backfill))
