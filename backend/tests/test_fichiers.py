"""Remplacement du document d'une épreuve ou d'un corrigé, suppression d'une épreuve avec ses corrigés."""

import pytest

from tests.test_parcours import jpg, login, pdf

pytestmark = pytest.mark.asyncio(loop_scope="session")


async def test_remplacer_et_supprimer(make_client):
    root, admin, visiteur = make_client(), make_client(), make_client()
    await login(root, "ROOT", "SA-TEST-ROOT")
    fac = (await root.post("/api/superadmin/facultes", json={"nom": "Faculté fichiers", "sigle": "FICH"})).json()["id"]
    code = (
        await root.post(
            "/api/admin/utilisateurs",
            headers={"X-Faculte": str(fac)},
            json={"role": "admin", "nom": "Admin FICH", "matricule": "ADMFICH"},
        )
    ).json()["code"]
    await login(admin, "ADMFICH", code)
    dep = (await admin.post("/api/admin/departements", json={"nom": "Informatique"})).json()["id"]
    fil = (await admin.post("/api/admin/filieres", json={"departement_id": dep, "nom": "TIC"})).json()["id"]
    niv = (await admin.post("/api/admin/niveaux", json={"code": "4"})).json()["id"]
    mat = (
        await admin.post(
            "/api/admin/matieres", json={"filiere_id": fil, "niveau_id": niv, "code": "CLA", "intitule": "Circuits"}
        )
    ).json()["id"]
    r = await admin.post(
        "/api/admin/epreuves",
        data={"matiere_id": mat, "annee": "2021-2022", "type": "CC"},
        files=[("fichiers", ("cc.pdf", pdf(), "application/pdf"))],
    )
    assert r.status_code == 201, r.text
    e = r.json()
    ancien = e["fichier"]["id"]
    r = await admin.post(
        f"/api/admin/epreuves/{e['id']}/corriges",
        data={"officiel": "false"},
        files=[("fichiers", ("c.pdf", pdf(), "application/pdf"))],
    )
    corrige = r.json()

    # Remplacer le sujet par deux photos : nouveau PDF de 2 pages, l'ancien fichier n'est plus servi
    r = await admin.put(
        f"/api/admin/epreuves/{e['id']}/fichier",
        files=[("fichiers", ("p1.jpg", jpg(), "image/jpeg")), ("fichiers", ("p2.jpg", jpg(), "image/jpeg"))],
    )
    assert r.status_code == 200, r.text
    assert r.json()["fichier"]["id"] != ancien and r.json()["fichier"]["pages"] == 2
    assert (await visiteur.get(f"/api/public/fichiers/{ancien}")).status_code == 404
    assert (await visiteur.get(f"/api/public/fichiers/{r.json()['fichier']['id']}")).status_code == 200

    # Remplacer le corrigé
    r = await admin.put(
        f"/api/admin/corriges/{corrige['id']}/fichier", files=[("fichiers", ("c2.pdf", pdf("red"), "application/pdf"))]
    )
    assert r.status_code == 200, r.text
    assert r.json()["fichier"]["id"] != corrige["fichier"]["id"]

    # Un fichier non accepté est refusé, et rien ne change
    r = await admin.put(
        f"/api/admin/epreuves/{e['id']}/fichier", files=[("fichiers", ("x.txt", b"bonjour", "text/plain"))]
    )
    assert r.status_code == 415

    # Supprimer l'épreuve supprime aussi ses corrigés (plus de 409)
    assert (await admin.delete(f"/api/admin/epreuves/{e['id']}")).status_code == 204
    assert (await admin.get(f"/api/admin/epreuves/{e['id']}")).status_code == 404
