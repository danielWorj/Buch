# --- Construction de l'application (React + Vite + service worker)
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# --- Production : Caddy sert les fichiers statiques et relaie /api vers FastAPI (HTTPS automatique)
FROM caddy:2.8-alpine AS prod
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
EXPOSE 80 443
