from app.core.security import generer_code, hacher_code, verifier_code
from app.core.text import annee_valide, normalize


def test_normalize_retire_accents_et_casse():
    assert normalize("  Réseaux   Informatiques ÉTÉ ") == "reseaux informatiques ete"


def test_annee_valide():
    assert annee_valide("2024-2025")
    assert not annee_valide("2024-2026")
    assert not annee_valide("2024")


def test_code_connexion():
    code = generer_code("fs")
    assert code.startswith("FS-") and len(code) == 12
    h = hacher_code(code)
    assert verifier_code(h, code.lower())  # insensible à la casse
    assert not verifier_code(h, "FS-AAAA-BBBB")
