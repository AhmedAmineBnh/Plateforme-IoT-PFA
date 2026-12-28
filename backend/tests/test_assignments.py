def create_page(client, title="Salon"):
    response = client.post("/pages", json={"title": title, "widgets": []})
    assert response.status_code == 201, response.text
    return response.json()["id"]


def user_id(client):
    return client.get("/users").json()[0]["id"]


def test_assign_and_remove_users(admin_client, create_user):
    create_user("user")
    page_id = create_page(admin_client)
    url = f"/pages/{page_id}/users"
    uid = user_id(admin_client)
    expected = [{"id": uid, "email": "user@example.test"}]

    assert admin_client.get(url).json() == []
    assert admin_client.put(url, json={"user_ids": [uid, uid]}).json() == expected
    assert admin_client.get(url).json() == expected
    assert admin_client.put(url, json={"user_ids": []}).json() == []


def test_assignment_errors(admin_client):
    page_id = create_page(admin_client)
    admin_id = admin_client.get("/auth/me").json()["id"]
    url = f"/pages/{page_id}/users"

    assert admin_client.get("/users").json() == []
    assert admin_client.put(url, json={"user_ids": [999]}).status_code == 422
    assert admin_client.put(url, json={"user_ids": [admin_id]}).status_code == 422
    assert admin_client.put("/pages/999/users", json={"user_ids": []}).status_code == 404


def test_assignment_is_admin_only(client, sign_in):
    headers = sign_in("user")
    assert client.get("/users", headers=headers).status_code == 403
    assert client.put("/pages/1/users", json={"user_ids": []}, headers=headers).status_code == 403
    assert client.get("/users").status_code == 401