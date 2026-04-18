# RetroScope

> **Data-driven sprint retrospectives that live where the work happens.**
> IntelliJ-native plugin + real-time web dashboard for agile engineering teams.

Hack Košice 2026 — JetBrains Plugin Track

---

## 1. Project Overview

**The problem.** Sprint retrospectives are the one agile ceremony every team runs and almost every team runs badly. Action items are vague, nobody remembers why a file is painful two weeks later, and there is no way to tell whether last sprint's decisions actually improved anything. Retro tools live in Miro/FigJam/Jira — entirely disconnected from the code the retro is supposed to be about.

**The solution.** RetroScope turns the IDE into a continuous, ambient data collector for retro-relevant moments, and turns the retrospective itself into a live, code-linked session on a shared web dashboard. Flags attach to actual code elements (methods, classes, files) via PSI, not free-form text. Action items become first-class entities that the system tracks across sprints — so teams can finally measure whether their retros work.

**The gap it fills.** YouTrack (JetBrains' own product) has sprint management but no retrospective feature. No app in the YouTrack marketplace covers this. JetBrains' own engineering team [blogs about running retros manually](https://blog.jetbrains.com/youtrack/2017/02/our-sprint-retrospective/). RetroScope fills a genuine hole in their ecosystem.

---

## 2. Core Principles

1. **IDE-first, web-second.** The plugin is where developers live. The web dashboard is for end-of-sprint facilitation and admin.
2. **Zero-friction capture.** Flagging a piece of code costs ≤ 2 seconds and never breaks flow.
3. **Code-anchored, not ticket-anchored.** Every flag points at a real PSI element that survives refactors.
4. **Real-time everywhere.** A flag added in IntelliJ appears instantly on the web dashboard, and vice versa.
5. **Measurable retros.** Action items are linked to code; next sprint's data verifies whether they worked.
6. **Vocabulary-agnostic.** Teams choose their flag language (neutral / feeling-based / minimal / custom). All vocabularies map to four universal categories.

---

## 3. System Architecture

### 3.1 Surfaces

```
┌──────────────────────────────┐          ┌──────────────────────────────┐
│     IntelliJ Plugin          │          │      Web Dashboard           │
│                              │          │                              │
│  - Deep editor integration   │          │  - Retrospective session UI  │
│  - PSI-anchored flags        │          │  - Admin & team config       │
│  - Live sync                 │          │  - Analytics & export        │
└─────────────┬────────────────┘          └───────────┬──────────────────┘
              │                                       │
              │        WebSocket (real-time)          │
              └───────────────────┬───────────────────┘
                                  │
                                  ▼
                    ┌──────────────────────────────┐
                    │         Backend              │
                    │                              │
                    │  - REST + WebSocket API      │
                    │  - Google OAuth2             │
                    │  - PSI-anchor resolver       │
                    │  - Sprint aggregation        │
                    │  - AI summarization          │
                    │  - PostgreSQL + Redis        │
                    └──────────────────────────────┘
```

### 3.2 Real-time sync model

All clients connect via WebSocket after authenticating with a Google OAuth2 session token. The backend maintains per-team channels; any write operation is:

1. Accepted via REST (or WS message) → persisted to Postgres
2. Published to Redis pub/sub on the team's channel
3. Fanned out to all connected clients (plugin + web) on that channel
4. Clients reconcile via an operation log; conflicts resolved last-write-wins for independent fields, merge for set-like ones (e.g. flag counts)

This means: a flag added in the IDE shows up on the web retro board within ~100 ms, and a note written on the web appears in the plugin tool window the same way.

### 3.3 Authentication

- **Google OAuth2** is the sole identity provider.
- **Web (React SPA):** OAuth2 Authorization Code flow **with PKCE** — browser redirects to Google, returns to the SPA with a code, the SPA sends it to the backend, backend exchanges for the Google ID token and returns a session JWT.
- **Plugin:** OAuth2 Device Authorization Grant flow — the plugin opens the user's browser, displays a short code, the user signs in and approves, the plugin polls the backend until the session JWT is issued.
- Backend validates Google ID tokens server-side (never trusts the client), issues its own signed session JWT that both clients use for subsequent REST + WS calls.

### 3.4 PSI-anchor persistence

The hardest part of the system. Flags are stored with:

- `project_id`, `vcs_root`, `file_path` (current)
- `git_blob_hash` at time of flagging
- PSI path (e.g. `MyClass::processPayment(String, Int)`)
- Line range (for fine-grained flags)

On sprint aggregation, a resolver tries to relocate flags through git history: file renames, moves, and refactors are followed via git's rename detection; PSI-path matches survive formatting and line movement. Flags that cannot be relocated are marked `orphaned` and surfaced in a "these flags lost their code" panel during the retro.

---

## 4. Monorepo Layout

```
hackkosice2026/
├── apps/
│   ├── plugin/                 # JetBrains IntelliJ plugin — Kotlin + IntelliJ Platform SDK
│   │   ├── build.gradle.kts    # Gradle Kotlin DSL, IntelliJ Platform Gradle plugin
│   │   ├── gradle.properties   # platformVersion, pluginVersion, JDK 17
│   │   ├── src/main/kotlin/    # Plugin source (actions, tool windows, providers, services)
│   │   └── src/main/resources/
│   │       ├── META-INF/plugin.xml  # Plugin manifest — extensions, actions, listeners
│   │       └── icons/               # 16x16 gutter icons per flag category
│   ├── web/                    # Web dashboard (React SPA + Vite + TypeScript)
│   │   ├── package.json
│   │   ├── vite.config.ts
│   │   ├── index.html
│   │   └── src/
│   └── backend/                # Node.js API server (Fastify + WS)
│       ├── package.json
│       └── src/
├── packages/
│   ├── protocol/               # Shared WS + REST message schemas (Zod + JSON Schema)
│   │   ├── package.json
│   │   └── src/
│   └── types/                  # Shared TypeScript types (generated Kotlin DTOs via KSP/openapi)
│       └── src/
├── infra/
│   ├── docker-compose.yml      # Postgres + Redis for local dev
│   └── migrations/             # SQL migrations (node-pg-migrate or prisma)
├── CLAUDE.md                   # This file
├── README.md
├── package.json                # pnpm workspaces root (JS/TS apps + packages)
├── pnpm-workspace.yaml
├── turbo.json                  # Turborepo pipeline for JS builds
└── settings.gradle.kts         # Gradle root (plugin app only)
```

**Why this layout.**
- `apps/*` are deployable units. Each is independently runnable.
- `packages/*` are shared libraries — critically, `protocol` is the single source of truth for message shapes, consumed by TS (directly) and Kotlin (via code generation from JSON Schema).
- `infra/` holds local dev infra so everyone can bring up Postgres + Redis with one command.
- The plugin uses Gradle (required by IntelliJ SDK) while everything else uses pnpm + Turborepo. They coexist at the root; neither dominates.

---

## 5. Tech Stack

| Layer | Technology | Why |
|---|---|---|
| Plugin | **Kotlin + [IntelliJ Platform SDK](https://plugins.jetbrains.com/docs/intellij/welcome.html) 2024.x**, Gradle Kotlin DSL, IntelliJ Platform Plugin Template | Standard JetBrains plugin — distributed via `apps/plugin/` built with `./gradlew runIde` and `./gradlew buildPlugin`. Distributed as a `.zip` via JetBrains Marketplace. |
| Plugin UI | Kotlin UI DSL v2, JetBrains icons | Native look, accessible APIs |
| Web | **React 18 + Vite + TypeScript** (SPA) | Simple SPA, fast dev loop, no SSR needed — OAuth via PKCE + backend token exchange |
| Web UI | Tailwind CSS + shadcn/ui + Radix primitives | Fast to build, accessible, polished |
| Web routing | React Router | Standard SPA routing |
| Web state / sync | Zustand + native WebSocket client | Simple, type-safe, no over-engineering |
| Backend | Node.js + Fastify + TypeScript | High perf, WebSocket-native via `@fastify/websocket` |
| DB | PostgreSQL 16 (flag data, teams, auth sessions) | Relational fit; JSON for flag metadata |
| Cache / Pub-sub | Redis 7 | WebSocket fan-out across backend instances |
| ORM | Drizzle ORM | Typed SQL without Prisma's bloat |
| Auth | Google OAuth2 (Authorization Code + Device Flow) | Required; trust model for teams |
| AI | Anthropic Claude API (`claude-sonnet-4-6`) | Retro agenda generation + export narrative |
| Build orchestration | Turborepo (JS), Gradle (plugin) | Fast local + CI rebuilds |
| Package manager | pnpm | Disk efficiency, workspace support |

---

## 6. Feature Inventory

### 6.1 Plugin — Deep IDE Integration

Grouped by layer, with the IntelliJ API used for each.

**Foundation**

| # | Feature | API used |
|---|---|---|
| F1 | PSI-anchored flag model (method / class / file / range) | `PsiElement`, `SmartPsiElementPointer`, VFS |
| F2 | "Retro" tool window with structural tree view | `ToolWindowFactory`, `TreeView` components |

**Primary input**

| # | Feature | API used |
|---|---|---|
| F3 | Intention action: Alt+Enter → "Flag as …" | `IntentionAction` |
| F4 | Right-click context menu in editor | Action system, `EditorPopupMenu` group |

**Visibility layer**

| # | Feature | API used |
|---|---|---|
| F5 | Gutter icons per flagged PSI element (color per category) | `LineMarkerProvider` |
| F6 | Inlay hints: "4 teammates flagged friction here" | `InlayHintsProvider` |
| F7 | Status bar widget: sprint state + quick-flag | `StatusBarWidgetFactory` |

**Proactive layer**

| # | Feature | API used |
|---|---|---|
| F8 | Hotspot inspection: warn when editing chronic-flag code | `LocalInspectionTool` |
| F9 | Post-build / post-commit prompts (flag the moment) | `BuildManagerListener`, `VcsCheckinHandlerFactory`, `Notification` |

**Review & navigation**

| # | Feature | API used |
|---|---|---|
| F10 | Diff view overlay: flag context during code review | `DiffExtension` |
| F11 | "Go to most concerning code" action with shortcut | Action system, custom navigation |
| F12 | Settings panel: team, vocabulary, toggle UI elements | `Configurable`, `PersistentStateComponent` |

### 6.2 Web Dashboard

**Retrospective session**

- Sprint timeline with activity + flag markers
- Hotspot panel (clustered Attention flags)
- Wins panel (Positive flags)
- Questions & Discussion panel
- Learning panel (shared insights)
- Carry-over from last sprint with effectiveness delta
- Action item creator (linked to PSI-anchored code elements)
- Live mode: real-time sync when team is in session
- AI-generated agenda (single Anthropic API call)

**Admin & configuration**

- Team management (invite, roles: dev / facilitator / admin)
- Vocabulary configuration (neutral / feeling / minimal / custom, mapped to 4 universal categories)
- Flag rules (min-N for aggregation, decay policy, anonymity level)
- Sprint cadence (manual or auto from integration)
- Notification policy per plugin trigger
- Export destinations (Jira / YouTrack / Markdown / PDF / Confluence)

**Analytics** (flagship: action-outcome correlation)

- Did last sprint's action items reduce flags on their target files?
- Hotspot evolution across sprints
- Flag distribution health
- Objective + subjective overlay (flags × churn × complexity × coverage)
- Expertise graph (learn vs. teach)

**Export**

- Markdown retro summary (for the repo)
- PDF stakeholder report
- Jira / YouTrack issue batch creation
- AI-generated narrative export

### 6.3 Backend

- REST API (CRUD for flags, sprints, teams, action items)
- WebSocket gateway with per-team channels via Redis pub/sub
- Google OAuth2 flows (Authorization Code for web, Device Flow for plugin)
- Session JWT issuance & validation
- PSI-anchor resolver (git-aware relocation through refactors)
- Sprint boundary detection + aggregation jobs
- Anthropic Claude API integration for agenda + export narrative
- Export generators (Markdown / PDF / Jira / YouTrack)

---

## 7. Data Model (Essential Tables)

```
users          (id, google_sub, email, name, avatar_url, created_at)
teams          (id, name, vocabulary_id, sprint_cadence_days, anonymity_level)
team_members   (team_id, user_id, role)                        -- dev | facilitator | admin
sprints        (id, team_id, name, starts_at, ends_at, state) -- active | closed | planning
flags          (id, sprint_id, team_id, author_id,
                category,               -- attention | learning | positive | discussion
                label,                  -- vocabulary-specific label
                note,
                psi_path,               -- serialized PSI anchor
                file_path, git_blob_sha,
                line_start, line_end,
                created_at, resolved_at, orphaned_at)
action_items   (id, sprint_id, team_id, title, description,
                target_flag_ids,        -- what this item addresses
                external_ref,           -- Jira/YouTrack issue ID
                created_at, completed_at)
vocabularies   (id, team_id, name, config_json)                -- mapping custom labels -> categories
sessions       (id, user_id, jwt, expires_at)
```

---

## 8. Build, Run, Develop

### 8.1 Prerequisites

- Node.js 20+, pnpm 9+
- JDK 17, Gradle (via wrapper)
- Docker (for Postgres + Redis)
- Google OAuth2 client credentials (see `infra/README.md`)

### 8.2 Bring-up

```bash
# Install all JS deps
pnpm install

# Bring up Postgres + Redis
docker compose -f infra/docker-compose.yml up -d

# Run migrations
pnpm --filter backend db:migrate

# Start backend + web in dev
pnpm dev                     # turbo: runs backend + web in parallel

# Run plugin (separate terminal)
cd apps/plugin
./gradlew runIde             # launches a sandboxed IntelliJ with the plugin loaded
```

### 8.3 Environment variables

Each app has its own `.env.example`. Critical ones:

```
GOOGLE_OAUTH_CLIENT_ID
GOOGLE_OAUTH_CLIENT_SECRET
DATABASE_URL
REDIS_URL
JWT_SECRET
ANTHROPIC_API_KEY
BACKEND_PUBLIC_URL           # for plugin device-flow and web WS connection
```

---

## 9. Implementation Plan (Hackathon Scope)

Prioritized so that at any checkpoint, the demo still tells a coherent story.

### Phase 0 — Foundations (Day 1 morning)
- Monorepo scaffold (pnpm workspaces, Turborepo, Gradle for plugin)
- `packages/protocol` defined (flag, action-item, sprint message shapes)
- Docker compose for Postgres + Redis
- Backend skeleton: health check, DB schema, WS server echo

### Phase 1 — Auth & team model (Day 1 afternoon)
- Google OAuth2 (web: Authorization Code; plugin: Device Flow)
- JWT session issuance
- Team creation + invite + roles

### Phase 2 — Plugin core (Day 1 evening → Day 2 morning)
- **F1** PSI-anchored flag model
- **F2** "Retro" tool window with tree view
- **F3** Intention action for flagging
- Backend: flag CRUD + WS broadcast

### Phase 3 — Plugin visibility layer (Day 2)
- **F5** Gutter icons
- **F6** Inlay hints
- **F7** Status bar widget

### Phase 4 — Web dashboard retro board (Day 2 → Day 3)
- Sprint view with live flag stream
- Action item creator linked to flags
- Admin page: vocabulary + team config
- Real-time sync (subscribe to team channel)

### Phase 5 — Proactive plugin layer (Day 3)
- **F8** Hotspot inspection
- **F9** Post-build / post-commit prompts

### Phase 6 — Intelligence & analytics (Day 3 afternoon)
- Action-outcome correlation logic (across sprints)
- AI-generated retro agenda (Anthropic Claude)
- Objective + subjective overlay (git churn + flag density)

### Phase 7 — Review, navigation, export (Day 3 evening → Day 4)
- **F10** Diff view overlay
- **F11** Navigation action
- Markdown + Jira export
- **F12** Full settings panel

### Phase 8 — Polish & demo prep (final day)
- End-to-end demo script
- Fix critical bugs only
- Record backup video in case live demo fails
- Presentation slides tied to judging criteria

**Cut-lines if time slips:** F10 (diff overlay) → F11 (navigation) → F4 (right-click menu) → F8 (inspection). Core story survives without any of these.

---

## 10. Judging Criteria Mapping (JetBrains Plugin Track)

| Criterion (priority) | How RetroScope scores |
|---|---|
| **1. Implementation & PoC** | 12 distinct IntelliJ Platform APIs in use (PSI, gutter, inlay, inspection, diff, notifications, tool window, status bar, intentions, actions, settings, listeners). Plugin is thick, not thin. |
| **2. UX & UI** | Two surfaces, each designed for its audience: devs get editor-native integration (gutter + inlay + Alt+Enter); facilitators get a polished real-time web board. |
| **3. Innovation & creativity** | Action-outcome correlation — measuring retrospective effectiveness — does not exist in any retro tool on the market. PSI-anchored flags that survive refactors are technically novel. |
| **4. Technical features** | Real-time sync (WebSocket + Redis pub/sub), OAuth2 device flow, PSI anchor persistence across git history, LLM-generated agendas, monorepo with polyglot build. |
| **5. Presentation** | Demo flow: dev flags code in IDE → instant update on web → team runs retro → action item created → export to Jira. One unbroken narrative in < 3 minutes. |

**Opening line for the pitch:** *"JetBrains' own engineering team does retrospectives manually with sticky notes. YouTrack, your own product, has no retrospective feature. We built the one that belongs in your ecosystem — and we did it inside the IDE where your users already are."*

---

## 11. Non-Goals

Explicitly out of scope, to prevent scope creep:

- **Mobile app.** Web is responsive enough; native mobile adds no retro value.
- **Slack / Teams integrations.** Nice-to-have; Jira + Markdown export cover the 80%.
- **Generic emotion analytics over time.** We surface patterns during retros, not HR surveillance dashboards.
- **Replacing YouTrack or Jira.** Action items are exported, not kept forever in RetroScope.
- **Multi-IDE support (VS Code, etc.) for hackathon.** IntelliJ only; cross-IDE is a post-hackathon roadmap item.
- **Offline mode.** The plugin requires a live backend. Graceful degradation only (read-only when disconnected).

---

## 12. Known Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Plugin dev learning curve eats Day 1 | Two devs pair on plugin, two on web/backend — parallelism not serial |
| PSI-anchor resolver complexity | Use a simple model for the demo (file + blob hash + line range); full git-aware relocation is Phase 7+ if time allows |
| Real-time sync bugs derail demo | Implement optimistic updates so UI stays responsive; record fallback demo video |
| Google OAuth2 device flow never-seen-before for the team | Prototype in Phase 1 using existing libraries (`@panva/node-oidc-provider` or similar); don't write crypto |
| AI agenda feels gimmicky | Keep prompt tight, show the LLM call, let judges see it generate live — demo honesty |
| Hackathon time pressure | Cut-lines are pre-agreed (Section 9); we ship the core story no matter what |

---

## 13. Naming

Working name: **RetroScope**.
Alternatives in contention: *SprintMirror*, *Retrospect.dev*, *CodeRetro*, *PulseIDE*.
Final name decided before demo day.

---

## 14. External References

Canonical documentation the plugin code MUST be written against. When a question is about the plugin, consult these before inventing an approach.

### IntelliJ Platform SDK (primary)

- **SDK home:** https://plugins.jetbrains.com/docs/intellij/welcome.html
- **Getting started:** https://plugins.jetbrains.com/docs/intellij/getting-started.html
- **Plugin structure:** https://plugins.jetbrains.com/docs/intellij/plugin-structure.html
- **Extension points (core ref for F1–F12):** https://plugins.jetbrains.com/docs/intellij/plugin-extension-points.html

### API areas mapped to our features

| Feature | Official docs |
|---|---|
| F1 PSI anchors | https://plugins.jetbrains.com/docs/intellij/psi.html · https://plugins.jetbrains.com/docs/intellij/psi-elements.html |
| F2 Tool window | https://plugins.jetbrains.com/docs/intellij/tool-windows.html |
| F3 Intention action | https://plugins.jetbrains.com/docs/intellij/code-intentions.html |
| F4 Action system | https://plugins.jetbrains.com/docs/intellij/basic-action-system.html |
| F5 Gutter icon / line marker | https://plugins.jetbrains.com/docs/intellij/line-marker-provider.html |
| F6 Inlay hints | https://plugins.jetbrains.com/docs/intellij/inlay-hints.html |
| F7 Status bar widget | https://plugins.jetbrains.com/docs/intellij/status-bar-widgets.html |
| F8 Code inspection | https://plugins.jetbrains.com/docs/intellij/code-inspections.html |
| F9 Notifications / listeners | https://plugins.jetbrains.com/docs/intellij/notifications.html · https://plugins.jetbrains.com/docs/intellij/plugin-listeners.html |
| F10 Diff / VCS | https://plugins.jetbrains.com/docs/intellij/diff-window.html |
| F11 Custom action + shortcut | https://plugins.jetbrains.com/docs/intellij/action-system.html |
| F12 Settings (`Configurable`) | https://plugins.jetbrains.com/docs/intellij/settings-guide.html · https://plugins.jetbrains.com/docs/intellij/persisting-state-of-components.html |

### Build & project template

- **IntelliJ Platform Plugin Template (Gradle, Kotlin DSL):** https://github.com/JetBrains/intellij-platform-plugin-template
- **Gradle IntelliJ plugin:** https://plugins.jetbrains.com/docs/intellij/tools-gradle-intellij-plugin.html

### UI

- **Kotlin UI DSL v2:** https://plugins.jetbrains.com/docs/intellij/kotlin-ui-dsl-version-2.html
- **JetBrains icon set:** https://jetbrains.design/intellij/resources/icons_list/

---

## 15. Team Conventions (for Claude Code)

- **Before editing any file, read it first.** This repo has multiple languages and build systems — never assume structure.
- **For plugin code, always consult the [IntelliJ Platform SDK docs](https://plugins.jetbrains.com/docs/intellij/welcome.html) first.** Section 14 maps each feature to its canonical page. Do not invent an API — use the one documented.
- **All message shapes go through `packages/protocol`.** Don't hardcode JSON fields in individual apps.
- **Plugin code in Kotlin, everything else in TypeScript.** No Java, no JavaScript.
- **New features must be added to both the plugin and the web dashboard** where relevant — they share the same data model via WS.
- **Never bypass the PSI-anchor model with raw file paths.** Flags live on code elements, not lines.
- **Commits: conventional commits** (`feat:`, `fix:`, `chore:`, `docs:`). One logical change per commit.
- **Secrets never land in the repo.** `.env.example` only; real values stay in local `.env` files or CI secrets.
