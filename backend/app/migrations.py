"""Ajoute les colonnes manquantes : create_all ne modifie pas une table existante."""
from sqlalchemy import Engine, inspect, text

# (table, colonne, type SQL, requete a lancer apres l'ajout)
NEW_COLUMNS = [
    ("device_profiles", "data_format", "VARCHAR(10) NOT NULL DEFAULT 'json'", None),
    ("devices", "topic", "VARCHAR(200)", "CREATE UNIQUE INDEX uq_devices_topic ON devices (topic)"),
    ("device_profiles", "expected_interval", "INTEGER NOT NULL DEFAULT 60", None),
    ("devices", "identifier", "VARCHAR(100)", "CREATE UNIQUE INDEX uq_devices_identifier ON devices (identifier)"),
    (
        "devices", "last_measure_at", "TIMESTAMP WITH TIME ZONE",
        # Meme date que last_seen : un ecart signalerait a tort un dernier message sans mesure valide.
        "UPDATE devices SET last_measure_at = last_seen"
        " WHERE EXISTS (SELECT 1 FROM telemetry WHERE telemetry.device_id = devices.id)",
    ),
    ("devices", "latitude", "DOUBLE PRECISION", None),
    ("devices", "longitude", "DOUBLE PRECISION", None),
    # L'ancien modele creait une alarme par mesure : elles passent toutes dans l'historique.
    ("alarms", "resolved_at", "TIMESTAMP WITH TIME ZONE", "UPDATE alarms SET resolved_at = created_at"),
    *(
        (
            "alarms", column, sql_type,
            f"UPDATE alarms SET {column} = (SELECT rules.{column} FROM rules WHERE rules.id = alarms.rule_id)",
        )
        for column, sql_type in (
            ("data_key", "VARCHAR(100)"), ("operator", "VARCHAR(2)"), ("threshold", "DOUBLE PRECISION"),
        )
    ),
]


def add_missing_columns(engine: Engine) -> None:
    with engine.begin() as connection:
        inspector = inspect(connection)  # meme connexion : lire les colonnes n'annule pas la reprise en cours
        for table, column, sql_type, backfill in NEW_COLUMNS:
            if column in {existing["name"] for existing in inspector.get_columns(table)}:
                continue
            connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {sql_type}"))
            if backfill:
                connection.execute(text(backfill))
