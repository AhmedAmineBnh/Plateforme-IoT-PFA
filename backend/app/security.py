import os
from datetime import datetime, timedelta, timezone
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt.exceptions import InvalidTokenError
from pwdlib import PasswordHash
from pwdlib.exceptions import UnknownHashError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User


JWT_ALGORITHM = "HS256"
JWT_ISSUER = "plateforme-iot"
JWT_AUDIENCE = "plateforme-iot-api"
ACCESS_TOKEN_TTL = timedelta(minutes=30)
USER_ROLES = ("admin", "user")

password_hash = PasswordHash.recommended()
DUMMY_PASSWORD_HASH = password_hash.hash("unknown account")
bearer_scheme = HTTPBearer(auto_error=False)


def verify_password(password: str, hashed_password: str) -> bool:
    try:
        return password_hash.verify(password, hashed_password)
    except (UnknownHashError, ValueError):
        return False


def get_jwt_secret() -> str:
    secret = os.getenv("JWT_SECRET", "").strip()
    if len(secret.encode("utf-8")) < 32:
        raise HTTPException(503, "Authentification non configurée")
    return secret


def unauthorized(detail: str = "Authentification requise") -> HTTPException:
    return HTTPException(401, detail, headers={"WWW-Authenticate": "Bearer"})


def create_access_token(user: User, secret: str) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {
            "sub": str(user.id),
            "role": user.role,
            "iss": JWT_ISSUER,
            "aud": JWT_AUDIENCE,
            "iat": now,
            "exp": now + ACCESS_TOKEN_TTL,
        },
        secret,
        algorithm=JWT_ALGORITHM,
    )


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    if credentials is None:
        raise unauthorized()

    try:
        claims = jwt.decode(
            credentials.credentials,
            get_jwt_secret(),
            algorithms=[JWT_ALGORITHM],
            audience=JWT_AUDIENCE,
            issuer=JWT_ISSUER,
            options={"require": ["sub", "role", "iss", "aud", "iat", "exp"]},
        )
        user_id = int(claims["sub"])
    except (InvalidTokenError, ValueError):
        raise unauthorized() from None

    if claims["role"] not in USER_ROLES or not 0 < user_id < 2**63:
        raise unauthorized()

    # Read the current role so a downgrade applies even to an unexpired token.
    user = db.get(User, user_id)
    if user is None or user.role not in USER_ROLES:
        raise unauthorized()
    return user


def require_admin(user: Annotated[User, Depends(get_current_user)]) -> None:
    if user.role != "admin":
        raise HTTPException(403, "Accès réservé aux administrateurs")
