"""Stockage des fichiers (disque local, volume Docker).

Les photos sont converties en un seul PDF : un sujet photographié en plusieurs pages
devient un document unique, plus léger et lisible partout.
"""

import hashlib
import io
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps
from pypdf import PdfReader
from sqlalchemy import exists, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import Annonce, Corrige, Epreuve, Fichier, Publicite

PDF, JPEG, PNG, WEBP = "application/pdf", "image/jpeg", "image/png", "image/webp"


def _sniff(head: bytes) -> str | None:
    if head.startswith(b"%PDF"):
        return PDF
    if head.startswith(b"\xff\xd8\xff"):
        return JPEG
    if head.startswith(b"\x89PNG"):
        return PNG
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return WEBP
    return None


def _images_vers_pdf(contenus: list[bytes]) -> bytes:
    pages = []
    for data in contenus:
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
        img.thumbnail((2000, 2000))
        pages.append(img)
    out = io.BytesIO()
    pages[0].save(out, format="PDF", save_all=True, append_images=pages[1:], resolution=150, quality=80)
    return out.getvalue()


def _nb_pages(data: bytes) -> int | None:
    try:
        return len(PdfReader(io.BytesIO(data)).pages)
    except Exception:
        return None


async def enregistrer(db: AsyncSession, fichiers: list[UploadFile]) -> Fichier:
    if not fichiers:
        raise HTTPException(422, "Ajoutez au moins un fichier.")
    max_file, total, contenus = settings.max_file_mb * 1024 * 1024, 0, []
    for f in fichiers:
        data = await f.read()
        if len(data) > max_file:
            raise HTTPException(413, f"« {f.filename} » dépasse {settings.max_file_mb} Mo.")
        total += len(data)
        mime = _sniff(data[:16])
        if mime is None:
            raise HTTPException(415, f"« {f.filename} » : seuls les PDF et les photos (JPG, PNG, WEBP) sont acceptés.")
        contenus.append((f.filename or "document", mime, data))
    if total > settings.max_total_mb * 1024 * 1024:
        raise HTTPException(413, f"L'ensemble dépasse {settings.max_total_mb} Mo.")

    mimes = {m for _, m, _ in contenus}
    if mimes == {PDF}:
        if len(contenus) > 1:
            raise HTTPException(422, "Envoyez un seul PDF par document.")
        nom, _, data = contenus[0]
    elif PDF in mimes:
        raise HTTPException(422, "Ne mélangez pas un PDF et des photos : envoyez l'un ou l'autre.")
    else:
        try:
            data = _images_vers_pdf([d for _, _, d in contenus])
        except Exception as exc:
            raise HTTPException(422, "Une des photos est illisible.") from exc
        nom = Path(contenus[0][0]).stem + ".pdf"

    fid = uuid.uuid4()
    cle = f"{fid.hex[:2]}/{fid.hex}.pdf"
    chemin = Path(settings.upload_dir) / cle
    chemin.parent.mkdir(parents=True, exist_ok=True)
    chemin.write_bytes(data)

    fichier = Fichier(
        id=fid,
        cle=cle,
        nom_original=nom[:255],
        mime=PDF,
        taille=len(data),
        sha256=hashlib.sha256(data).hexdigest(),
        pages=_nb_pages(data),
    )
    db.add(fichier)
    await db.flush()
    return fichier


def chemin(fichier: Fichier) -> Path:
    return Path(settings.upload_dir) / fichier.cle


async def supprimer_si_orphelin(db: AsyncSession, fichier_id) -> Path | None:
    """Supprime la ligne d'un fichier qu'aucun contenu n'utilise plus (avant le commit).

    Renvoie son chemin sur le disque, à effacer avec `effacer` une fois le commit réussi."""
    await db.flush()
    utilise = await db.scalar(
        select(
            or_(
                exists().where(Epreuve.fichier_id == fichier_id),
                exists().where(Corrige.fichier_id == fichier_id),
                exists().where(Annonce.image_id == fichier_id),
                exists().where(Publicite.flyer_id == fichier_id),
            )
        )
    )
    f = await db.get(Fichier, fichier_id)
    if utilise or not f:
        return None
    p = chemin(f)
    await db.delete(f)
    await db.flush()
    return p


def effacer(chemins: list[Path | None]) -> None:
    for p in chemins:
        if p:
            p.unlink(missing_ok=True)


async def enregistrer_image(
    db: AsyncSession, f: UploadFile, max_mb: int = 5, taille_max: tuple[int, int] = (1200, 1500)
) -> Fichier:
    """Image d'annonce ou flyer de publicité : ré-encodée en JPEG (métadonnées retirées), redimensionnée."""
    data = await f.read()
    if len(data) > max_mb * 1024 * 1024:
        raise HTTPException(413, f"L'image dépasse {max_mb} Mo.")
    if _sniff(data[:16]) not in (JPEG, PNG, WEBP):
        raise HTTPException(415, "Image attendue : JPG, PNG ou WEBP.")
    try:
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(data)))
        if img.mode in ("RGBA", "LA", "P"):
            fond = Image.new("RGB", img.size, "white")
            img = img.convert("RGBA")
            fond.paste(img, mask=img.split()[-1])
            img = fond
        img = img.convert("RGB")
        img.thumbnail(taille_max)
        out = io.BytesIO()
        img.save(out, format="JPEG", quality=85, optimize=True, progressive=True)
    except Exception as exc:
        raise HTTPException(422, "Image illisible.") from exc
    data = out.getvalue()
    fid = uuid.uuid4()
    cle = f"{fid.hex[:2]}/{fid.hex}.jpg"
    p = Path(settings.upload_dir) / cle
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data)
    fichier = Fichier(
        id=fid,
        cle=cle,
        nom_original=(f.filename or "image")[:255],
        mime=JPEG,
        taille=len(data),
        sha256=hashlib.sha256(data).hexdigest(),
        pages=None,
    )
    db.add(fichier)
    await db.flush()
    return fichier
