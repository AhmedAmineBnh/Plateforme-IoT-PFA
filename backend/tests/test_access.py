LAYOUT = {size: {"x": 0, "y": 0, "w": 1, "h": 3} for size in ("wide", "medium", "narrow")}
LAYOUT["wide"]["w"] = 6
LAYOUT["medium"]["w"] = 3


def create_page(client, title, widgets=()):
    response = client.post("/pages", json={"title": title, "widgets": list(widgets)})
    assert response.status_code == 201, response.text
    return response.json()["id"]


def assign_to_first_user(client, page_id):
    user_id = client.get("/users").json()[0]["id"]
    assert client.put(f"/pages/{page_id}/users", json={"user_ids": [user_id]}).status_code == 200


def test_user_reads_only_assigned_pages(admin_client, sign_in):
    user = sign_in("user")
    mine = create_page(admin_client, "Salon")
    other = create_page(admin_client, "Usine")
    assign_to_first_user(admin_client, mine)

    assert admin_client.get("/me/pages", headers=user).json() == [{"id": mine, "title": "Salon"}]
    assert admin_client.get(f"/me/pages/{mine}", headers=user).json()["title"] == "Salon"
    assert admin_client.get(f"/me/pages/{other}", headers=user).status_code == 404
    assert admin_client.get("/pages", headers=user).status_code == 403


def test_my_pages_requires_login(client):
    assert client.get("/me/pages").status_code == 401
    assert client.get("/me/pages/1").status_code == 401


def test_user_commands_only_devices_on_own_pages(admin_client, sign_in):
    user = sign_in("user")
    profile = admin_client.post("/profiles", json={"name": "Lampe", "device_type": "actuator"}).json()
    device = admin_client.post("/devices", json={"name": "Lampe salon", "profile_id": profile["id"]}).json()
    url = f"/devices/{device['id']}/commands"

    assert admin_client.get(url, headers=user).status_code == 404
    assert admin_client.post(url, json={"key": "power", "value": True}, headers=user).status_code == 404

    widget = {"type": "switch", "device_id": device["id"], "data_key": "power", "layout": LAYOUT}
    assign_to_first_user(admin_client, create_page(admin_client, "Salon", [widget]))

    assert admin_client.get(url, headers=user).status_code == 200


def test_user_reads_history_only_for_own_widgets(admin_client, sign_in):
    user = sign_in("user")
    profile = admin_client.post("/profiles", json={"name": "Capteur"}).json()
    device = admin_client.post("/devices", json={"name": "Salle 1", "profile_id": profile["id"]}).json()
    url = f"/devices/{device['id']}/telemetry"

    assert admin_client.get(url, params={"key": "temperature"}, headers=user).status_code == 403

    widget = {"type": "value", "device_id": device["id"], "data_key": "temperature", "layout": LAYOUT}
    assign_to_first_user(admin_client, create_page(admin_client, "Salon", [widget]))

    assert admin_client.get(url, params={"key": "temperature"}, headers=user).status_code == 200
    assert admin_client.get(url, params={"key": "humidity"}, headers=user).status_code == 403


def test_admin_reads_every_page_without_assignment(admin_client):
    page_id = create_page(admin_client, "Usine")

    assert admin_client.get("/me/pages").json() == [{"id": page_id, "title": "Usine"}]
    assert admin_client.get(f"/me/pages/{page_id}").json()["title"] == "Usine"
    assert admin_client.get(f"/me/pages/{page_id + 1}").status_code == 404
