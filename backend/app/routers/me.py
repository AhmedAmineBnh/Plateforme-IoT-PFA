from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Device, DeviceProfile, Page, User, Widget, page_users
from app.routers.pages import PageId
from app.schemas import PageSummary, ViewerPage, ViewerWidget, WidgetSource
from app.security import get_current_user


router = APIRouter(prefix="/me", tags=["espace utilisateur"])


def my_pages(user: User):
    """L'admin consulte toutes les pages ; l'utilisateur seulement celles qui lui sont attribuées."""
    if user.role == "admin":
        return select(Page)
    return select(Page).join(page_users, page_users.c.page_id == Page.id).where(page_users.c.user_id == user.id)


def viewer_widget(widget: Widget, device_name: str | None, mapping: dict | None) -> ViewerWidget:
    result = ViewerWidget.model_validate(widget)
    if device_name is not None:
        rule = (mapping or {}).get(widget.data_key, {})
        result.source = WidgetSource(
            device_name=device_name, unit=rule.get("unit") or "", min=rule.get("min"), max=rule.get("max"),
        )
    return result


@router.get("/pages", response_model=list[PageSummary])
def list_my_pages(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(my_pages(user).order_by(Page.id)).all()


@router.get("/pages/{page_id}", response_model=ViewerPage)
def read_my_page(page_id: PageId, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    page = db.scalar(my_pages(user).where(Page.id == page_id))
    # 404 aussi pour la page d'un autre : on ne révèle pas qu'elle existe.
    if page is None:
        raise HTTPException(404, "Page introuvable.")
    rows = db.execute(
        select(Widget, Device.name, DeviceProfile.mapping)
        .outerjoin(Device, Widget.device_id == Device.id)
        .outerjoin(DeviceProfile, Device.profile_id == DeviceProfile.id)
        .where(Widget.page_id == page.id)
        .order_by(Widget.id)
    )
    return ViewerPage(id=page.id, title=page.title, widgets=[viewer_widget(*row) for row in rows])
