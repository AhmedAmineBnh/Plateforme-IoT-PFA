from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Device, Page, User, Widget
from app.schemas import PageDetail, PageIn, PageSummary
from app.security import get_current_user, require_admin


router = APIRouter(prefix="/pages", tags=["pages"], dependencies=[Depends(require_admin)])
PageId = Annotated[int, Path(gt=0, le=2**31 - 1)]


def save_widgets(db: Session, page_id: int, data: PageIn) -> PageDetail:
    device_ids = {widget.device_id for widget in data.widgets if widget.device_id is not None}
    if device_ids:
        existing_ids = set(db.scalars(select(Device.id).where(Device.id.in_(device_ids))))
        if device_ids - existing_ids:
            raise HTTPException(422, "Un équipement associé est introuvable.")

    db.add_all(Widget(page_id=page_id, **widget.model_dump()) for widget in data.widgets)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(409, "La page ou un équipement associé a changé pendant l’enregistrement.") from error

    return PageDetail(id=page_id, title=data.title, widgets=data.widgets)


@router.get("", response_model=list[PageSummary])
def list_pages(db: Session = Depends(get_db)):
    return db.scalars(select(Page).order_by(Page.id)).all()


@router.post("", response_model=PageDetail, status_code=201)
def create_page(data: PageIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> PageDetail:
    page = Page(title=data.title, created_by=user.id)
    db.add(page)
    db.flush()
    return save_widgets(db, page.id, data)


@router.get("/{page_id}", response_model=PageDetail)
def read_page(page_id: PageId, db: Session = Depends(get_db)) -> PageDetail:
    rows = db.execute(
        select(Page, Widget)
        .outerjoin(Widget, Widget.page_id == Page.id)
        .where(Page.id == page_id)
        .order_by(Widget.id)
    ).all()
    if not rows:
        raise HTTPException(404, "Page introuvable.")

    page = rows[0][0]
    return PageDetail(id=page.id, title=page.title, widgets=[widget for _, widget in rows if widget is not None])


@router.put("/{page_id}", response_model=PageDetail)
def update_page(page_id: PageId, data: PageIn, db: Session = Depends(get_db)) -> PageDetail:
    # Lock the page for the full replacement so concurrent updates cannot mix widgets.
    updated = db.execute(update(Page).where(Page.id == page_id).values(title=data.title))
    if updated.rowcount == 0:
        raise HTTPException(404, "Page introuvable.")

    db.execute(delete(Widget).where(Widget.page_id == page_id))
    return save_widgets(db, page_id, data)
