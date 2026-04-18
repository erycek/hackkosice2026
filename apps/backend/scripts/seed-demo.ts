/**
 * Demo seed for RetroScope.
 *
 * DESTRUCTIVE: Wipes ALL existing data and re-seeds from scratch.
 *
 * Uses feeling-based vocabulary. Notes are written the way a real developer
 * would type them — short, honest, sometimes frustrated, sometimes excited.
 *
 * Run: pnpm --filter backend seed:demo
 */
import { eq } from "drizzle-orm";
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
// Realistic file paths — an e-commerce platform in Kotlin + React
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
// Team members
// ---------------------------------------------------------------------------
const TEAM_MEMBERS = [
  { email: "demo@retroscope.dev", name: "Demo User", role: "admin" as const },
  { email: "maria.chen@retroscope.dev", name: "Maria Chen", role: "dev" as const },
  { email: "james.park@retroscope.dev", name: "James Park", role: "dev" as const },
  { email: "sofia.mueller@retroscope.dev", name: "Sofia Mueller", role: "facilitator" as const },
  { email: "alex.novak@retroscope.dev", name: "Alex Novak", role: "dev" as const },
  { email: "eriknovysedlak123@gmail.com", name: "Demo User", role: "admin" as const },
];

// ---------------------------------------------------------------------------
// Sprint definitions: 4 closed + 1 active, each 2 weeks
// ---------------------------------------------------------------------------
function buildSprintDates() {
  const now = Date.now();
  return [
    { name: "Sprint 23 — Billing V2", start: now - 56 * DAY, end: now - 42 * DAY, state: "closed" as const },
    { name: "Sprint 24 — Auth & Security", start: now - 42 * DAY, end: now - 28 * DAY, state: "closed" as const },
    { name: "Sprint 25 — Performance", start: now - 28 * DAY, end: now - 14 * DAY, state: "closed" as const },
    { name: "Sprint 26 — Notifications", start: now - 14 * DAY, end: now, state: "closed" as const },
    { name: "Sprint 27 — Release Prep", start: now - 3 * DAY, end: now + 11 * DAY, state: "active" as const },
  ];
}

// ---------------------------------------------------------------------------
// Feeling-based vocabulary config
// ---------------------------------------------------------------------------
const VOCAB_CONFIG = {
  frustrated: { label: "Frustrated", category: "attention" },
  curious: { label: "Curious", category: "learning" },
  proud: { label: "Proud", category: "positive" },
  confused: { label: "Confused", category: "discussion" },
} as const;

// ---------------------------------------------------------------------------
// Flag seeds — feeling-based labels, notes written like real people
// ---------------------------------------------------------------------------
interface FlagSeed {
  sprint: number;
  category: Category;
  label: string;
  note: string;
  file: string;
  lineStart?: number;
  lineEnd?: number;
  timing?: number;
}

const FLAG_SEEDS: FlagSeed[] = [
  // ── Sprint 1: Billing V2 ─────────────────────────────────────────────
  { sprint: 0, category: "attention", label: "Frustrated", note: "I've been staring at this 200-line when-block for two days. Every time I touch it something else breaks. We need to break this up.", file: F.checkoutSvc, lineStart: 88, lineEnd: 290, timing: 0.1 },
  { sprint: 0, category: "attention", label: "Frustrated", note: "The Stripe timeout is 30 seconds?? Customers are literally watching a spinner for half a minute on slow cards. This can't ship like this.", file: F.paymentGw, lineStart: 42, lineEnd: 45, timing: 0.2 },
  { sprint: 0, category: "attention", label: "Frustrated", note: "This test has failed 3 times today. I'm mass-retrying CI just to get my PR merged. Wasting everyone's time.", file: F.checkoutTest, lineStart: 112, timing: 0.3 },
  { sprint: 0, category: "attention", label: "Frustrated", note: "QA found a 1-cent rounding error in the cart. Embarrassing. We're doing floating point math on money amounts.", file: F.cartWidget, lineStart: 67, lineEnd: 85, timing: 0.5 },
  { sprint: 0, category: "positive", label: "Proud", note: "Maria and I paired on the payment gateway refactor and knocked it out in one afternoon. Best pairing session I've had in months.", file: F.paymentGw, lineStart: 1, timing: 0.4 },
  { sprint: 0, category: "positive", label: "Proud", note: "Got amazing feedback from beta users on the new checkout flow! They said it feels way more trustworthy now.", file: F.checkoutForm, timing: 0.6 },
  { sprint: 0, category: "learning", label: "Curious", note: "Just discovered Stripe idempotency keys. We could have avoided the double-charge incident last month if we'd known about these earlier.", file: F.paymentGw, lineStart: 100, timing: 0.5 },
  { sprint: 0, category: "learning", label: "Curious", note: "Sealed interfaces in Kotlin are way cleaner than sealed classes for our use case. Wish I'd known this when we started the billing module.", file: F.checkoutSvc, lineStart: 15, lineEnd: 40, timing: 0.7 },
  { sprint: 0, category: "discussion", label: "Confused", note: "Is CheckoutService doing too much? It handles validation, payment, receipt emails, and inventory updates. Should we split it?", file: F.checkoutSvc, timing: 0.3 },
  { sprint: 0, category: "discussion", label: "Confused", note: "If the user closes the tab mid-checkout, their cart is gone. Should we persist cart state server-side? What's the privacy implication?", file: F.cartWidget, timing: 0.8 },

  // ── Sprint 2: Auth & Security ─────────────────────────────────────────
  { sprint: 1, category: "attention", label: "Frustrated", note: "Two browser tabs open and they keep invalidating each other's JWT. Users are getting logged out randomly. Really bad UX.", file: F.authService, lineStart: 78, lineEnd: 120, timing: 0.15 },
  { sprint: 1, category: "attention", label: "Frustrated", note: "Found out we're logging the full request body on 401 errors. That includes passwords and tokens. This has been in prod for weeks.", file: F.authMiddleware, lineStart: 45, lineEnd: 52, timing: 0.2 },
  { sprint: 1, category: "attention", label: "Frustrated", note: "The checkout flaky test is STILL failing. The retry logic we added last sprint was just a band-aid. I'm losing faith in our test suite.", file: F.checkoutTest, lineStart: 112, timing: 0.4 },
  { sprint: 1, category: "attention", label: "Frustrated", note: "Loading the team members page does one database query PER user. With 50 people that's 50 queries. Page takes 4 seconds.", file: F.userRepo, lineStart: 88, lineEnd: 95, timing: 0.6 },
  { sprint: 1, category: "positive", label: "Proud", note: "The device flow for our CLI tool works beautifully. Showed it to the product team and they were genuinely impressed.", file: F.authService, lineStart: 200, timing: 0.3 },
  { sprint: 1, category: "positive", label: "Proud", note: "We passed the security audit with zero critical findings! All that work on input validation paid off.", file: F.authMiddleware, timing: 0.7 },
  { sprint: 1, category: "learning", label: "Curious", note: "Moved token validation to Redis and it's 50x faster than Postgres. Should we move more hot-path reads to Redis?", file: F.cacheLayer, lineStart: 30, timing: 0.5 },
  { sprint: 1, category: "learning", label: "Curious", note: "TIL the SameSite cookie attribute completely eliminates our CSRF concerns. We've been overcomplicating this with custom tokens.", file: F.authMiddleware, lineStart: 10, timing: 0.6 },
  { sprint: 1, category: "discussion", label: "Confused", note: "James mentioned PASETO as a JWT alternative. Simpler model, fewer footguns. Worth investigating or just shiny-object syndrome?", file: F.authService, timing: 0.8 },

  // ── Sprint 3: Performance ─────────────────────────────────────────────
  { sprint: 2, category: "attention", label: "Frustrated", note: "Full reindex takes 45 minutes. We literally can't deploy during business hours because it blocks the pipeline. This is not sustainable.", file: F.searchIndex, lineStart: 1, lineEnd: 180, timing: 0.1 },
  { sprint: 2, category: "attention", label: "Frustrated", note: "The dashboard fires 6 API calls on mount. You can visually see each section pop in one by one. Users think it's broken.", file: F.dashboard, lineStart: 25, lineEnd: 80, timing: 0.2 },
  { sprint: 2, category: "attention", label: "Frustrated", note: "Cache grows without bound. Staging OOMed last night because nobody implemented eviction. We just keep adding things to the cache.", file: F.cacheLayer, lineStart: 55, lineEnd: 70, timing: 0.4 },
  { sprint: 2, category: "attention", label: "Frustrated", note: "This query does a full table scan on 2M rows. We're missing a basic index. How did this get to prod?", file: F.orderRepo, lineStart: 42, timing: 0.5 },
  { sprint: 2, category: "positive", label: "Proud", note: "Added partial indexes and our slowest queries went from 800ms to 80ms. That's a 10x improvement with one migration.", file: F.orderRepo, lineStart: 10, timing: 0.6 },
  { sprint: 2, category: "positive", label: "Proud", note: "Incremental reindex is working! Went from 45 minutes to 90 seconds. Deploys are no longer blocked. This feels like a huge win.", file: F.searchIndex, lineStart: 150, timing: 0.7 },
  { sprint: 2, category: "learning", label: "Curious", note: "React Suspense actually fixed the loading jank without reducing API calls. The problem was perceived performance, not actual performance.", file: F.dashboard, lineStart: 1, timing: 0.5 },
  { sprint: 2, category: "learning", label: "Curious", note: "Spent an hour with EXPLAIN ANALYZE and found 3 more missing indexes. This tool should be part of our PR review checklist.", file: F.dbMigration, timing: 0.6 },
  { sprint: 2, category: "discussion", label: "Confused", note: "We picked Redis for caching but nobody documented why. Should we have a decision record for infra choices?", file: F.cacheLayer, timing: 0.3 },
  { sprint: 2, category: "discussion", label: "Confused", note: "Do we actually need APM tooling right now or are we optimizing prematurely? We have 200 users, not 200k.", file: F.ciPipeline, timing: 0.8 },

  // ── Sprint 4: Notifications ───────────────────────────────────────────
  { sprint: 3, category: "attention", label: "Frustrated", note: "A customer got the same order confirmation email 4 times. Webhook retries + no idempotency = duplicate everything.", file: F.notifService, lineStart: 30, lineEnd: 75, timing: 0.1 },
  { sprint: 3, category: "attention", label: "Frustrated", note: "ProductPage renders 4 times when you navigate to it. React DevTools shows the price formatter gets recreated every render.", file: F.productPage, lineStart: 18, lineEnd: 45, timing: 0.3 },
  { sprint: 3, category: "attention", label: "Frustrated", note: "WebSocket just silently drops messages when it can't parse them. No error, no log, nothing. Spent 2 hours debugging a 'missing update'.", file: F.wsHandler, lineStart: 55, lineEnd: 80, timing: 0.5 },
  { sprint: 3, category: "attention", label: "Frustrated", note: "CI is 22 minutes. I go make coffee, come back, and it's still running. We need to parallelize this or people will stop running it.", file: F.ciPipeline, lineStart: 1, timing: 0.6 },
  { sprint: 3, category: "positive", label: "Proud", note: "The new email templates are beautiful. Marketing actually thanked us — that never happens.", file: F.notifService, timing: 0.4 },
  { sprint: 3, category: "positive", label: "Proud", note: "Remember the 1-cent rounding bug from Sprint 23? Zero reports since we switched to BigDecimal. That's 6 weeks clean.", file: F.cartWidget, lineStart: 67, timing: 0.5 },
  { sprint: 3, category: "positive", label: "Proud", note: "User profile page loads in under 200ms now. Before the caching work it was 3+ seconds. Users are noticing — NPS went up.", file: F.userProfile, timing: 0.7 },
  { sprint: 3, category: "learning", label: "Curious", note: "Looked into the transactional outbox pattern for notifications. It's more work upfront but guarantees exactly-once delivery. Worth it?", file: F.notifService, lineStart: 90, timing: 0.6 },
  { sprint: 3, category: "learning", label: "Curious", note: "GitHub Actions matrix builds can run our 3 test suites in parallel. Could cut CI from 22min to ~8min without changing any tests.", file: F.ciPipeline, timing: 0.7 },
  { sprint: 3, category: "discussion", label: "Confused", note: "Notifications are getting complex. Do we extract a microservice or keep it in the monolith? I've heard horror stories both ways.", file: F.notifService, timing: 0.8 },
  { sprint: 3, category: "discussion", label: "Confused", note: "apiClient is a mess — some methods throw, some return null, some use Result. We have 3 different error patterns. Which one wins?", file: F.apiClient, timing: 0.9 },

  // ── Sprint 5: Release Prep (active) ───────────────────────────────────
  { sprint: 4, category: "attention", label: "Frustrated", note: "Found out in staging that OrderModel accepts negative quantities. A customer could order -5 items and get credited. Yikes.", file: F.orderModel, lineStart: 22, lineEnd: 35, timing: 0.1 },
  { sprint: 4, category: "attention", label: "Frustrated", note: "We talked about standardizing apiClient error handling last sprint but nobody picked it up. It's still 3 different patterns.", file: F.apiClient, lineStart: 10, lineEnd: 90, timing: 0.2 },
  { sprint: 4, category: "attention", label: "Frustrated", note: "The V042 migration has no rollback. If this breaks in prod we're doing a manual fix at 2am. Can't ship like this.", file: F.dbMigration, timing: 0.3 },
  { sprint: 4, category: "positive", label: "Proud", note: "CI is down to 8 minutes! The matrix parallelization worked perfectly. Team morale around deploys has completely changed.", file: F.ciPipeline, timing: 0.4 },
  { sprint: 4, category: "positive", label: "Proud", note: "Zero duplicate emails since we added idempotency keys. The outbox pattern was the right call — Sofia was right about this one.", file: F.notifService, lineStart: 30, timing: 0.5 },
  { sprint: 4, category: "learning", label: "Curious", note: "Flyway has a built-in mechanism for rollback scripts. We could add them retroactively to all existing migrations. Game changer.", file: F.dbMigration, timing: 0.6 },
  { sprint: 4, category: "discussion", label: "Confused", note: "We're about to launch but we have no runbook, no alerting, and no on-call rotation. Who gets paged when something breaks at 3am?", file: F.ciPipeline, timing: 0.4 },
  { sprint: 4, category: "discussion", label: "Confused", note: "PagerDuty or Opsgenie? James prefers PagerDuty, Alex prefers Opsgenie. We need to just pick one and move on.", file: F.wsHandler, timing: 0.7 },
];

// ---------------------------------------------------------------------------
// Action item seeds — team-process focused, realistic language
// ---------------------------------------------------------------------------
interface ActionSeed {
  sprint: number;
  title: string;
  description: string;
  state: ActionState;
  flagIdxs: number[];
  ref?: string;
  completedDaysAgo?: number;
}

const ACTION_SEEDS: ActionSeed[] = [
  // Sprint 1 retro
  { sprint: 0, title: "Improve code review turnaround time", description: "Reviews should happen within 24 hours. Set up Slack reminders for stale PRs. James will own the automation.", state: "completed", flagIdxs: [0], ref: "ENG-301", completedDaysAgo: 40 },
  { sprint: 0, title: "Document team coding conventions", description: "One-page style guide: naming, error handling, PR checklist. Sofia volunteered to draft it.", state: "completed", flagIdxs: [1], ref: "ENG-302", completedDaysAgo: 38 },
  { sprint: 0, title: "Reduce flaky test rate below 5%", description: "Track flaky tests weekly. Top 3 offenders get fixed each sprint until we're under 5%.", state: "in_progress", flagIdxs: [2], ref: "ENG-303" },
  { sprint: 0, title: "Switch to a proper money library", description: "Evaluate dinero.js or BigDecimal. No more floating-point math on currency. Alex will spike this.", state: "completed", flagIdxs: [3], ref: "ENG-304", completedDaysAgo: 15 },

  // Sprint 2 retro
  { sprint: 1, title: "Communicate breaking API changes 48h in advance", description: "Post in #engineering-updates before any contract change ships. No exceptions.", state: "completed", flagIdxs: [10], ref: "ENG-320", completedDaysAgo: 30 },
  { sprint: 1, title: "Audit and fix production logging", description: "Remove PII from all error logs. Add structured context. Review log levels across services.", state: "completed", flagIdxs: [11], ref: "ENG-321", completedDaysAgo: 28 },
  { sprint: 1, title: "Fix flaky tests for real this time", description: "Carry-over. The retry wrapper was a band-aid. Root-cause the shared fixture issue.", state: "open", flagIdxs: [2, 12], ref: "ENG-303" },
  { sprint: 1, title: "Default to pairing on complex tasks", description: "Anything over 3 story points should be paired on. Track pairing hours for 2 sprints to see the impact.", state: "completed", flagIdxs: [13], ref: "ENG-325", completedDaysAgo: 25 },

  // Sprint 3 retro
  { sprint: 2, title: "Evaluate search alternatives", description: "Meilisearch vs Typesense vs staying on Elasticsearch. Write a 1-page decision doc with benchmarks.", state: "completed", flagIdxs: [19], ref: "ENG-340", completedDaysAgo: 18 },
  { sprint: 2, title: "Add skeleton loading to all data views", description: "Users think the app is broken when data loads sequentially. Skeleton states fix perceived performance.", state: "completed", flagIdxs: [20], ref: "ENG-341", completedDaysAgo: 16 },
  { sprint: 2, title: "Define a caching strategy", description: "Document TTLs, eviction policies, max memory. No more unbounded caches. Maria will own this.", state: "completed", flagIdxs: [21], ref: "ENG-342", completedDaysAgo: 20 },
  { sprint: 2, title: "Better estimation in sprint planning", description: "Use reference stories for sizing. Timebox estimation to 2 minutes per ticket. Try for 2 sprints.", state: "completed", flagIdxs: [22], ref: "ENG-343", completedDaysAgo: 17 },
  { sprint: 2, title: "Evaluate observability tooling", description: "Datadog vs Grafana Cloud vs open-source. Consider budget. Decision by end of next sprint.", state: "abandoned", flagIdxs: [28], ref: "ENG-345" },

  // Sprint 4 retro
  { sprint: 3, title: "Adopt idempotency for all async operations", description: "Start with notifications, then extend to payments. Use the outbox pattern Sofia researched.", state: "completed", flagIdxs: [29], ref: "ENG-360", completedDaysAgo: 5 },
  { sprint: 3, title: "Run monthly internal tech talks", description: "30 minutes, rotate speakers. Record for async viewers. First one: James on CI optimization.", state: "completed", flagIdxs: [30], ref: "ENG-361", completedDaysAgo: 8 },
  { sprint: 3, title: "Standardize error handling across apiClient", description: "Pick one pattern (Result type recommended). Refactor the top 5 most-used methods first.", state: "in_progress", flagIdxs: [31], ref: "ENG-362" },
  { sprint: 3, title: "Get CI under 10 minutes", description: "Matrix builds for test parallelization. Cache node_modules and Gradle dependencies.", state: "completed", flagIdxs: [32], ref: "ENG-363", completedDaysAgo: 3 },
  { sprint: 3, title: "Agree on a single API error format", description: "Adopt RFC 7807 problem details. Write a shared error handler. No more inconsistency.", state: "open", flagIdxs: [39], ref: "ENG-365" },

  // Sprint 5 (active — these are created during the current retro)
  { sprint: 4, title: "Add domain-level input validation", description: "Models should reject invalid state (negative quantities, empty names). Don't rely on controller validation alone.", state: "in_progress", flagIdxs: [40], ref: "ENG-380" },
  { sprint: 4, title: "Standardize apiClient errors (carry-over)", description: "Third sprint in a row. Just pick Result<T, ApiError> and start with checkout + auth. No more discussion.", state: "open", flagIdxs: [39, 41], ref: "ENG-365" },
  { sprint: 4, title: "Write rollback procedures for every migration", description: "Every schema change needs a tested rollback. Add it to the deploy checklist. Non-negotiable for launch.", state: "open", flagIdxs: [42], ref: "ENG-382" },
  { sprint: 4, title: "Set up on-call rotation before launch", description: "Pick PagerDuty or Opsgenie (just pick one). Define escalation rules. Write runbooks for top 5 failure modes.", state: "open", flagIdxs: [46], ref: "ENG-385" },
];

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main(): Promise<void> {
  console.log("[seed] wiping all existing data...");
  const db = getDb();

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
    // ── Users ──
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

    // ── Vocabulary (feeling-based) ──
    const [vocab] = await tx
      .insert(vocabularies)
      .values({
        teamId: team.id,
        name: "Feeling-based",
        mode: "feeling-based",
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

  console.log("[seed] done! Team 'RetroScope Core' is ready with feeling-based vocabulary.");
}

main()
  .catch((err) => {
    console.error("[seed] FAILED:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
