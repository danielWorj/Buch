"""Vitrine : annonces, publicités, réservation par un promoteur, validation, règle d'emplacement."""

import io
from datetime import date, timedelta

import pytest
from PIL import Image

from tests.test_parcours import login

pytestmark = pytest.mark.asyncio(loop_scope="session")


def flyer() -> bytes:
    out = io.BytesIO()
    Image.new("RGBA", (800, 1000), (30, 60, 200, 255)).save(out, format="PNG")
    return out.getvalue()


def periode(debut=1, fin=20):
    return (date.today() + timedelta(days=debut)).isoformat(), (date.today() + timedelta(days=fin)).isoformat()


def reservation(facultes, cote="gauche", rang=1, **extra):
    du, au = periode()
    data = {
        "titre": "Prépa concours",
        "souscription": "true",
        "lien": "https://exemple.org/inscription",
        "contact_whatsapp": "true",
        "promoteur_nom": "Institut Prépa",
        "promoteur_whatsapp": "693 23 99 20",
        "facultes": [str(f) for f in facultes],
        "cote": cote,
        "rang": str(rang),
        "du": du,
        "au": au,
    } | extra
    return {"data": data, "files": {"flyer": ("flyer.png", flyer(), "image/png")}}


async def test_vitrine(make_client):
    root, admin, visiteur = make_client(), make_client(), make_client()
    await login(root, "ROOT", "SA-TEST-ROOT")
    f1 = (await root.post("/api/superadmin/facultes", json={"nom": "Faculté de droit", "sigle": "VITA"})).json()["id"]
    f2 = (await root.post("/api/superadmin/facultes", json={"nom": "Faculté de lettres", "sigle": "VITB"})).json()["id"]
    r = await root.post(
        "/api/admin/utilisateurs",
        headers={"X-Faculte": str(f1)},
        json={"role": "admin", "nom": "Admin FD", "matricule": "ADFD"},
    )
    await login(admin, "ADFD", r.json()["code"])

    # --- Réservation par un promoteur (sans compte), deux facultés
    r = await visiteur.post("/api/public/pubs/reservations", **reservation([f1, f2]))
    assert r.status_code == 201, r.text
    resa = r.json()["id"]

    # Objectif obligatoire, lien obligatoire pour la souscription
    r = await visiteur.post(
        "/api/public/pubs/reservations", **reservation([f1], souscription="false", contact_whatsapp="false")
    )
    assert r.status_code == 422
    r = await visiteur.post("/api/public/pubs/reservations", **reservation([f1], lien=""))
    assert r.status_code == 422

    # Non publiée : absente de la vitrine
    v = (await visiteur.get(f"/api/public/vitrine?faculte_id={f1}")).json()
    assert v["gauche"] == []

    # L'admin de FD la voit mais ne peut pas la valider (elle cible aussi FL)
    liste = (await admin.get("/api/admin/vitrine/pubs?statut=en_attente")).json()
    assert [p["id"] for p in liste] == [resa] and liste[0]["modifiable"] is False
    assert (await admin.post(f"/api/admin/vitrine/pubs/{resa}/valider")).status_code == 403

    # Le super admin valide : publiée dans les deux facultés, numéro normalisé pour WhatsApp
    r = await root.post(f"/api/admin/vitrine/pubs/{resa}/valider")
    assert r.status_code == 200, r.text
    assert r.json()["promoteur_whatsapp"] == "237693239920"
    for f in (f1, f2):
        v = (await visiteur.get(f"/api/public/vitrine?faculte_id={f}")).json()
        assert v["gauche"] == []  # commence demain

    # --- Règle d'emplacement : même rang, même période, même faculté → indisponible
    dispo = (
        await visiteur.get(f"/api/public/pubs/disponibilites?facultes={f1}&du={periode()[0]}&au={periode()[1]}")
    ).json()
    assert dispo["gauche"][0]["libre"] is False and dispo["gauche"][1]["libre"] is True and dispo["gratuit"] is True
    r = await visiteur.post("/api/public/pubs/reservations", **reservation([f1]))
    assert r.status_code == 409
    assert (await visiteur.post("/api/public/pubs/reservations", **reservation([f1], rang=2))).status_code == 201

    # --- L'admin publie une pub dans sa faculté (publiée directement, en cours aujourd'hui)
    du, au = date.today().isoformat(), periode(0, 10)[1]
    r = await admin.post("/api/admin/vitrine/pubs", **reservation([], cote="droite", rang=1, du=du, au=au))
    assert r.status_code == 201, r.text
    v = (await visiteur.get(f"/api/public/vitrine?faculte_id={f1}")).json()
    assert len(v["droite"]) == 1 and v["droite"][0]["whatsapp"] == "237693239920"
    assert (await visiteur.get(f"/api/public/vitrine?faculte_id={f2}")).json()["droite"] == []
    flyer_id = v["droite"][0]["flyer"]
    r = await visiteur.get(f"/api/public/medias/{flyer_id}")
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"

    # Statistiques
    pid = v["droite"][0]["id"]
    assert (await visiteur.post("/api/public/pubs/vues", json={"ids": [pid]})).status_code == 204
    assert (await visiteur.post(f"/api/public/pubs/{pid}/clic")).status_code == 204
    p = next(x for x in (await admin.get("/api/admin/vitrine/pubs")).json() if x["id"] == pid)
    assert p["vues"] == 1 and p["clics"] == 1

    # Suspendre retire la pub de la vitrine
    await admin.post(f"/api/admin/vitrine/pubs/{pid}/suspendre")
    assert (await visiteur.get(f"/api/public/vitrine?faculte_id={f1}")).json()["droite"] == []
    assert (await visiteur.get(f"/api/public/medias/{flyer_id}")).status_code == 404

    # --- Annonces : l'admin cible sa faculté, le super admin choisit
    files = {"image": ("a.png", flyer(), "image/png")}
    r = await admin.post(
        "/api/admin/vitrine/annonces", data={"texte": "Sujets SN en ligne", "du": du, "au": au}, files=files
    )
    assert r.status_code == 201, r.text
    r = await root.post(
        "/api/admin/vitrine/annonces",
        data={"texte": "Maintenance dimanche", "du": du, "au": au, "facultes": [str(f1), str(f2)]},
        files=files,
    )
    assert r.status_code == 201, r.text
    sa_annonce = r.json()["id"]
    textes = [a["texte"] for a in (await visiteur.get(f"/api/public/vitrine?faculte_id={f2}")).json()["annonces"]]
    assert textes == ["Maintenance dimanche"]
    # L'admin ne modifie pas l'annonce du super admin
    assert (await admin.delete(f"/api/admin/vitrine/annonces/{sa_annonce}")).status_code == 403

    # Refus d'une réservation
    resa2 = next(p["id"] for p in (await root.get("/api/admin/vitrine/pubs?statut=en_attente")).json())
    r = await admin.post(f"/api/admin/vitrine/pubs/{resa2}/refuser", json={"motif": "Visuel illisible"})
    assert r.status_code == 200 and r.json()["statut"] == "refuse"
    assert (await admin.post(f"/api/admin/vitrine/pubs/{resa2}/notifie")).json()["notifie_le"]

    # Tarifs : réservés au super admin
    assert (await admin.put("/api/admin/vitrine/tarifs", json=[])).status_code == 403
    t = (await root.put("/api/admin/vitrine/tarifs", json=[{"cote": "gauche", "rang": 1, "prix_jour": 500}])).json()
    assert t["gauche"]["1"] == 500
    await root.put("/api/admin/vitrine/tarifs", json=[{"cote": "gauche", "rang": 1, "prix_jour": 0}])
