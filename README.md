# Annalia — annuaire des épreuves et corrigés

Premier module de la plateforme étudiante : annuaire public des sujets de CC et de SN, avec leurs corrigés, par faculté.
Les étudiants proposent des épreuves sans compte. Les délégués, les administrateurs de faculté et le super admin valident et gèrent les contenus.

## Architecture

```
New version/
├── backend/        FastAPI · SQLAlchemy async · Alembic · PostgreSQL 16 + pgvector · Redis
├── frontend/       React 18 · Vite · MUI (thème inspiré de Sneat) · TanStack Query · PWA (Workbox)
├── maquettes/      maquette HTML de référence
├── .github/        CI/CD (tests, build, images GHCR, déploiement SSH)
├── docker-compose.yml       production : db, redis, api, web (Caddy, HTTPS automatique)
└── docker-compose.dev.yml   développement : API rechargée à chaud + Vite
```

**Recherche rapide**
- Colonne `tsvector` générée en français, avec un index GIN, pour la recherche plein texte.
- Index trigramme (`pg_trgm`) pour la recherche partielle et sans accents (« algo », « inf2 »).
- Index composites sur les filtres.

**Cache**
- Redis met en cache les réponses publiques et les invalide par version à chaque publication.
- ETag et réponse 304 sur `/api/public/*`.
- `Cache-Control` court avec `stale-while-revalidate`.
- Assets Vite immuables.

**Hors ligne**
- Le service worker précharge l'application.
- L'annuaire s'affiche hors ligne grâce au cache des réponses API publiques et au cache des données dans IndexedDB.
- Les PDF déjà ouverts restent consultables.
- Les propositions et signalements faits hors ligne sont envoyés au retour du réseau (Background Sync).
- L'espace d'administration n'est jamais mis en cache.

**Rôles**

| Rôle | Peut faire |
|------|-----------|
| Super admin | Toutes les facultés (sélecteur « Faculté administrée »), création des facultés et de leurs administrateurs |
| Administrateur | Sa faculté : référentiel, délégués, dépôts, validations, signalements |
| Délégué | Sa classe (filière + niveau) : dépôts, validation des propositions, signalements |

Connexion par **matricule + code**. Le code est généré à la création du compte, préfixé par le sigle de la faculté et stocké haché (argon2).

## Développement

```bash
cp .env.example .env          # puis remplacer POSTGRES_PASSWORD, SECRET_KEY, SUPERADMIN_CODE
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

- Annuaire : http://localhost:5173
- API et documentation : http://localhost:8000/api/docs

Avec `SEED_DEMO=true` (activé dans le compose de dev), une faculté de démonstration est créée au premier démarrage :

| Compte | Matricule | Code |
|--------|-----------|------|
| Super admin | valeur de `SUPERADMIN_MATRICULE` | valeur de `SUPERADMIN_CODE` |
| Admin démo | `ADMIN01` | `FS-DEMO-ADMN` |
| Délégué démo (L2 Génie logiciel) | `21S4512` | `FS-DEMO-DLG2` |

### Tests et contrôles

```bash
# Backend (dans le conteneur, base de test annalia_test recréée à chaque session)
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec api pytest -q
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec api ruff check app alembic tests

# Frontend
cd frontend && npm ci && npm run lint && npm run typecheck && npm test && npm run build
```

### Migrations

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec api alembic revision --autogenerate -m "message"
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec api alembic upgrade head
```

Les migrations sont appliquées automatiquement au démarrage de l'API.

## Production

1. Sur le serveur, copiez `docker-compose.yml` et créez un `.env` avec :
   - des secrets forts ;
   - `COOKIE_SECURE=true` ;
   - `DOMAIN=annuaire.exemple.org` ;
   - `IMAGE_PREFIX=ghcr.io/<compte>/<dépôt>`.
2. Lancez `docker compose up -d`. Caddy obtient le certificat HTTPS automatiquement.
3. Connectez-vous avec le super admin, puis changez son code. Créez ensuite les facultés et leurs administrateurs.

Sauvegardes à prévoir : les volumes `pgdata` (base) et `uploads` (fichiers PDF).

## CI/CD (`.github/workflows/ci.yml`)

- **À chaque push et pull request**
  - Backend : ruff et pytest, avec PostgreSQL pgvector et Redis.
  - Frontend : lint, typecheck, tests et build.
- **Sur `main`** : images `api` et `web` poussées sur GHCR, avec les tags `latest` et le SHA du commit.
- **Déploiement SSH**
  - S'active avec la variable de dépôt `DEPLOY_ENABLED=true`.
  - Nécessite les secrets `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY` et `DEPLOY_PATH`.
