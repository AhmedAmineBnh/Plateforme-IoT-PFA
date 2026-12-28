from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, insert, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Page, User, page_users
from app.security import require_admin


router = APIRouter(tags=["attribution des pages"], dependencies=[Depends(require_admin)])

DbId = Annotated[int, Field(gt=0, le=2**31 - 1)]
PageId = Annotated[int, Path(gt=0, le=2**31 - 1)]


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str


class PageUsersIn(BaseModel):
    user_ids: list[DbId]


def get_page_or_404(db: Session, page_id: int) -> Page:
    page = db.get(Page, page_id)
    if page is None:
        raise HTTPException(404, "Page introuvable.")
    return page


def assigned_users(db: Session, page_id: int) -> list[User]:
    query = (
        select(User)
        .join(page_users, page_users.c.user_id == User.id)
        .where(page_users.c.page_id == page_id)
        .order_by(User.id)
    )
    return list(db.scalars(query))


@router.get("/users", response_model=list[UserOut])
def list_users(db: Session = Depends(get_db)):
    return db.scalars(select(User).where(User.role == "user").order_by(User.id)).all()


@router.get("/pages/{page_id}/users", response_model=list[UserOut])
def list_page_users(page_id: PageId, db: Session = Depends(get_db)):
    get_page_or_404(db, page_id)
    return assigned_users(db, page_id)


@router.put("/pages/{page_id}/users", response_model=list[UserOut])
def set_page_users(page_id: PageId, data: PageUsersIn, db: Session = Depends(get_db)):
    get_page_or_404(db, page_id)

    user_ids = set(data.user_ids)
    valid_ids = set(db.scalars(select(User.id).where(User.id.in_(user_ids), User.role == "user")))
    if user_ids - valid_ids:
        raise HTTPException(422, "Un utilisateur est introuvable ou n'a pas le rôle « user ».")

    # La liste envoyée remplace l'ancienne : [] retire tous les accès.
    db.execute(delete(page_users).where(page_users.c.page_id == page_id))
    if user_ids:
        db.execute(insert(page_users), [{"page_id": page_id, "user_id": user_id} for user_id in user_ids])
    db.commit()
    return assigned_users(db, page_id)