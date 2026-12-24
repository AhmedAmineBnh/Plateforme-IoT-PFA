import os
from datetime import timedelta

import jwt
import pytest
from sqlalchemy import select

from app import security
from app.database import SessionLocal
from app.models import User


@pytest.mark.parametrize("role", ["admin", "user"])
def test_login_and_read_current_user(client, create_user, role):
    credentials = create_user(role)
    response = client.post("/auth/login", json=credentials)

    assert response.status_code == 200
    assert response.headers["Cache-Control"] == "no-store"
    token = response.json()
    assert set(token) == {"access_token", "token_type"}
    assert token["token_type"] == "bearer"

    current_user = client.get(
        "/auth/me", headers={"Authorization": f"Bearer {token['access_token']}"}
    )
    assert current_user.status_code == 200
    user = current_user.json()
    with SessionLocal() as db:
        user_id = db.scalar(select(User.id).where(User.email == credentials["email"]))
    assert user == {"id": user_id, "email": credentials["email"], "role": role}

    claims = jwt.decode(
        token["access_token"],
        os.environ["JWT_SECRET"],
        algorithms=[security.JWT_ALGORITHM],
        audience=security.JWT_AUDIENCE,
        issuer=security.JWT_ISSUER,
    )
    assert claims["role"] == role


def test_login_rejects_invalid_credentials(client, create_user):
    credentials = create_user("user")
    wrong_password = client.post(
        "/auth/login", json={**credentials, "password": "incorrect"}
    )
    unknown_user = client.post(
        "/auth/login", json={**credentials, "email": "unknown@example.test"}
    )

    assert wrong_password.status_code == unknown_user.status_code == 401
    assert wrong_password.json() == unknown_user.json()


def test_login_validation_does_not_expose_password(client):
    password = "confidentiel-12345"
    response = client.post("/auth/login", json={"password": password})

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "email"]
    assert password not in response.text


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer invalid"}])
def test_current_user_requires_valid_bearer_token(client, headers):
    response = client.get("/auth/me", headers=headers)
    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"


def test_login_requires_a_configured_signing_secret(client, create_user, monkeypatch):
    monkeypatch.delenv("JWT_SECRET")

    assert client.post("/auth/login", json=create_user("user")).status_code == 503
    assert client.get("/health").status_code == 200


def test_expired_token_is_rejected(client, sign_in, monkeypatch):
    monkeypatch.setattr(security, "ACCESS_TOKEN_TTL", timedelta(seconds=-1))

    assert client.get("/auth/me", headers=sign_in("user")).status_code == 401


@pytest.mark.parametrize("path", ["/profiles", "/devices"])
def test_only_admin_can_access_management_routes(client, sign_in, path):
    assert client.get(path).status_code == 401
    assert client.get(path, headers=sign_in("user")).status_code == 403
    assert client.get(path, headers=sign_in("admin")).status_code == 200


def test_demoted_admin_loses_access(client, sign_in):
    headers = sign_in("admin")
    assert client.get("/profiles", headers=headers).status_code == 200

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.role == "admin"))
        user.role = "user"
        db.commit()

    assert client.get("/profiles", headers=headers).status_code == 403


def test_health_remains_public(client):
    assert client.get("/health").status_code == 200
