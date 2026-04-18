# RetroScope IntelliJ Plugin

The IDE half of RetroScope — a plugin that lets devs flag code during a sprint and
syncs those flags to a real-time retrospective dashboard.

## Prerequisites

- JDK 17 (Temurin, Zulu, Corretto — anything modern).
- A Gradle CLI **only for first-time wrapper bootstrap**. After that, `./gradlew` works.

## First-time wrapper bootstrap

The wrapper jar / `gradlew` scripts are intentionally not committed. Generate once:

```bash
cd apps/plugin
gradle wrapper --gradle-version 8.10
```

If you don't have the `gradle` CLI: `brew install gradle` (macOS) or
`sdk install gradle 8.10` (SDKMAN).

## Build

```bash
cd apps/plugin
./gradlew buildPlugin
```

Emits `apps/plugin/build/distributions/retroscope-*.zip`.

## Run in a sandboxed IDE

```bash
cd apps/plugin
./gradlew runIde
```

Launches a throwaway IntelliJ Community instance with the plugin installed.

## Features (F1–F12)

All live under `src/main/kotlin/com/retroscope/`.

| # | Feature | How to demo |
|---|---|---|
| F1 | **PSI-anchored flag model** — flags attach to `Class.method(params)` via `psi/PsiAnchor.kt`, so they survive reformatting. | Create a flag on a method, then rename/move the file — the flag's psi path stays consistent. |
| F2 | **Rich tool window** with tree view grouped by file, text filter, 4 category toggle chips, double-click to navigate, refresh button. | Open "RetroScope" on the right, filter by text / category, double-click a row. |
| F3 | **Intention action** — `Alt+Enter` → "Flag with RetroScope…" → pick category. | Put caret inside any method, `Alt+Enter`, select the intention. |
| F4 | **Right-click context menu** — "Flag with RetroScope ▸ Flag as Friction / Learned / Win / Discuss". | Right-click inside the editor on a method / class. |
| F5 | **Gutter icons** — colored dot per PSI element with flags. Click the icon for a popup of all flags on that element. | Create several flags; colored dots appear in the left gutter on the method's name line. |
| F6 | **Inlay hints** — inline `· 2 friction · 1 question` after flagged signatures (declarative provider). | Flag a method a few times; the hint appears after the parameter list. |
| F7 | **Status bar widget** — "RetroScope: you · N flags · Sprint: …". Click to open the tool window. | Look at the bottom right of the IDE status bar. |
| F8 | **Hotspot inspection** — WEAK WARNING on methods/classes with ≥ 3 Attention flags. | Add 3+ friction flags to a method; the name identifier gets a warning underline. |
| F9 | **Post-build / post-commit prompts** — balloon notifications offering to flag after build failures or successful commits. | Break the build; or commit a change with any VCS. |
| F10 | **Diff view hook** — `DiffExtension` tags the diff context for future gutter overlay work. | (Minimal viable; expansion roadmapped.) |
| F11 | **"Go to most concerning code"** — keyboard shortcut `Ctrl+Alt+Shift+R` (Mac: `⌘+Opt+Shift+R`). | Press the shortcut; the editor jumps to the hottest PSI element. |
| F12 | **Full settings panel** — backend, team, vocabulary, editor integration toggles, prompt toggles, Test / Open-dashboard / Sign-in-out buttons. | Settings → Tools → RetroScope. |

## Running against a local backend

The plugin defaults to `http://localhost:3001`. Start the backend (`apps/backend/`)
in a second terminal and the web dashboard (`apps/web/`) in a third.

Full run-local instructions: see the root `README.md`.

## Architecture

```
com.retroscope
├── RetroScopePlugin.kt              # logger, constants
├── model/Dto.kt                     # kotlinx.serialization DTOs
├── psi/PsiAnchor.kt                 # F1 — PSI path + line range anchoring
├── settings/
│   ├── RetroSettings.kt             # persisted state
│   └── RetroSettingsConfigurable.kt # F12 — settings UI (Kotlin UI DSL v2)
├── auth/
│   ├── AuthService.kt               # JWT in PasswordSafe + in-memory session
│   └── DeviceFlowController.kt      # OAuth2 Device Flow
├── net/
│   ├── BackendClient.kt             # Java 11 HttpClient
│   └── WsClient.kt                  # Java 11 WebSocket + reconnect/backoff
├── state/
│   ├── FlagStore.kt                 # per-project in-memory flag list
│   └── SprintState.kt               # current sprint per team
├── flags/FlagCreator.kt             # single entry point for creating flags
├── intentions/FlagIntentionAction.kt # F3
├── actions/
│   ├── SignInAction.kt              # Tools menu entry
│   ├── FlagCategoryActions.kt       # F4 — right-click category actions
│   └── GoToHotspotAction.kt         # F11
├── markers/
│   ├── FlagLineMarkerProvider.kt    # F5 — gutter icons
│   ├── FlagInlayHintsCollector.kt   # F6 — inlay hints
│   └── internal/FlagListPopupStep.kt
├── inspections/
│   ├── HotspotInspection.kt         # F8 Java
│   └── KotlinHotspotInspection.kt   # F8 Kotlin
├── listeners/
│   ├── BuildCompletionListener.kt   # F9 build prompts
│   └── CommitHandlerFactory.kt      # F9 commit prompts
├── diff/FlagDiffNotifier.kt         # F10 (minimal)
├── startup/RetroStartupActivity.kt  # Wires listeners + WS dispatch on project open
├── ui/
│   ├── RetroIcons.kt                # Icon registry + display names
│   ├── dialogs/DeviceFlowDialog.kt
│   ├── toolwindow/                  # F2
│   │   ├── RetroToolWindowFactory.kt
│   │   └── RetroToolWindowPanel.kt
│   └── statusbar/                   # F7
│       ├── RetroStatusBarWidget.kt
│       └── RetroStatusBarWidgetFactory.kt
└── resources/
    ├── META-INF/plugin.xml          # all extensions + actions + shortcuts
    ├── icons/                       # 4 category SVGs
    └── messages/RetroScopeBundle.properties  # inlay hint strings
```

## Troubleshooting

- **Sign-in dialog shows but polling says nothing** — backend isn't at the configured URL, or `/auth/device/start|poll` not reachable.
- **`./gradlew` doesn't exist** — run the bootstrap command above.
- **Configuration cache complaints during iterative dev** — add `--no-configuration-cache` to Gradle invocations.
- **Inspection doesn't show** — the file needs ≥ 3 Attention flags on the same method/class; check the tool window to confirm.
- **Gutter icons don't appear** — verify `Settings → Tools → RetroScope → Show gutter icons` is on.
