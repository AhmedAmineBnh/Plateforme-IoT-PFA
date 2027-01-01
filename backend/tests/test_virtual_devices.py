import pytest
from sqlalchemy import select

from app import virtual_devices
from app.database import SessionLocal
from app.models import Device, DeviceProfile
from app.translation import to_downlink, translate


@pytest.fixture
def db(client):
    with SessionLocal() as session:
        yield session


def test_install_creates_placed_devices_and_a_valid_page(admin_client, create_user, db):
    user = create_user("user")
    virtual_devices.install(db)

    overview = admin_client.get("/overview").json()
    assert len(overview["devices"]) == 4
    assert all(device["position"] for device in overview["devices"])

    page = admin_client.get("/pages").json()[0]
    detail = admin_client.get(f"/pages/{page['id']}").json()
    assert len(detail["widgets"]) == len(virtual_devices.PAGE_WIDGETS)
    # La page doit rester enregistrable depuis l'editeur.
    body = {"title": detail["title"], "widgets": detail["widgets"]}
    assert admin_client.put(f"/pages/{page['id']}", json=body).status_code == 200

    token = admin_client.post("/auth/login", json=user).json()["access_token"]
    pages = admin_client.get("/me/pages", headers={"Authorization": f"Bearer {token}"}).json()
    assert [item["title"] for item in pages] == [virtual_devices.PAGE_TITLE]


def test_install_refuses_to_run_twice(admin_client, db):
    virtual_devices.install(db)
    with pytest.raises(SystemExit):
        virtual_devices.install(db)


def test_install_needs_an_admin(db):
    with pytest.raises(SystemExit):
        virtual_devices.install(db)


def test_values_and_states_match_the_profiles(admin_client, db):
    virtual_devices.install(db)
    for item in virtual_devices.CATALOG:
        device = db.scalar(select(Device).where(Device.name == item["name"]))
        mapping = db.get(DeviceProfile, device.profile_id).mapping
        payload = item.get("state") or virtual_devices.next_values(item["ranges"], {})
        measures, errors = translate(payload, mapping)
        assert errors == [] and measures.keys() == mapping.keys()


def test_actuator_applies_known_keys_only():
    command = to_downlink("speed", 75, virtual_devices.CATALOG[3]["mapping"])
    assert command == {"speed": 75}
    assert virtual_devices.apply_command({"speed": 40}, b'{"speed": 75, "other": 1}') == {"speed": 75}
    for payload in (b"oops", b"[1]"):
        assert virtual_devices.apply_command({"speed": 40}, payload) == {"speed": 40}
