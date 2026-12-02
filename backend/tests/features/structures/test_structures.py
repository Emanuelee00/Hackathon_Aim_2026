from features import structures
from features.equipe import bilans, impact

ASSO = {
    "email": "contact@asso.fr",
    "password": "un mot de passe",
    "space": "partenaires",
}


def clients(client_as):
    team = client_as("equipe")
    for router in (bilans.router, impact.router):
        team.app.include_router(router)
    return team


def request_access(team, name):
    client = team.__class__(team.app)
    assert (
        client.post("/api/auth/register", json={**ASSO, "name": name}).status_code
        == 202
    )
    request = next(
        r for r in team.get("/api/auth/requests").json() if r["name"] == name
    )
    return client, request


def sign_in(client):
    login = {
        "email": ASSO["email"],
        "password": ASSO["password"],
        "space": "partenaires",
    }
    assert client.post("/api/auth/login", json=login).status_code == 200


def test_the_team_links_an_association_to_its_structure_whatever_its_name(client_as):
    team = clients(client_as)
    asso, request = request_access(team, "Benenova Marseille")
    # The name suggests the structure, but does not decide it.
    assert request["structure"] is None
    approve = f"/api/auth/requests/{request['id']}/approve"
    assert team.post(approve, json={}).status_code == 422
    assert team.post(approve, json={"structure": "inconnue"}).status_code == 422
    assert team.post(approve, json={"structure": "benenova"}).status_code == 200
    sign_in(asso)
    assert asso.get("/api/bilans").json()["mine"] == "benenova"
    assert (
        asso.get("/api/impact").json()["tables"]["benenova"][0]["title"] == "BENENOVA"
    )


def test_a_new_association_gets_a_new_structure_with_the_common_questions(client_as):
    team = clients(client_as)
    asso, request = request_access(team, "Les Ateliers du Panier")
    approved = team.post(
        f"/api/auth/requests/{request['id']}/approve",
        json={"newStructure": "Les Ateliers du Panier"},
    )
    assert approved.status_code == 200
    assert {
        "id": "les-ateliers-du-panier",
        "name": "Les Ateliers du Panier",
    } in team.get("/api/auth/structures").json()
    sign_in(asso)
    seen = asso.get("/api/bilans").json()
    assert seen["mine"] == "les-ateliers-du-panier"
    assert [s["title"] for s in seen["structures"][0]["sections"]] == [
        s["title"] for s in bilans.COMMON
    ]
    [table] = asso.get("/api/impact").json()["tables"]["les-ateliers-du-panier"]
    assert (
        table["title"] == "LES ATELIERS DU PANIER"
        and table["rows"][0]["c0"] == "Votre activité"
    )
    assert (
        asso.put("/api/impact/les-ateliers-du-panier/t1", json=table).status_code == 200
    )
    # The team's file has its sheet too.
    assert "Les Ateliers du Panier" in impact.workbook.read_book(
        team.get("/api/impact/excel").content
    )


def test_a_structure_of_the_same_name_is_not_made_twice(client_as):
    client_as("equipe")
    first = structures.add("Les  Ateliers du Panier")
    assert structures.add("les ateliers du panier") == first
    assert structures.add("Ateliers du Panier")["id"] == "ateliers-du-panier"


def test_older_association_accounts_are_still_found_by_name():
    assert structures.find(None, "Benenova") == "benenova"
    assert structures.find("supprimee", "Les Sistas") == "sista4good"
    assert structures.find(None, "Inconnue") is None
