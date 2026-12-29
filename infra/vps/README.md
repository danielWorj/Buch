# Déploiement sur le VPS (faxia.smallapp.org)

Le VPS héberge aussi smallapp et senici. Le port 443 appartient au nginx de
smallapp : annalia n'y touche pas et a sa propre entrée, le port 8443.

```
Visiteur ─► Cloudflare ─┬─ smallapp.org, senici… ─► :443  nginx de smallapp
                        └─ faxia.smallapp.org    ─► :8443 annalia-web (Caddy, HTTPS)
                                                           ├─ /api ─► annalia-api
                                                           └─ /    ─► frontend compilé
```

- **Cloudflare** : une Origin Rule (Rules → Overview → Create rule → Origin Rule).
  - Condition : *Hostname* égal à `faxia.smallapp.org`.
  - Action : *Destination Port* réécrit en `8443`.
- **Certificat** : certificat d'origine Cloudflare `*.smallapp.org`, dans `/opt/annalia/certs/origin.pem` et `origin.key`.

## Sur le VPS

- Dossier `/opt/annalia` :
  - `.env` : secrets, en `chmod 600`, jamais dans git ;
  - `certs/` : le certificat d'origine (voir plus haut) ;
  - `docker-compose.yml`, `docker-compose.vps.yml` et `annalia.caddy` : recopiés à chaque déploiement.
- Commandes utiles :
  ```sh
  cd /opt/annalia
  docker compose -f docker-compose.yml -f docker-compose.vps.yml ps
  docker compose -f docker-compose.yml -f docker-compose.vps.yml logs -f api
  ```

## GitHub Actions

Chaque push sur `main` ou `newversion` lance :
1. les tests ;
2. la construction des images sur GHCR ;
3. le déploiement par SSH.

Réglages dans Settings → Secrets and variables → Actions :

| Type | Nom | Valeur |
|---|---|---|
| Secret | `DEPLOY_HOST` | IP du VPS |
| Secret | `DEPLOY_SSH_KEY` | clé privée `annalia-deploy` (sans phrase de passe) |
| Variable | `DEPLOY_ENABLED` | `true` |
| Variable (facultatif) | `DEPLOY_USER` / `DEPLOY_PATH` | `root` / `/opt/annalia` par défaut |

Le VPS lit les images privées de GHCR avec le jeton temporaire du job. Aucun
mot de passe n'est stocké sur le serveur.
