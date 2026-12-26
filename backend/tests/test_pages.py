from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from sqlalchemy import select

from app.database import SessionLocal
from app.models import Page, User, page_users


def widget(kind="line", row=0, device_id=None, data_key=None):
    return {
        "type": kind,
        "device_id": device_id,
        "data_key": data_key,
        "layout": {
            "wide": {"x": 4, "y": row, "w": 6, "h": 4},
            "medium": {"x": 0, "y": row + 1, "w": 3, "h": 3},
            "narrow": {"x": 0, "y": row + 2, "w": 1, "h": 4},
        },
    }


def create_device(client):
    profile = client.post("/profiles", json={"name": "Demo", "device_type": "actuator"})
    assert profile.status_code == 201
    device = client.post("/devices", json={"name": "Relais", "profile_id": profile.json()["id"]})
    assert device.status_code == 201
    return device.json()["id"]


def test_page_round_trip_and_replace(admin_client, create_user):
    create_user("user")
    device_id = create_device(admin_client)
    widgets = [widget("switch", device_id=device_id, data_key="on"), widget("value", row=5)]
    created = admin_client.post("/pages", json={"title": "  Atelier  ", "widgets": widgets})
    assert created.status_code == 201, created.text
    page_id = created.json()["id"]
    url = f"/pages/{page_id}"
    assert created.json() == {"id": page_id, "title": "Atelier", "widgets": widgets}
    assert admin_client.get("/pages").json() == [{"id": page_id, "title": "Atelier"}]
    assert admin_client.get(url).json() == created.json()

    with SessionLocal() as db:
        creator = db.get(User, db.get(Page, page_id).created_by)
        assert creator.role == "admin"
        user_id = db.scalar(select(User.id).where(User.role == "user"))
        db.execute(page_users.insert().values(page_id=page_id, user_id=user_id))
        db.commit()

    replacement = {"title": "Vue principale", "widgets": [widget("value", row=7)]}
    updated = admin_client.put(url, json=replacement)
    assert updated.status_code == 200, updated.text
    assert updated.json() == {"id": page_id, **replacement}
    assert admin_client.get(url).json() == updated.json()

    with SessionLocal() as db:
        assert db.scalar(select(page_users.c.user_id).where(page_users.c.page_id == page_id)) == user_id

    cleared = admin_client.put(url, json={"title": "Vue vide", "widgets": []})
    assert cleared.status_code == 200
    assert admin_client.get(url).json() == {"id": page_id, "title": "Vue vide", "widgets": []}


def test_page_routes_require_admin(client, sign_in):
    user_headers = sign_in("user")
    payload = {"title": "Vue", "widgets": []}
    for method, url in [("GET", "/pages"), ("POST", "/pages"), ("GET", "/pages/1"), ("PUT", "/pages/1")]:
        assert client.request(method, url, json=payload).status_code == 401
        assert client.request(method, url, json=payload, headers=user_headers).status_code == 403


def test_unknown_page(admin_client):
    assert admin_client.get("/pages/999").status_code == 404
    assert admin_client.put("/pages/999", json={"title": "Vue", "widgets": []}).status_code == 404


def test_unknown_device_preserves_previous_page(admin_client):
    payload = {"title": "Atelier", "widgets": [widget()]}
    created = admin_client.post("/pages", json=payload)
    assert created.status_code == 201
    url = f"/pages/{created.json()['id']}"

    invalid = {"title": "Autre titre", "widgets": [widget("switch", device_id=999)]}
    assert admin_client.post("/pages", json=invalid).status_code == 422
    assert admin_client.put(url, json=invalid).status_code == 422
    assert admin_client.get(url).json() == created.json()
    assert len(admin_client.get("/pages").json()) == 1


def test_deleting_a_device_clears_saved_widget_binding(admin_client):
    device_id = create_device(admin_client)
    profile_id = admin_client.get(f"/devices/{device_id}").json()["profile_id"]
    bound = widget("switch", device_id=device_id, data_key="on")
    created = admin_client.post("/pages", json={"title": "Atelier", "widgets": [bound]})
    assert created.status_code == 201
    page_id = created.json()["id"]
    url = f"/pages/{page_id}"

    assert admin_client.delete(f"/devices/{device_id}").status_code == 204
    replacement = admin_client.post("/devices", json={"name": "Autre relais", "profile_id": profile_id})
    assert replacement.status_code == 201
    payload = {"title": "Atelier", "widgets": [{**bound, "device_id": None}]}
    assert admin_client.get(url).json() == {"id": page_id, **payload}
    assert admin_client.put(url, json=payload).status_code == 200


@pytest.mark.parametrize(
    "size,changes",
    [
        ("wide", {"x": 7}),
        ("medium", {"w": 2}),
        ("narrow", {"x": 1}),
        ("narrow", {"y": 9998}),
        ("narrow", {"h": True}),
    ],
)
def test_invalid_widget_geometry(admin_client, size, changes):
    invalid = widget()
    invalid["layout"][size].update(changes)
    assert admin_client.post("/pages", json={"title": "Vue", "widgets": [invalid]}).status_code == 422


def test_overlapping_widgets_are_rejected(admin_client):
    first = widget()
    second = widget(row=5)
    second["layout"]["narrow"] = first["layout"]["narrow"]
    assert admin_client.post("/pages", json={"title": "Vue", "widgets": [first, second]}).status_code == 422


def test_concurrent_replacements_keep_one_complete_layout(admin_client):
    created = admin_client.post("/pages", json={"title": "Vue", "widgets": []})
    assert created.status_code == 201
    page_id = created.json()["id"]
    url = f"/pages/{page_id}"
    updates = [
        {"title": "A", "widgets": [widget("line")]},
        {"title": "B", "widgets": [widget("switch"), widget("value", row=5)]},
    ]
    start = Barrier(len(updates))

    def replace(payload):
        start.wait(timeout=5)
        return admin_client.put(url, json=payload)

    with ThreadPoolExecutor(max_workers=len(updates)) as pool:
        results = list(pool.map(replace, updates))

    assert [response.status_code for response in results] == [200, 200]
    assert admin_client.get(url).json() in [{"id": page_id, **data} for data in updates]
