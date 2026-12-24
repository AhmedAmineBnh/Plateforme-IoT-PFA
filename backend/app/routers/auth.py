from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict, Field, SecretStr, StringConstraints
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.security import (
    DUMMY_PASSWORD_HASH,
    USER_ROLES,
    create_access_token,
    get_current_user,
    get_jwt_secret,
    unauthorized,
    verify_password,
)


class AuthRoute(APIRoute):
    def get_route_handler(self):
        handle = super().get_route_handler()

        async def redact_validation_input(request: Request) -> Response:
            try:
                return await handle(request)
            except RequestValidationError as error:
                issues = [
                    {field: issue[field] for field in ("loc", "msg", "type")}
                    for issue in error.errors()
                ]
                return JSONResponse(status_code=422, content={"detail": issues})

        return redact_validation_input


router = APIRouter(prefix="/auth", tags=["auth"], route_class=AuthRoute)


class LoginRequest(BaseModel):
    email: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
    password: Annotated[SecretStr, Field(min_length=1, max_length=1024)]


class TokenResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"


class CurrentUserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    role: Literal["admin", "user"]


@router.post("/login", response_model=TokenResponse)
def login(
    data: LoginRequest,
    response: Response,
    db: Annotated[Session, Depends(get_db)],
    secret: Annotated[str, Depends(get_jwt_secret)],
) -> TokenResponse:
    user = db.scalar(select(User).where(User.email == data.email))
    stored_hash = user.password_hash if user else DUMMY_PASSWORD_HASH
    password_valid = verify_password(data.password.get_secret_value(), stored_hash)
    if user is None or not password_valid or user.role not in USER_ROLES:
        raise unauthorized("Email ou mot de passe incorrect")

    response.headers["Cache-Control"] = "no-store"
    return TokenResponse(access_token=create_access_token(user, secret))


@router.get("/me", response_model=CurrentUserResponse)
def read_me(user: Annotated[User, Depends(get_current_user)]) -> User:
    return user
