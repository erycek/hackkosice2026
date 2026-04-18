# RetroScope

> Data-driven sprint retrospectives that live where the work happens.
> IntelliJ-native plugin + real-time web dashboard for agile engineering teams.

Hack Košice 2026 — JetBrains Plugin Track.

---

## What it is

RetroScope turns the IDE into a continuous, ambient data collector for
retro-relevant moments, and turns the retrospective itself into a live,
code-linked session on a shared web dashboard. Flags attach to actual code
elements (methods, classes, files) via PSI — not free-form text — and action
items become first-class entities the system tracks across sprints.

Full design: **[CLAUDE.md](CLAUDE.md)**.

## Monorepo layout

```
hackkosice2026/
├── apps/
│   ├── plugin/        # JetBrains IntelliJ plugin (Kotlin + IntelliJ Platform SDK)
│   ├── web/           # Web dashboard (React 18 + Vite + TypeScript + Tailwind)
│   └── backend/       # API server (Node.js + Fastify + WebSocket + Drizzle ORM)
├── packages/
│   ├── protocol/      # Shared WS + REST Zod schemas — source of truth for contracts
│   └── types/         # Shared TypeScript types
├── infra/
│   ├── docker-compose.yml   # Postgres 16 + Redis 7 for local dev
│   └── migrations/          # SQL migrations
├── package.json              # pnpm workspaces root
├── pnpm-workspace.yaml
├── turbo.json                # Turborepo pipeline
├── settings.gradle.kts       # Gradle root (plugin only)
└── tsconfig.base.json        # Shared TS compiler options
```

## Package names

- `@retroscope/web`
- `@retroscope/backend`
- `@retroscope/protocol`
- `@retroscope/types`

---

## Prerequisites

- **Node.js 20+** and **pnpm 9+** (`brew install pnpm` / `npm i -g pnpm`)
- **JDK 17** (for the IntelliJ plugin)
- **Docker** (for Postgres + Redis via docker compose)
- **Gradle CLI** — only for first-time wrapper bootstrap. Any 8.x works.
- **Google OAuth2 client credentials** (client ID + secret). Two clients:
  one "Web application" (for the SPA) and one "TVs and Limited Input devices"
  (for the plugin's device flow). See `infra/README.md`.
- **Anthropic API key** (optional, for AI-generated retro agenda)

---

## Run locally — end to end

Open 4 terminals.

### 1) Install + infra (terminal 1)

```bash
# From repo root
pnpm install

# Start Postgres + Redis
docker compose -f infra/docker-compose.yml up -d

# Wait ~5 seconds for Postgres to be healthy, then run migrations
pnpm --filter @retroscope/backend db:migrate
```

### 2) Backend (terminal 2)

```bash
# First time: copy env + fill in secrets
cp apps/backend/.env.example apps/backend/.env
# Edit apps/backend/.env and set:
#   GOOGLE_OAUTH_CLIENT_ID=<from Google Cloud Console>
#   GOOGLE_OAUTH_CLIENT_SECRET=<from Google Cloud Console>
#   JWT_SECRET=<any 32+ random bytes>
#   ANTHROPIC_API_KEY=<optional, for AI agenda>

pnpm --filter @retroscope/backend dev
```

The backend listens on `http://localhost:3001`. Health probe:
`curl http://localhost:3001/health` → `{"status":"ok"}`.

### 3) Web dashboard (terminal 3)

```bash
# First time: copy env + fill in Google client ID (must match backend)
cp apps/web/.env.example apps/web/.env
# Edit apps/web/.env:
#   VITE_GOOGLE_CLIENT_ID=<same as backend's GOOGLE_OAUTH_CLIENT_ID>

pnpm --filter @retroscope/web dev
```

The web app opens at `http://localhost:5173`. Sign in with Google, land on the
dashboard.

### 4) IntelliJ plugin (terminal 4)

```bash
cd apps/plugin

# ONE-TIME: generate the Gradle wrapper
gradle wrapper --gradle-version 8.10

# Launch a sandboxed IntelliJ IDEA Community with the plugin loaded
./gradlew runIde
```

Inside the sandbox IDE:

1. Open any project (or create one).
2. **Tools → Sign in to RetroScope…** — browser opens, Google login.
3. Copy the user code from the plugin dialog into the web page at
   `http://localhost:5173/device` (already open). Approve.
4. Plugin dialog closes. The right-hand **RetroScope** tool window flips
   to "Signed in as …" and the status line says "Connected".
5. **Settings → Tools → RetroScope** — set your Team ID
   (create a team from the web admin first if you don't have one).

---

## Try the end-to-end flow

1. In the IDE, put the caret inside any function.
2. `Alt+Enter` → **Flag with RetroScope…** → pick **Friction**.
3. Within ~200 ms, the flag shows up on the web dashboard.
4. On the web dashboard, open Retrospective → create an action item linked to
   that flag.
5. Back in the IDE, the tool window shows the action item count update.

Plugin features: see `apps/plugin/README.md`.
Web features: see `apps/web/` (dashboard, admin, retro board).
Backend features: see `apps/backend/README.md` (if present) or `CLAUDE.md` §6.3.

---

## Common scripts

| Command | Runs |
|---|---|
| `pnpm install` | Install workspace deps |
| `pnpm dev` | Backend + web in parallel (Turborepo) |
| `pnpm build` | Build everything (web + backend) |
| `pnpm typecheck` | TS typecheck across all workspaces |
| `pnpm --filter @retroscope/backend db:migrate` | Apply SQL migrations |
| `cd apps/plugin && ./gradlew runIde` | Sandbox IDE with plugin |
| `cd apps/plugin && ./gradlew buildPlugin` | Produces distributable `.zip` |
| `docker compose -f infra/docker-compose.yml down -v` | Nuke local DB & Redis |

## Environment

Each app has its own `.env.example`:

- `apps/backend/.env` — Postgres URL, Redis URL, JWT secret, Google OAuth creds, Anthropic key
- `apps/web/.env` — Backend URL, Google client ID

---

## Troubleshooting

- **`pnpm dev` doesn't start one of the apps** — check the relevant
  `.env` file exists and is filled in.
- **Google OAuth callback fails** — verify the redirect URI matches
  `http://localhost:5173/auth/callback` in both the Google Console and the
  backend `.env`.
- **Plugin can't reach backend** — IntelliJ sandbox uses a different
  user dir; confirm Backend URL in **Settings → Tools → RetroScope**.
- **WebSocket keeps reconnecting** — usually a bad JWT or stopped backend.
  Sign out + sign in again from the IDE.
- **Docker Postgres not healthy** — `docker compose logs postgres`; confirm
  port 5432 isn't already in use.

## STATUS

All three surfaces implemented. Plugin has all 12 features (F1–F12). Web
dashboard includes auth, landing, dashboard, retrospective board, admin
(team / vocabulary / sprints), device approval, settings. Backend covers
REST (auth, teams, sprints, flags, action items, vocabularies), WebSocket
with Redis pub/sub, Google OAuth2 (PKCE + device flow), JWT sessions, Drizzle
over Postgres, and an AI agenda stub ready for the Anthropic call.

Ready to iterate toward demo.

## Done by 

Hayat Tofik
Erik Novysedlák
Martin Novysedlák
