import os
import tempfile

# Base SQLite temporaire : les tests ne touchent pas la base de developpement.
os.environ["DATABASE_URL"] = f"sqlite:///{tempfile.mkdtemp()}/test.db"
os.environ["JWT_SECRET"] = "test-secret-with-at-least-32-bytes"
os.environ.pop("MQTT_HOST", None)

import pytest
from fastapi.testclient import TestClient

from app.database import Base, SessionLocal, engine
from app.main import app
from app.models import User
from app.security import password_hash


TEST_PASSWORD = "mot de passe de test"


@pytest.fixture
def client():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session")
def hashed_test_password():
    return password_hash.hash(TEST_PASSWORD)


@pytest.fixture
def create_user(client, hashed_test_password):
    def create(role):
        email = f"{role}@example.test"
        with SessionLocal() as db:
            db.add(User(email=email, password_hash=hashed_test_password, role=role))
            db.commit()
        return {"email": email, "password": TEST_PASSWORD}

    return create


@pytest.fixture
def sign_in(client, create_user):
    def login(role):
        response = client.post("/auth/login", json=create_user(role))
        assert response.status_code == 200, response.text
        return {"Authorization": f"Bearer {response.json()['access_token']}"}

    return login


@pytest.fixture
def admin_client(sign_in):
    authenticated_client = TestClient(app, headers=sign_in("admin"))
    yield authenticated_client
    authenticated_client.close()
