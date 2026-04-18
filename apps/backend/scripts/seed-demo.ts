/**
 * Demo seed for RetroScope.
 *
 * DESTRUCTIVE: Wipes ALL existing data and re-seeds from scratch.
 *
 * Creates a realistic team ("RetroScope Core") with 5 sprints
 * (4 closed + 1 active), ~45 flags across realistic project files,
 * and ~20 action items showing carry-over and resolution patterns.
 *
 * Run: pnpm --filter backend seed:demo
 */
import { eq, sql } from "drizzle-orm";
import { closeDb, getDb } from "../src/db/index.js";
import {
  actionItems,
  deviceFlowRequests,
  flags,
  sessions,
  sprints,
  teamMembers,
  teams,
  users,
  vocabularies,
} from "../src/db/schema.js";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

type Category = "attention" | "learning" | "positive" | "discussion";
type ActionState = "open" | "in_progress" | "completed" | "abandoned";

// ---------------------------------------------------------------------------
// Realistic file paths for a Kotlin + React project
// ---------------------------------------------------------------------------
const F = {
  checkoutSvc: "src/main/kotlin/com/shop/billing/CheckoutService.kt",
  checkoutTest: "test/kotlin/com/shop/billing/CheckoutServiceTest.kt",
  paymentGw: "src/main/kotlin/com/shop/billing/PaymentGateway.kt",
  orderRepo: "src/main/kotlin/com/shop/order/OrderRepository.kt",
  orderModel: "src/main/kotlin/com/shop/order/OrderModel.kt",
  authService: "src/main/kotlin/com/shop/auth/AuthService.kt",
  authMiddleware: "src/main/kotlin/com/shop/auth/AuthMiddleware.kt",
  userRepo: "src/main/kotlin/com/shop/user/UserRepository.kt",
  userProfile: "src/main/kotlin/com/shop/user/UserProfile.kt",
  notifService: "src/main/kotlin/com/shop/notification/NotificationService.kt",
  searchIndex: "src/main/kotlin/com/shop/search/SearchIndexer.kt",
  cacheLayer: "src/main/kotlin/com/shop/infra/CacheLayer.kt",
  dbMigration: "src/main/resources/db/migration/V042__add_order_status.sql",
  dashboard: "src/ui/pages/Dashboard.tsx",
  productPage: "src/ui/pages/ProductPage.tsx",
  cartWidget: "src/ui/components/CartWidget.tsx",
  checkoutForm: "src/ui/pages/CheckoutForm.tsx",
  apiClient: "src/ui/lib/apiClient.ts",
  wsHandler: "src/ui/lib/wsHandler.ts",
  ciPipeline: ".github/workflows/ci.yml",
};

// ---------------------------------------------------------------------------
// Sprint definitions: 4 closed + 1 active, each 2 weeks
// ---------------------------------------------------------------------------
function buildSprintDates() {
  const now = Date.now();
  return [
    // Sprint 1: 8 weeks ago
    {
      name: "Sprint 23 — Billing V2",
      start: now - 56 * DAY,
      end: now - 42 * DAY,
      state: "closed" as const,
    },
    // Sprint 2: 6 weeks ago
    {
      name: "Sprint 24 — Auth Hardening",
      start: now - 42 * DAY,
      end: now - 28 * DAY,
      state: "closed" as const,
    },
    // Sprint 3: 4 weeks ago
    {
      name: "Sprint 25 — Search & Performance",
      start: now - 28 * DAY,
      end: now - 14 * DAY,
      state: "closed" as const,
    },
    // Sprint 4: 2 weeks ago
    {
      name: "Sprint 26 — Notifications & Polish",
      start: now - 14 * DAY,
      end: now,
      state: "closed" as const,
    },
    // Sprint 5: active now
    {
      name: "Sprint 27 — Release Prep",
      start: now - 3 * DAY,
      end: now + 11 * DAY,
      state: "active" as const,
    },
  ];
}

// ---------------------------------------------------------------------------
// Flag seeds — distributed across 5 sprints
// ---------------------------------------------------------------------------
interface FlagSeed {
  sprint: number;
  category: Category;
  label: string;
  note: string;
  file: string;
  lineStart?: number;
  lineEnd?: number;
  /** Fraction of sprint elapsed when created (0–1) */
  timing?: number;
}

const FLAG_SEEDS: FlagSeed[] = [
  // ── Sprint 1: Billing V2 ─────────────────────────────────────────────
  { sprint: 0, category: "attention", label: "Friction", note: "CheckoutService has a 200-line method that handles 5 payment types in a single when-block", file: F.checkoutSvc, lineStart: 88, lineEnd: 290, timing: 0.1 },
  { sprint: 0, category: "attention", label: "Friction", note: "PaymentGateway timeout is hardcoded to 30s — too long for Stripe, too short for wire transfers", file: F.paymentGw, lineStart: 42, lineEnd: 45, timing: 0.2 },
  { sprint: 0, category: "attention", label: "Friction", note: "Flaky test: CheckoutServiceTest.shouldHandleConcurrentOrders fails ~20% of CI runs", file: F.checkoutTest, lineStart: 112, timing: 0.3 },
  { sprint: 0, category: "attention", label: "Friction", note: "Cart total calculation drifts by 1 cent on rounding — found by QA", file: F.cartWidget, lineStart: 67, lineEnd: 85, timing: 0.5 },
  { sprint: 0, category: "positive", label: "Win", note: "Pairing session with Maria on PaymentGateway was super productive — shipped in one afternoon", file: F.paymentGw, lineStart: 1, timing: 0.4 },
  { sprint: 0, category: "positive", label: "Win", note: "New checkout form design got positive feedback from beta users", file: F.checkoutForm, timing: 0.6 },
  { sprint: 0, category: "learning", label: "Learned", note: "Stripe's idempotency keys prevent double-charges — we should use them everywhere", file: F.paymentGw, lineStart: 100, timing: 0.5 },
  { sprint: 0, category: "learning", label: "Learned", note: "Kotlin sealed interfaces are much cleaner than sealed classes for our payment type hierarchy", file: F.checkoutSvc, lineStart: 15, lineEnd: 40, timing: 0.7 },
  { sprint: 0, category: "discussion", label: "Discuss", note: "Should we split CheckoutService into CheckoutOrchestrator + PaymentProcessor?", file: F.checkoutSvc, timing: 0.3 },
  { sprint: 0, category: "discussion", label: "Discuss", note: "Cart state lives in React only — should we persist it server-side for recovery?", file: F.cartWidget, timing: 0.8 },

  // ── Sprint 2: Auth Hardening ──────────────────────────────────────────
  { sprint: 1, category: "attention", label: "Friction", note: "JWT refresh race condition: two tabs can invalidate each other's tokens", file: F.authService, lineStart: 78, lineEnd: 120, timing: 0.15 },
  { sprint: 1, category: "attention", label: "Friction", note: "AuthMiddleware logs full request body on 401 — leaks PII in production logs", file: F.authMiddleware, lineStart: 45, lineEnd: 52, timing: 0.2 },
  { sprint: 1, category: "attention", label: "Friction", note: "Flaky CheckoutServiceTest still failing — retry didn't fix root cause", file: F.checkoutTest, lineStart: 112, timing: 0.4 },
  { sprint: 1, category: "attention", label: "Friction", note: "UserRepository N+1 query on team member list — each user triggers a separate SELECT", file: F.userRepo, lineStart: 88, lineEnd: 95, timing: 0.6 },
  { sprint: 1, category: "positive", label: "Win", note: "OAuth2 device flow for CLI tool works perfectly — demo'd to stakeholders", file: F.authService, lineStart: 200, timing: 0.3 },
  { sprint: 1, category: "positive", label: "Win", note: "Security audit passed with zero critical findings", file: F.authMiddleware, timing: 0.7 },
  { sprint: 1, category: "learning", label: "Learned", note: "Redis-backed session store is 50x faster than Postgres for token validation", file: F.cacheLayer, lineStart: 30, timing: 0.5 },
  { sprint: 1, category: "learning", label: "Learned", note: "SameSite cookie attribute eliminates our CSRF concerns entirely", file: F.authMiddleware, lineStart: 10, timing: 0.6 },
  { sprint: 1, category: "discussion", label: "Discuss", note: "Should we adopt PASETO over JWT? Simpler model, fewer footguns", file: F.authService, timing: 0.8 },

  // ── Sprint 3: Search & Performance ────────────────────────────────────
  { sprint: 2, category: "attention", label: "Friction", note: "SearchIndexer takes 45 minutes for full reindex — blocks deploys", file: F.searchIndex, lineStart: 1, lineEnd: 180, timing: 0.1 },
  { sprint: 2, category: "attention", label: "Friction", note: "Dashboard loads 6 separate API calls on mount — visible loading jank", file: F.dashboard, lineStart: 25, lineEnd: 80, timing: 0.2 },
  { sprint: 2, category: "attention", label: "Friction", note: "CacheLayer has no eviction policy — memory grows unbounded in staging", file: F.cacheLayer, lineStart: 55, lineEnd: 70, timing: 0.4 },
  { sprint: 2, category: "attention", label: "Friction", note: "OrderRepository.findByUser does full table scan — missing index on user_id", file: F.orderRepo, lineStart: 42, timing: 0.5 },
  { sprint: 2, category: "positive", label: "Win", note: "Added partial indexes to orders table — top queries now 10x faster", file: F.orderRepo, lineStart: 10, timing: 0.6 },
  { sprint: 2, category: "positive", label: "Win", note: "SearchIndexer incremental mode works — reindex time down from 45min to 90sec", file: F.searchIndex, lineStart: 150, timing: 0.7 },
  { sprint: 2, category: "learning", label: "Learned", note: "React.lazy + Suspense eliminates the loading jank — fewer API calls isn't the only fix", file: F.dashboard, lineStart: 1, timing: 0.5 },
  { sprint: 2, category: "learning", label: "Learned", note: "Postgres EXPLAIN ANALYZE is way more useful than I thought for spotting seq scans", file: F.dbMigration, timing: 0.6 },
  { sprint: 2, category: "discussion", label: "Discuss", note: "Redis vs Memcached for our cache layer? Redis has more features but Memcached is simpler", file: F.cacheLayer, timing: 0.3 },
  { sprint: 2, category: "discussion", label: "Discuss", note: "Should we add APM (Datadog/NewRelic) or build our own metrics dashboard?", file: F.ciPipeline, timing: 0.8 },

  // ── Sprint 4: Notifications & Polish ──────────────────────────────────
  { sprint: 3, category: "attention", label: "Friction", note: "NotificationService sends duplicate emails when webhook retries — no idempotency", file: F.notifService, lineStart: 30, lineEnd: 75, timing: 0.1 },
  { sprint: 3, category: "attention", label: "Friction", note: "ProductPage re-renders 4 times on load — useEffect dependency array is wrong", file: F.productPage, lineStart: 18, lineEnd: 45, timing: 0.3 },
  { sprint: 3, category: "attention", label: "Friction", note: "WebSocket handler silently swallows parse errors — no logging, no user feedback", file: F.wsHandler, lineStart: 55, lineEnd: 80, timing: 0.5 },
  { sprint: 3, category: "attention", label: "Friction", note: "CI pipeline takes 22 minutes — needs parallelization", file: F.ciPipeline, lineStart: 1, timing: 0.6 },
  { sprint: 3, category: "positive", label: "Win", note: "Email templates look great — marketing team loved the new design", file: F.notifService, timing: 0.4 },
  { sprint: 3, category: "positive", label: "Win", note: "Checkout rounding bug from Sprint 23 is finally fixed — zero reports since deploy", file: F.cartWidget, lineStart: 67, timing: 0.5 },
  { sprint: 3, category: "positive", label: "Win", note: "User profile page loads in <200ms now after the caching work", file: F.userProfile, timing: 0.7 },
  { sprint: 3, category: "learning", label: "Learned", note: "Transactional outbox pattern is the right way to handle webhook reliability", file: F.notifService, lineStart: 90, timing: 0.6 },
  { sprint: 3, category: "learning", label: "Learned", note: "GitHub Actions matrix strategy can cut CI time in half", file: F.ciPipeline, timing: 0.7 },
  { sprint: 3, category: "discussion", label: "Discuss", note: "Do we need a dedicated notification microservice or keep it in the monolith?", file: F.notifService, timing: 0.8 },
  { sprint: 3, category: "discussion", label: "Discuss", note: "apiClient error handling is inconsistent — some throw, some return null, some use Result", file: F.apiClient, timing: 0.9 },

  // ── Sprint 5: Release Prep (active) ───────────────────────────────────
  { sprint: 4, category: "attention", label: "Friction", note: "OrderModel validation lets through negative quantities — caught in staging", file: F.orderModel, lineStart: 22, lineEnd: 35, timing: 0.1 },
  { sprint: 4, category: "attention", label: "Friction", note: "apiClient still has inconsistent error handling from last sprint — not addressed yet", file: F.apiClient, lineStart: 10, lineEnd: 90, timing: 0.2 },
  { sprint: 4, category: "attention", label: "Friction", note: "Migration V042 doesn't have a rollback script — risky for prod deploy", file: F.dbMigration, timing: 0.3 },
  { sprint: 4, category: "positive", label: "Win", note: "CI pipeline down to 8 minutes with matrix parallelization", file: F.ciPipeline, timing: 0.4 },
  { sprint: 4, category: "positive", label: "Win", note: "NotificationService idempotency key approach eliminated all duplicate emails", file: F.notifService, lineStart: 30, timing: 0.5 },
  { sprint: 4, category: "learning", label: "Learned", note: "Flyway baseline migrations make rollback scripts trivial to add retroactively", file: F.dbMigration, timing: 0.6 },
  { sprint: 4, category: "discussion", label: "Discuss", note: "Release checklist: do we need a formal sign-off from QA or is green CI enough?", file: F.ciPipeline, timing: 0.4 },
  { sprint: 4, category: "discussion", label: "Discuss", note: "Post-launch monitoring: PagerDuty vs Opsgenie?", file: F.wsHandler, timing: 0.7 },
];

// ---------------------------------------------------------------------------
// Action item seeds
// ---------------------------------------------------------------------------
interface ActionSeed {
  sprint: number;
  title: string;
  description: string;
  state: ActionState;
  flagIdxs: number[]; // indexes into FLAG_SEEDS
  ref?: string;
  completedDaysAgo?: number;
}

const ACTION_SEEDS: ActionSeed[] = [
  // Sprint 1
  { sprint: 0, title: "Improve code review turnaround time", description: "PRs should be reviewed within 24 hours. Set up Slack reminders for stale PRs.", state: "completed", flagIdxs: [0], ref: "ENG-301", completedDaysAgo: 40 },
  { sprint: 0, title: "Document team coding conventions", description: "Write a one-page style guide covering naming, error handling patterns, and PR expectations.", state: "completed", flagIdxs: [1], ref: "ENG-302", completedDaysAgo: 38 },
  { sprint: 0, title: "Reduce flaky test rate below 5%", description: "Track flaky tests weekly. Prioritize fixing the top 3 offenders each sprint.", state: "in_progress", flagIdxs: [2], ref: "ENG-303" },
  { sprint: 0, title: "Adopt a shared library for monetary calculations", description: "Evaluate dinero.js or similar. Stop hand-rolling rounding logic in every service.", state: "completed", flagIdxs: [3], ref: "ENG-304", completedDaysAgo: 15 },

  // Sprint 2
  { sprint: 1, title: "Communicate breaking changes earlier", description: "Post in #engineering-updates at least 2 days before any API contract change ships.", state: "completed", flagIdxs: [10], ref: "ENG-320", completedDaysAgo: 30 },
  { sprint: 1, title: "Review logging practices across services", description: "Audit what we log. Remove PII, add structured context, agree on log levels.", state: "completed", flagIdxs: [11], ref: "ENG-321", completedDaysAgo: 28 },
  { sprint: 1, title: "Reduce flaky test rate (carry-over)", description: "Carry-over from last sprint. Root-cause the top 3 flaky tests and fix or quarantine them.", state: "open", flagIdxs: [2, 12], ref: "ENG-303" },
  { sprint: 1, title: "Pair on complex tasks more often", description: "Default to pairing for any task estimated over 3 story points. Track pairing hours.", state: "completed", flagIdxs: [13], ref: "ENG-325", completedDaysAgo: 25 },

  // Sprint 3
  { sprint: 2, title: "Evaluate search library alternatives", description: "Compare Meilisearch, Typesense, and Elasticsearch for our use case. Write decision doc.", state: "completed", flagIdxs: [19], ref: "ENG-340", completedDaysAgo: 18 },
  { sprint: 2, title: "Improve perceived loading performance", description: "Use skeleton states and optimistic updates. Target <200ms perceived load on key pages.", state: "completed", flagIdxs: [20], ref: "ENG-341", completedDaysAgo: 16 },
  { sprint: 2, title: "Set up proper caching strategy", description: "Define TTLs, eviction policies, and monitoring. Document when to cache vs when not to.", state: "completed", flagIdxs: [21], ref: "ENG-342", completedDaysAgo: 20 },
  { sprint: 2, title: "Better estimation during sprint planning", description: "Use reference stories for sizing. Timebox estimation to 2 minutes per ticket.", state: "completed", flagIdxs: [22], ref: "ENG-343", completedDaysAgo: 17 },
  { sprint: 2, title: "Evaluate observability tooling", description: "Compare Datadog, Grafana Cloud, and open-source alternatives. Budget matters.", state: "abandoned", flagIdxs: [28], ref: "ENG-345" },

  // Sprint 4
  { sprint: 3, title: "Adopt idempotency patterns for all async operations", description: "Prevent duplicate processing across the board. Start with notifications, then payments.", state: "completed", flagIdxs: [29], ref: "ENG-360", completedDaysAgo: 5 },
  { sprint: 3, title: "Share knowledge through internal tech talks", description: "One 30-min talk per sprint. Rotate presenters. Record for async viewing.", state: "completed", flagIdxs: [30], ref: "ENG-361", completedDaysAgo: 8 },
  { sprint: 3, title: "Improve error handling consistency", description: "Agree on a standard error type and propagation pattern. Document in the style guide.", state: "in_progress", flagIdxs: [31], ref: "ENG-362" },
  { sprint: 3, title: "Speed up CI pipeline to under 10 minutes", description: "Parallelize test suites, cache dependencies, remove redundant steps.", state: "completed", flagIdxs: [32], ref: "ENG-363", completedDaysAgo: 3 },
  { sprint: 3, title: "Standardize API error responses", description: "Use consistent error shapes across all endpoints. Adopt RFC 7807 problem details.", state: "open", flagIdxs: [39], ref: "ENG-365" },

  // Sprint 5 (active)
  { sprint: 4, title: "Add input validation at the domain layer", description: "Don't trust controller-level validation alone. Models should reject invalid state.", state: "in_progress", flagIdxs: [40], ref: "ENG-380" },
  { sprint: 4, title: "Standardize API error responses (carry-over)", description: "Carry-over from Sprint 26. Start with checkout and auth endpoints as pilot.", state: "open", flagIdxs: [39, 41], ref: "ENG-365" },
  { sprint: 4, title: "Write migration rollback procedures", description: "Every schema migration needs a tested rollback. Add to the deploy checklist.", state: "open", flagIdxs: [42], ref: "ENG-382" },
  { sprint: 4, title: "Set up on-call rotation and alerting", description: "Define escalation policy, alert thresholds, and runbooks for critical paths.", state: "open", flagIdxs: [46], ref: "ENG-385" },
];

// ---------------------------------------------------------------------------
// Vocabulary config
// ---------------------------------------------------------------------------
const VOCAB_CONFIG = {
  friction: { label: "Friction", category: "attention" },
  learned: { label: "Learned", category: "learning" },
  win: { label: "Win", category: "positive" },
  discuss: { label: "Discuss", category: "discussion" },
} as const;

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main(): Promise<void> {
  console.log("[seed] wiping all existing data...");
  const db = getDb();

  // Wipe in FK-safe order
  await db.delete(actionItems);
  await db.delete(flags);
  await db.delete(sessions);
  await db.delete(deviceFlowRequests);
  await db.delete(sprints);
  await db.delete(vocabularies);
  await db.delete(teamMembers);
  await db.delete(teams);
  await db.delete(users);
  console.log("[seed] database wiped.");

  await db.transaction(async (tx) => {
    // ── Users (multiple developers) ──
    const TEAM_MEMBERS = [
      { email: "demo@retroscope.dev", name: "Demo User", role: "admin" as const },
      { email: "maria.chen@retroscope.dev", name: "Maria Chen", role: "dev" as const },
      { email: "james.park@retroscope.dev", name: "James Park", role: "dev" as const },
      { email: "sofia.mueller@retroscope.dev", name: "Sofia Mueller", role: "facilitator" as const },
      { email: "alex.novak@retroscope.dev", name: "Alex Novak", role: "dev" as const },
      { email: "eriknovysedlak123@gmail.com", name: "Demo User", role: "admin" as const },
    ];

    const userIds: string[] = [];
    for (const m of TEAM_MEMBERS) {
      const [u] = await tx
        .insert(users)
        .values({
          googleSub: `quick-login-${m.email}`,
          email: m.email,
          name: m.name,
          avatarUrl: null,
        })
        .returning();
      if (!u) throw new Error(`failed to create user ${m.email}`);
      userIds.push(u.id);
    }
    console.log(`[seed] created ${userIds.length} users`);

    // ── Team ──
    const [team] = await tx
      .insert(teams)
      .values({
        name: "RetroScope Core",
        sprintCadenceDays: 14,
        anonymityLevel: "public",
      })
      .returning();
    if (!team) throw new Error("failed to create team");
    console.log(`[seed] created team: ${team.name}`);

    for (let i = 0; i < TEAM_MEMBERS.length; i++) {
      await tx.insert(teamMembers).values({
        teamId: team.id,
        userId: userIds[i]!,
        role: TEAM_MEMBERS[i]!.role,
      });
    }

    const [vocab] = await tx
      .insert(vocabularies)
      .values({
        teamId: team.id,
        name: "Default",
        mode: "work-reflection",
        configJson: VOCAB_CONFIG,
      })
      .returning();
    if (vocab) {
      await tx
        .update(teams)
        .set({ vocabularyId: vocab.id })
        .where(eq(teams.id, team.id));
    }

    // ── Sprints ──
    const sprintDefs = buildSprintDates();
    const sprintIds: string[] = [];
    for (const def of sprintDefs) {
      const [s] = await tx
        .insert(sprints)
        .values({
          teamId: team.id,
          name: def.name,
          startsAt: new Date(def.start),
          endsAt: new Date(def.end),
          state: def.state,
        })
        .returning();
      if (!s) throw new Error("failed to create sprint");
      sprintIds.push(s.id);
    }
    console.log(`[seed] created ${sprintIds.length} sprints`);

    // ── Flags ──
    const flagIds: string[] = [];
    for (const seed of FLAG_SEEDS) {
      const def = sprintDefs[seed.sprint]!;
      const window = def.end - def.start;
      const timing = seed.timing ?? Math.random();
      // Add some jitter (+-2 hours) so same-timing flags don't stack exactly
      const jitter = (Math.random() - 0.5) * 4 * HOUR;
      const createdAt = new Date(
        Math.min(
          def.end - HOUR,
          Math.max(def.start + HOUR, def.start + timing * window + jitter),
        ),
      );

      const [f] = await tx
        .insert(flags)
        .values({
          sprintId: sprintIds[seed.sprint]!,
          teamId: team.id,
          authorId: userIds[flagIds.length % userIds.length]!,
          category: seed.category,
          label: seed.label,
          note: seed.note,
          psiPath: null,
          filePath: seed.file,
          gitBlobSha: null,
          lineStart: seed.lineStart ?? null,
          lineEnd: seed.lineEnd ?? null,
          createdAt,
        })
        .returning({ id: flags.id });
      if (!f) throw new Error("failed to insert flag");
      flagIds.push(f.id);
    }
    console.log(`[seed] inserted ${flagIds.length} flags`);

    // ── Action Items ──
    const now = Date.now();
    let count = 0;
    for (const seed of ACTION_SEEDS) {
      const targetFlagIds = seed.flagIdxs
        .map((i) => flagIds[i])
        .filter((x): x is string => typeof x === "string");

      const completedAt =
        seed.state === "completed" && seed.completedDaysAgo != null
          ? new Date(now - seed.completedDaysAgo * DAY)
          : null;

      await tx.insert(actionItems).values({
        sprintId: sprintIds[seed.sprint]!,
        teamId: team.id,
        title: seed.title,
        description: seed.description,
        state: seed.state,
        targetFlagIds,
        externalRef: seed.ref ?? null,
        completedAt,
      });
      count++;
    }
    console.log(`[seed] inserted ${count} action items`);
  });

  console.log("[seed] done! Team 'RetroScope Core' is ready with 5 sprints.");
}

main()
  .catch((err) => {
    console.error("[seed] FAILED:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
