import re
import unicodedata


def normalize(text: str | None) -> str:
    """Minuscules, sans accents, espaces simples : sert à l'index de recherche."""
    if not text:
        return ""
    decomposed = unicodedata.normalize("NFKD", text)
    without_accents = "".join(c for c in decomposed if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", without_accents.lower()).strip()


ANNEE_RE = re.compile(r"^(\d{4})-(\d{4})$")


def annee_valide(annee: str) -> bool:
    m = ANNEE_RE.match(annee or "")
    return bool(m) and int(m.group(2)) == int(m.group(1)) + 1
