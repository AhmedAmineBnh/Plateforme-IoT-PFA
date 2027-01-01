from sqlalchemy import create_engine, text

from app.migrations import add_missing_columns

OLD_DATABASE = [
    "CREATE TABLE device_profiles (id INTEGER PRIMARY KEY, name VARCHAR(100))",
    "CREATE TABLE devices (id INTEGER PRIMARY KEY, name VARCHAR(100), last_seen TIMESTAMP)",
    "INSERT INTO devices VALUES (1, 'Salle 1', '2026-12-01 10:00:00')",
    "CREATE TABLE telemetry (id INTEGER PRIMARY KEY, device_id INTEGER, ts TIMESTAMP)",
    "INSERT INTO telemetry VALUES (1, 1, '2026-12-01 09:59:59')",
    "CREATE TABLE rules (id INTEGER PRIMARY KEY, data_key VARCHAR(100), operator VARCHAR(2), threshold FLOAT)",
    "CREATE TABLE alarms (id INTEGER PRIMARY KEY, rule_id INTEGER, value FLOAT, created_at TIMESTAMP)",
    "INSERT INTO device_profiles VALUES (1, 'ancien')",
    "INSERT INTO rules VALUES (1, 'temperature', '>', 30)",
    "INSERT INTO alarms VALUES (1, 1, 35, '2026-12-01 10:00:00')",
]


def test_old_database_is_completed_without_losing_data():
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        for statement in OLD_DATABASE:
            connection.execute(text(statement))

    add_missing_columns(engine)
    with engine.begin() as connection:
        connection.execute(text("INSERT INTO alarms (id, rule_id, value) VALUES (2, 1, 40)"))
    add_missing_columns(engine)  # ne refait pas la reprise

    with engine.connect() as connection:
        assert connection.execute(text("SELECT name, data_format FROM device_profiles")).one() == ("ancien", "json")
        assert connection.execute(text("SELECT name, topic, latitude FROM devices")).one() == ("Salle 1", None, None)
        assert connection.scalar(text("SELECT expected_interval FROM device_profiles")) == 60
        assert connection.scalar(text("SELECT last_measure_at FROM devices")) == "2026-12-01 10:00:00"
        query = "SELECT data_key, operator, threshold, resolved_at = created_at FROM alarms WHERE id = 1"
        assert connection.execute(text(query)).one() == ("temperature", ">", 30, 1)
        assert connection.scalar(text("SELECT resolved_at FROM alarms WHERE id = 2")) is None
