# Déploiement sur le VPS (faxia.smallapp.org)

Le VPS héberge aussi smallapp et senici. Les ports 80/443 appartiennent au
conteneur `gestionnaire-nginx` (dépôt gestionnaire-multi), qui termine le HTTPS
avec le certificat Cloudflare `*.smallapp.org`.

```
Cloudflare ─► gestionnaire-nginx :443 ─► 172.18.0.1:8090 ─► annalia-web (Caddy, HTTP)
                                                              ├─ /api ─► annalia-api
                                                              └─ /     ─► frontend compilé
```

## Sur le VPS

- Dossier : `/opt/annalia`, avec :
  - `.env` (secrets, `chmod 600`, jamais dans git) ;
  - `docker-compose.yml` et `docker-compose.vps.yml`, recopiés à chaque déploiement.
- Bloc nginx : [nginx-faxia.conf](nginx-faxia.conf), ajouté à
  `/opt/smallapp/infra/nginx/smallapp.conf`. Une sauvegarde de la version
  d'avant est dans `/root/smallapp.conf.avant-annalia-20261229`.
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
