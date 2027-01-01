import pytest


@pytest.fixture
def profile_id(admin_client):
    return admin_client.post("/profiles", json={"name": "Sonde"}).json()["id"]


def send(client, profile_id, content):
    return client.post(f"/devices/import?profile_id={profile_id}", content=content)


def test_importing_the_same_file_twice_creates_no_duplicate(admin_client, profile_id):
    content = "nom;identifiant\nSonde serre;SN-001\nSonde cave;SN-002\n"
    first = send(admin_client, profile_id, content).json()
    assert (first["created"], first["duplicates"], first["errors"]) == (2, 0, 0)
    devices = admin_client.get("/devices").json()
    assert [(d["name"], d["identifier"], d["profile_id"]) for d in devices] == [
        ("Sonde serre", "SN-001", profile_id), ("Sonde cave", "SN-002", profile_id),
    ]
    assert [line["token"] for line in first["lines"]] == [d["token"] for d in devices]

    second = send(admin_client, profile_id, content).json()
    assert (second["created"], second["duplicates"], second["errors"]) == (0, 2, 0)
    assert second["lines"][0]["detail"] == "Identifiant déjà utilisé par Sonde serre"
    assert admin_client.get("/devices").json() == devices


def test_each_line_has_its_own_result(admin_client, profile_id):
    content = f"Identifiant,Nom\nAA:BB,Un\n\naa:bb,Deux\n,Trois\nC4,\nC5,{'x' * 101}\nC6,Six\n"
    result = send(admin_client, profile_id, content).json()
    assert [(line["line"], line["status"]) for line in result["lines"]] == [
        (2, "created"), (4, "duplicate"), (5, "error"), (6, "error"), (7, "error"), (8, "created"),
    ]
    assert (result["created"], result["duplicates"], result["errors"]) == (2, 1, 3)
    assert len(admin_client.get("/devices").json()) == 2


@pytest.mark.parametrize("raw", ["nom;identifiant\nÉtuve;1".encode("cp1252"), "nom\tidentifiant\nÉtuve\t1".encode("utf-8-sig")])
def test_excel_files_are_read(admin_client, profile_id, raw):
    assert send(admin_client, profile_id, raw).json()["lines"][0]["name"] == "Étuve"


@pytest.mark.parametrize("content", ["", "nom\nSonde", "nom;identifiant\n", "nom;nom;identifiant\na;b;c"])
def test_unusable_file_is_refused(admin_client, profile_id, content):
    assert send(admin_client, profile_id, content).status_code == 422


def test_file_size_is_limited(admin_client, profile_id):
    lines = "".join(f"Sonde {i};{i}\n" for i in range(1001))
    assert send(admin_client, profile_id, "nom;identifiant\n" + lines).status_code == 422
    assert send(admin_client, profile_id, "x" * 1_000_001).status_code == 422
    assert admin_client.get("/devices").json() == []


def test_import_needs_an_admin_and_a_profile(client, admin_client, profile_id, sign_in):
    content = "nom;identifiant\nSonde;1"
    assert send(client, profile_id, content).status_code == 401
    assert client.post(
        f"/devices/import?profile_id={profile_id}", content=content, headers=sign_in("user"),
    ).status_code == 403
    assert send(admin_client, 999, content).status_code == 404


def test_identifier_is_unique_and_survives_an_old_client(admin_client, profile_id):
    body = {"name": "Sonde", "profile_id": profile_id}
    first = admin_client.post("/devices", json={**body, "identifier": " SN-1 "}).json()
    assert first["identifier"] == "SN-1"
    assert admin_client.post("/devices", json={**body, "identifier": "sn-1"}).status_code == 409
    other = admin_client.post("/devices", json={**body, "identifier": " "}).json()
    assert other["identifier"] is None
    assert admin_client.put(f"/devices/{other['id']}", json={**body, "identifier": "SN-1"}).status_code == 409

    url = f"/devices/{first['id']}"
    assert admin_client.put(url, json=body).json()["identifier"] == "SN-1"
    assert admin_client.put(url, json={**body, "identifier": "SN-1"}).status_code == 200
    assert admin_client.put(url, json={**body, "identifier": None}).json()["identifier"] is None
