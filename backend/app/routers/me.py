from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Page, User, Widget, page_users
from app.routers.pages import PageId
from app.schemas import PageDetail, PageSummary
from app.security import get_current_user


router = APIRouter(prefix="/me", tags=["espace utilisateur"])


def my_pages(user: User):
    """L'admin consulte toutes les pages ; l'utilisateur seulement celles qui lui sont attribuées."""
    if user.role == "admin":
        return select(Page)
    return select(Page).join(page_users, page_users.c.page_id == Page.id).where(page_users.c.user_id == user.id)


@router.get("/pages", response_model=list[PageSummary])
def list_my_pages(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(my_pages(user).order_by(Page.id)).all()


@router.get("/pages/{page_id}", response_model=PageDetail)
def read_my_page(page_id: PageId, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    page = db.scalar(my_pages(user).where(Page.id == page_id))
    # 404 aussi pour la page d'un autre : on ne révèle pas qu'elle existe.
    if page is None:
        raise HTTPException(404, "Page introuvable.")
    widgets = db.scalars(select(Widget).where(Widget.page_id == page.id).order_by(Widget.id)).all()
    return PageDetail(id=page.id, title=page.title, widgets=widgets)