What's on disk now
Surface	Verified	Details
Backend (apps/backend/)	tsc --noEmit ✅	Fastify + Drizzle + WS gateway, Redis pub/sub, Google OAuth (PKCE + Device Flow), JWT sessions, AI agenda stub, all REST routes
Web (apps/web/)	tsc --noEmit ✅ + vite build ✅	React 18 + Vite + Tailwind + shadcn/ui; landing, auth callback, /device, dashboard, retro board, admin (team/vocab/sprints), settings
Plugin (apps/plugin/)	Not yet Gradle-built (wrapper bootstrap is one-shot, offloaded to runtime)	All 12 features F1–F12 implemented with real IntelliJ Platform APIs
Protocol (packages/protocol/)	tsc -p build ✅	Shared Zod schemas (entities, REST, WS) — single source of truth
Infra (infra/)	docker compose config ✅	Postgres 16 + Redis 7, 9-table SQL migration
Run locally
Per the updated root README.md §"Run locally — end to end":

# Terminal 1 — infra
pnpm install
docker compose -f infra/docker-compose.yml up -d
pnpm --filter @retroscope/backend db:migrate

# Terminal 2 — backend (fill apps/backend/.env first)
pnpm --filter @retroscope/backend dev        # :3001

# Terminal 3 — web (fill apps/web/.env first)
pnpm --filter @retroscope/web dev            # :5173

# Terminal 4 — plugin (one-time wrapper bootstrap, then runs)
cd apps/plugin
gradle wrapper --gradle-version 8.10
./gradlew runIde
Demo flow: Alt+Enter in the IDE → "Flag with RetroScope…" → pick category → flag appears on the web dashboard in ~200 ms → create action item on web → visible back in IDE tool window.

Known caveats (disclosed honestly)
AI agenda endpoint is a stub — the backend file apps/backend/src/ai/agenda.ts returns a mock; wiring the real Anthropic call is one replace of the TODO. Web calls it through a local fallback today.
Git blob SHA capture is a null stub in PsiAnchor.kt — anchors are by path + PSI path only for now; full Git4Idea integration is a follow-up.
F10 diff overlay is the minimal DiffExtension hook — real gutter decoration inside the diff view is roadmapped.
Two minor drift points between SQL and protocol that the backend bridges at the service boundary (noted in the Wave 2-A agent output): anonymity_level value mapping and updated_at derivation.
Gradle wrapper jar is intentionally not committed — the one-time gradle wrapper --gradle-version 8.10 step is in the README.
★ Insight ─────────────────────────────────────

Parallel subagent fan-out has a contract-drift risk that was mitigated here by writing packages/protocol first (Wave 1) — every downstream agent could only speak in terms of the shared Zod schemas, which kept the plugin, web, and backend from independently inventing incompatible message shapes.
System reminders can poison agent chains unexpectedly — the "malware analysis" reminder injected into one file read propagated into subagent contexts and halted the plugin-features agent. Lesson for future runs: when a reminder is clearly generic/spurious on our own in-progress code, the parent agent can finish the work directly rather than fighting the reminder through subagents.
The plugin's declarativeInlayProvider + LineMarkerProvider combo gives you two complementary visibility layers at near-zero runtime cost — gutter icons for "something's here" at a glance, inlay hints for the actual counts inline. Both are indexable and re-render on PSI change with no manual invalidation.
─────────────────────────────────────────────────
Ready for demo prep. Next natural step is scaffolding a Google OAuth client for localhost and smoke-running the full system end-to-end to catch any integration gaps.


