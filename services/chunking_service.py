"""Découpage du texte en chunks sémantiques avec chevauchement.

Stratégie (cf. cahier des charges) :
- taille cible 500-800 tokens, overlap 50-100 tokens ;
- respect des frontières de paragraphes (puis de phrases en repli) ;
- estimation des tokens via le nombre de caractères (~4 char/token) pour
  éviter une dépendance lourde (tiktoken).
"""
import re

import config


def _est_tokens(text):
    return max(1, len(text) // config.CHARS_PER_TOKEN)


def _split_units(text):
    """Découpe un texte en unités : paragraphes, recoupés en phrases si trop longs."""
    units = []
    for paragraph in re.split(r"\n\s*\n", text):
        paragraph = paragraph.strip()
        if not paragraph:
            continue
        if _est_tokens(paragraph) <= config.CHUNK_SIZE_TOKENS:
            units.append(paragraph)
        else:
            for sentence in re.split(r"(?<=[.!?])\s+", paragraph):
                sentence = sentence.strip()
                if sentence:
                    units.append(sentence)
    return units


def chunk_text(text):
    """Retourne la liste des chunks (str) construits à partir d'un texte."""
    units = _split_units(text)
    chunks = []
    current, current_tokens = [], 0

    for unit in units:
        unit_tokens = _est_tokens(unit)
        if current and current_tokens + unit_tokens > config.CHUNK_SIZE_TOKENS:
            chunks.append(" ".join(current))
            # Construction du chevauchement : on conserve la fin du chunk précédent.
            overlap, ov_tokens = [], 0
            for u in reversed(current):
                ut = _est_tokens(u)
                if ov_tokens + ut > config.CHUNK_OVERLAP_TOKENS:
                    break
                overlap.insert(0, u)
                ov_tokens += ut
            current, current_tokens = overlap, ov_tokens
        current.append(unit)
        current_tokens += unit_tokens

    if current:
        chunks.append(" ".join(current))
    return chunks


def chunk_pages(pages):
    """`pages` = [(numero_page, texte)] -> [(numero_page, chunk)]."""
    result = []
    for page_num, text in pages:
        for chunk in chunk_text(text):
            result.append((page_num, chunk))
    return result
