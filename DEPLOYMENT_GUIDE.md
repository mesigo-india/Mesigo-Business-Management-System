# Deployment guide

This is documentation. It was not executed. Do not deploy MESIGO to the production VPS. Do not change Traefik, n8n, ABSON, the firewall, or SSH.

## Future production path

The intended directory on the VPS is `/opt/mesigo-erp`. That directory was not created. Production Postgres must be a pinned 16.x image, never `latest`, on its own volume, not the n8n volume. The application role stays NOSUPERUSER, NOCREATEDB, NOCREATEROLE. The database name must match `^mesigo(_[a-z0-9]+)?$`.

Production requires:

- `NODE_ENV=production`
- `MESIGO_COOKIE_SECURE=true`
- `MESIGO_DATA_KEY` from a fresh `openssl rand -hex 32`, not a value from this repository
- `WEB_ORIGIN` set to the real HTTPS origin
- no dummy seed (the seed throws in production)
- backups of the MESIGO volume only

Cookies must be Secure and SameSite on HTTPS. Registration numbers stay out of git, out of logs, and out of the English profile PDF until a letterhead policy exists.

`deploy/docker-compose.yml` is a local sketch for a dedicated Postgres. It binds `127.0.0.1` only and has no Traefik labels. It was not started. Docker is not the way this machine is running MESIGO today: the API and the web app are host processes against PostgreSQL 16 installed on this development VM.

## What this machine is running

Development only. API `127.0.0.1:4100`. Web `127.0.0.1:5173`. Database `mesigo` on localhost. See `README.md` for the dummy users.

On 11 December 2026 a local `pg_dump` of that dummy database restored into a throwaway database named `mesigo_qa_restore`. The restore counted 1 company, 3 users, and 3 journals. The throwaway database was dropped. That check did not use the production VPS and did not start `deploy/docker-compose.yml`.
