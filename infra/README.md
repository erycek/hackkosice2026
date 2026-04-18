# RetroScope — Local Dev Infrastructure

Postgres 16 + Redis 7, wired up for the RetroScope backend. Everything here is
for local development only; production topology is not in scope for the
hackathon.

## Prerequisites

- Docker 24+ with Docker Compose v2 (`docker compose`, not the legacy
  `docker-compose` binary).
- Ports **5432** and **6379** free on the host.

## Start / stop

```bash
# from the repo root
docker compose -f infra/docker-compose.yml up -d

# tail logs
docker compose -f infra/docker-compose.yml logs -f

# stop (keeps volumes)
docker compose -f infra/docker-compose.yml down
```

Compose project name is `retroscope`, so containers appear as
`retroscope-postgres` and `retroscope-redis`.

## Connection strings

| Service  | URL                                                        |
|----------|------------------------------------------------------------|
| Postgres | `postgresql://retroscope:retroscope@localhost:5432/retroscope` |
| Redis    | `redis://localhost:6379`                                   |

SSL is **not** required locally. The backend's `.env` should set:

```
DATABASE_URL=postgresql://retroscope:retroscope@localhost:5432/retroscope
REDIS_URL=redis://localhost:6379
```

Quick sanity checks from the host:

```bash
# Postgres
docker exec -it retroscope-postgres psql -U retroscope -d retroscope -c '\dt'

# Redis
docker exec -it retroscope-redis redis-cli ping   # -> PONG
```

## Reset (nuke everything)

```bash
docker compose -f infra/docker-compose.yml down -v
```

The `-v` flag drops the named volumes (`retroscope_pgdata`,
`retroscope_redisdata`), so the next `up -d` starts with a pristine database.

## Migrations

SQL migrations live in `infra/migrations/`. The initial schema is
`0001_init.sql` and matches the data model in `CLAUDE.md` §7.

The **authoritative migration runner lives in `apps/backend`** (Drizzle +
a small runner script). In normal dev flow you apply migrations with:

```bash
pnpm --filter backend db:migrate
```

You can also apply the raw SQL by hand when iterating on the schema:

```bash
docker exec -i retroscope-postgres \
    psql -U retroscope -d retroscope \
  < infra/migrations/0001_init.sql
```

This is useful for a quick rebuild after `down -v` without waiting for the
backend runner to be ready.

## Google OAuth2 client credentials (localhost)

RetroScope uses Google OAuth2 for both surfaces:

- **Web dashboard:** Authorization Code flow with PKCE.
- **IntelliJ plugin:** Device Authorization Grant.

You need a single Google OAuth2 client set up for local dev. One-time setup:

1. Open the [Google Cloud Console](https://console.cloud.google.com/) and
   create (or pick) a project for RetroScope dev.
2. Go to **APIs & Services → OAuth consent screen**, configure it as an
   **External** app in **Testing** mode, and add your Google account as a
   test user. You only need the default (non-sensitive) scopes: `openid`,
   `email`, `profile`.
3. Go to **APIs & Services → Credentials → Create credentials → OAuth client
   ID**. Create **two** clients:

   - **Web application** (for the React SPA):
     - Authorized JavaScript origins:
       - `http://localhost:5173`
     - Authorized redirect URIs:
       - `http://localhost:5173/auth/callback`
   - **TV and Limited Input devices** (for the plugin's device flow).

4. Copy each `client_id` (and the web client's `client_secret`) into the
   backend's `.env`:

   ```
   GOOGLE_OAUTH_CLIENT_ID=...apps.googleusercontent.com          # web client
   GOOGLE_OAUTH_CLIENT_SECRET=...                                # web client secret
   GOOGLE_OAUTH_DEVICE_CLIENT_ID=...apps.googleusercontent.com   # device-flow client
   ```

5. The backend exchanges Google ID tokens server-side and issues its own
   signed session JWTs (`JWT_SECRET` in `.env`). The clients never see the
   Google client secret.

> Real credentials never land in the repo. `.env.example` is the only
> committed file; every developer fills in their own `.env` locally.

## Troubleshooting

- **Port already in use.** Something else is bound to 5432 or 6379. Either
  stop it or edit `docker-compose.yml` to map different host ports (and
  update `DATABASE_URL` / `REDIS_URL` to match).
- **`password authentication failed`.** You probably have old volume data
  from a different password. `down -v` and start again.
- **Containers restart forever.** `docker compose logs` will almost always
  show the reason; most commonly a corrupted volume after an unclean host
  shutdown — `down -v` fixes it.
