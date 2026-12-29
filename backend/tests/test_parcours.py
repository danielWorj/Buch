"""Parcours complet : super admin → faculté → admin → référentiel → épreuves → propositions → annuaire public."""

import io

import pytest
from PIL import Image

pytestmark = pytest.mark.asyncio(loop_scope="session")


def pdf(couleur="white") -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (200, 280), couleur).save(out, format="PDF")
    return out.getvalue()


def jpg() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (300, 400), "gray").save(out, format="JPEG")
    return out.getvalue()


async def login(c, matricule, code):
    r = await c.post("/api/auth/login", json={"matricule": matricule, "code": code})
    assert r.status_code == 200, r.text
    return r.json()


async def test_parcours_complet(make_client):
    root, admin, delegue, autre_admin, visiteur = (make_client() for _ in range(5))

    # --- Super admin : faculté + admin
    await login(root, "ROOT", "SA-TEST-ROOT")
    r = await root.post("/api/superadmin/facultes", json={"nom": "Faculté des sciences", "sigle": "FS"})
    assert r.status_code == 201, r.text
    fac = r.json()["id"]
    r = await root.post(
        "/api/admin/utilisateurs",
        headers={"X-Faculte": str(fac)},
        json={"role": "admin", "nom": "Admin FS", "matricule": "ADM1"},
    )
    assert r.status_code == 201, r.text
    code_admin = r.json()["code"]
    assert code_admin.startswith("FS-")

    # Un admin ne peut pas créer d'admin
    me = await login(admin, "ADM1", code_admin)
    assert me["role"] == "admin" and me["faculte"]["sigle"] == "FS"
    r = await admin.post("/api/admin/utilisateurs", json={"role": "admin", "nom": "Xavier", "matricule": "X1"})
    assert r.status_code == 403

    # --- Référentiel
    dep = (await admin.post("/api/admin/departements", json={"nom": "Informatique"})).json()["id"]
    dep2 = (await admin.post("/api/admin/departements", json={"nom": "Mathématiques"})).json()["id"]
    fil = (await admin.post("/api/admin/filieres", json={"departement_id": dep, "nom": "Génie logiciel"})).json()["id"]
    niv = (await admin.post("/api/admin/niveaux", json={"code": "l2", "ordre": 2})).json()["id"]
    mat = (
        await admin.post(
            "/api/admin/matieres",
            json={
                "filiere_id": fil,
                "niveau_id": niv,
                "code": "inf211",
                "intitule": "Algorithmique et structures de données",
                "semestre": "S3",
            },
        )
    ).json()["id"]
    ens = (
        await admin.post("/api/admin/enseignants", json={"nom": "Dr Nkoulou", "departement_ids": [dep, dep2]})
    ).json()["id"]
    ref = (await admin.get("/api/admin/referentiel")).json()
    assert ref["niveaux"][0]["code"] == "L2"
    assert ref["matieres"][0]["code"] == "INF211"
    assert set(ref["enseignants"][0]["departement_ids"]) == {dep, dep2}

    # --- Dépôt admin : publié directement, avec corrigé officiel
    r = await admin.post(
        "/api/admin/epreuves",
        data={"matiere_id": mat, "annee": "2024-2025", "type": "CC", "enseignant_id": ens},
        files=[
            ("fichiers", ("cc.pdf", pdf(), "application/pdf")),
            ("corrige_officiel", ("corr.pdf", pdf("yellow"), "application/pdf")),
        ],
    )
    assert r.status_code == 201, r.text
    cc = r.json()
    assert cc["statut"] == "publie" and cc["enseignant"]["nom"] == "Dr Nkoulou"

    # Même enseignant par défaut pour la SN de la même année
    r = await admin.get("/api/admin/enseignant-par-defaut", params={"matiere_id": mat, "annee": "2024-2025"})
    assert r.json()["enseignant_id"] == ens
    r = await admin.post(
        "/api/admin/epreuves",
        data={"matiere_id": mat, "annee": "2024-2025", "type": "SN"},
        files=[("fichiers", ("p1.jpg", jpg(), "image/jpeg")), ("fichiers", ("p2.jpg", jpg(), "image/jpeg"))],
    )
    assert r.status_code == 201, r.text
    sn = r.json()
    assert sn["enseignant"]["id"] == ens  # repris du CC
    assert sn["fichier"]["pages"] == 2  # deux photos → un PDF de deux pages

    # --- Annuaire public : liste, recherche approchée, filtres, ETag
    r = await visiteur.get("/api/public/epreuves", params={"faculte_id": fac})
    assert r.json()["total"] == 2
    r = await visiteur.get("/api/public/epreuves", params={"q": "algo"})  # mot partiel
    assert r.json()["total"] == 2
    r = await visiteur.get("/api/public/epreuves", params={"q": "structures donnees"})  # sans accents, plein texte
    assert r.json()["total"] == 2
    r = await visiteur.get("/api/public/epreuves", params={"avec_corrige": True})
    items = r.json()["items"]
    assert [i["type"] for i in items] == ["CC"] and items[0]["corrige"] == "officiel"
    etag = r.headers["etag"]
    r = await visiteur.get("/api/public/epreuves", params={"avec_corrige": True}, headers={"If-None-Match": etag})
    assert r.status_code == 304

    # --- Proposition de corrigé par un étudiant (sans compte)
    r = await visiteur.post(
        "/api/public/propositions/corrige",
        data={"epreuve_id": sn["id"], "nom": "Awa Mballa", "matricule": "bad"},
        files=[("fichiers", ("c.pdf", pdf(), "application/pdf"))],
    )
    assert r.status_code == 422  # matricule invalide
    r = await visiteur.post(
        "/api/public/propositions/corrige",
        data={"epreuve_id": sn["id"], "nom": "Awa Mballa", "matricule": "22s1034"},
        files=[("fichiers", ("c.pdf", pdf(), "application/pdf"))],
    )
    assert r.status_code == 201, r.text
    detail = (await visiteur.get(f"/api/public/epreuves/{sn['id']}")).json()
    assert detail["corriges"] == []  # pas encore validé

    # --- Délégué de la classe : voit et valide la proposition
    r = await admin.post(
        "/api/admin/utilisateurs",
        json={"role": "delegue", "nom": "Junior", "matricule": "21S4512", "filiere_id": fil, "niveau_id": niv},
    )
    code_delegue = r.json()["code"]
    await login(delegue, "21S4512", code_delegue)
    props = (await delegue.get("/api/admin/propositions")).json()
    assert len(props["corriges"]) == 1 and props["corriges"][0]["contributeur_matricule"] == "22S1034"
    r = await delegue.post(f"/api/admin/propositions/corriges/{props['corriges'][0]['id']}/valider")
    assert r.status_code == 200
    detail = (await visiteur.get(f"/api/public/epreuves/{sn['id']}")).json()  # cache invalidé
    assert len(detail["corriges"]) == 1 and detail["corriges"][0]["contributeur"] == "Awa Mballa"
    assert (await delegue.post("/api/admin/departements", json={"nom": "Physique"})).status_code == 403

    # --- Proposition d'épreuve, refus avec motif
    r = await visiteur.post(
        "/api/public/propositions/epreuve",
        data={
            "matricule": "22S1034",
            "filiere_id": fil,
            "niveau_id": niv,
            "matiere_id": mat,
            "annee": "2023-2024",
            "type": "CC",
            "anonyme": "true",
        },
        files=[("fichiers", ("cc.pdf", pdf("blue"), "application/pdf"))],
    )
    assert r.status_code == 201, r.text
    pid = r.json()["id"]
    r = await admin.post(f"/api/admin/propositions/epreuves/{pid}/refuser", json={"motif": "Illisible"})
    assert r.status_code == 200

    # --- Signalement puis retrait
    r = await visiteur.post("/api/public/signalements", json={"epreuve_id": cc["id"], "motif": "Doublon"})
    assert r.status_code == 201
    sig = (await admin.get("/api/admin/signalements")).json()
    assert len(sig) == 1
    await admin.post(f"/api/admin/signalements/{sig[0]['id']}/retirer")
    assert (await visiteur.get(f"/api/public/epreuves/{cc['id']}")).status_code == 404

    # --- Cloisonnement : un admin d'une autre faculté ne voit rien
    fac2 = (await root.post("/api/superadmin/facultes", json={"nom": "Faculté de droit", "sigle": "FD"})).json()["id"]
    code2 = (
        await root.post(
            "/api/admin/utilisateurs",
            headers={"X-Faculte": str(fac2)},
            json={"role": "admin", "nom": "Admin FD", "matricule": "ADM1"},
        )
    ).json()["code"]
    me2 = await login(autre_admin, "ADM1", code2)  # même matricule, autre faculté, autre code
    assert me2["faculte"]["sigle"] == "FD"
    assert (await autre_admin.get(f"/api/admin/epreuves/{sn['id']}")).status_code == 404
    assert (await autre_admin.get("/api/admin/epreuves")).json()["total"] == 0


async def test_acces_refuse_sans_session(client):
    assert (await client.get("/api/admin/stats")).status_code == 401
    assert (await client.get("/api/superadmin/facultes")).status_code == 401
    r = await client.post("/api/auth/login", json={"matricule": "ROOT", "code": "SA-FAUX-CODE"})
    assert r.status_code == 401
