from dataclasses import dataclass

from fastapi import Depends, Header, HTTPException, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.security import COOKIE_NAME, lire_jeton
from app.models import Faculte, Role, Utilisateur


async def utilisateur_courant(request: Request, db: AsyncSession = Depends(get_db)) -> Utilisateur:
    token = request.cookies.get(COOKIE_NAME)
    uid = lire_jeton(token) if token else None
    user = await db.get(Utilisateur, uid) if uid else None
    if not user or not user.actif:
        raise HTTPException(401, "Session expirée. Reconnectez-vous.")
    return user


@dataclass
class Scope:
    """Périmètre de travail : un admin ou un délégué ne voit que sa faculté.

    Le super admin choisit la faculté qu'il administre avec l'en-tête X-Faculte.
    """

    user: Utilisateur
    faculte_id: int

    @property
    def delegue(self) -> bool:
        return self.user.role == Role.delegue


async def scope(
    user: Utilisateur = Depends(utilisateur_courant),
    x_faculte: int | None = Header(None),
    faculte: int | None = Query(None, description="Comme X-Faculte, pour les liens directs (aperçu de fichier)"),
    db: AsyncSession = Depends(get_db),
) -> Scope:
    if user.role == Role.superadmin:
        x_faculte = x_faculte or faculte
        if x_faculte is None or not await db.get(Faculte, x_faculte):
            raise HTTPException(400, "Choisissez d'abord une faculté.")
        return Scope(user, x_faculte)
    if user.faculte_id is None:
        raise HTTPException(403, "Compte sans faculté.")
    return Scope(user, user.faculte_id)


async def scope_admin(s: Scope = Depends(scope)) -> Scope:
    if s.delegue:
        raise HTTPException(403, "Réservé aux administrateurs.")
    return s


async def superadmin(user: Utilisateur = Depends(utilisateur_courant)) -> Utilisateur:
    if user.role != Role.superadmin:
        raise HTTPException(403, "Réservé au super administrateur.")
    return user
