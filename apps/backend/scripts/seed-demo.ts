// Demo seed data for RetroScope.
//
// Creates "Demo Team" with three sprints (two closed, one active), a realistic
// spread of flags across four categories and a handful of file paths, and a
// mix of completed/in-progress/open action items tied to those flags.
//
// Idempotent: re-running this script when "Demo Team" already exists is a
// no-op (logs and exits cleanly). Run: `pnpm --filter @retroscope/backend seed:demo`.
import { asc, eq, sql } from "drizzle-orm";
import { closeDb, getDb } from "../src/db/index.js";
import {
  actionItems,
  flags,
  sprints,
  teamMembers,
  teams,
  users,
  vocabularies,
} from "../src/db/schema.js";

const DEMO_TEAM_NAME = "Demo Team";

const DAY_MS = 24 * 60 * 60 * 1000;

const DEFAULT_VOCAB_CONFIG = {
  friction: { label: "Friction", category: "attention" },
  learned: { label: "Learned", category: "learning" },
  win: { label: "Win", category: "positive" },
  discuss: { label: "Discuss", category: "discussion" },
} as const;

type Category = "attention" | "learning" | "positive" | "discussion";

interface FlagSeed {
  sprintIdx: 0 | 1 | 2; // which sprint
  category: Category;
  label: string;
  note: string;
  filePath: string;
  lineStart?: number;
  lineEnd?: number;
}

// 5–8 plausible file paths reused across the seeds.
const FILES = {
  checkout: "src/billing/CheckoutService.kt",
  oauth: "src/auth/OAuthFlow.kt",
  dashboard: "src/ui/Dashboard.tsx",
  payment: "src/billing/PaymentService.kt",
  checkoutSpec: "src/billing/CheckoutSpec.kt",
  userRepo: "src/data/UserRepository.kt",
  retroBoard: "src/ui/RetroBoard.tsx",
  apiClient: "src/net/ApiClient.kt",
};

// 20–30 flags distributed across sprints and categories.
const FLAG_SEEDS: FlagSeed[] = [
  // ---- Sprint 1 (closed, 3 weeks ago) ----
  {
    sprintIdx: 0,
    category: "attention",
    label: "Friction",
    note: "PR review took 4 days, need process improvement",
    filePath: FILES.checkout,
    lineStart: 42,
    lineEnd: 58,
  },
  {
    sprintIdx: 0,
    category: "attention",
    label: "Friction",
    note: "Flaky test in CheckoutSpec keeps failing on Linux CI",
    filePath: FILES.checkoutSpec,
    lineStart: 112,
  },
  {
    sprintIdx: 0,
    category: "attention",
    label: "Friction",
    note: "Nested when-expression in PaymentService is unreadable",
    filePath: FILES.payment,
    lineStart: 88,
    lineEnd: 140,
  },
  {
    sprintIdx: 0,
    category: "positive",
    label: "Win",
    note: "Pairing session on auth refactor was super productive",
    filePath: FILES.oauth,
    lineStart: 30,
    lineEnd: 110,
  },
  {
    sprintIdx: 0,
    category: "learning",
    label: "Learned",
    note: "Finally understood our JWT rotation logic after reading the test",
    filePath: FILES.oauth,
    lineStart: 180,
  },
  {
    sprintIdx: 0,
    category: "discussion",
    label: "Discuss",
    note: "Should we split UserRepository into read/write halves?",
    filePath: FILES.userRepo,
    lineStart: 1,
    lineEnd: 220,
  },
  {
    sprintIdx: 0,
    category: "discussion",
    label: "Discuss",
    note: "Couldn't find docs for the new billing API, should we document ours?",
    filePath: FILES.apiClient,
  },
  {
    sprintIdx: 0,
    category: "attention",
    label: "Friction",
    note: "Dashboard loads 3 queries that could be batched",
    filePath: FILES.dashboard,
    lineStart: 120,
    lineEnd: 165,
  },

  // ---- Sprint 2 (closed, 2 weeks ago) ----
  {
    sprintIdx: 1,
    category: "attention",
    label: "Friction",
    note: "CheckoutSpec flaky test fired again on CI",
    filePath: FILES.checkoutSpec,
    lineStart: 112,
  },
  {
    sprintIdx: 1,
    category: "attention",
    label: "Friction",
    note: "Merge conflict on PaymentService — two people rewrote the same branch",
    filePath: FILES.payment,
    lineStart: 88,
    lineEnd: 140,
  },
  {
    sprintIdx: 1,
    category: "positive",
    label: "Win",
    note: "Shipped the billing refactor two days ahead of schedule",
    filePath: FILES.checkout,
  },
  {
    sprintIdx: 1,
    category: "positive",
    label: "Win",
    note: "Onboarding doc got praise from the new hire",
    filePath: FILES.oauth,
  },
  {
    sprintIdx: 1,
    category: "learning",
    label: "Learned",
    note: "Postgres partial indexes make our sprint query 10x faster",
    filePath: FILES.userRepo,
    lineStart: 65,
  },
  {
    sprintIdx: 1,
    category: "learning",
    label: "Learned",
    note: "React Suspense makes the retro board feel instant",
    filePath: FILES.retroBoard,
    lineStart: 44,
  },
  {
    sprintIdx: 1,
    category: "discussion",
    label: "Discuss",
    note: "Do we want feature flags for the new checkout flow?",
    filePath: FILES.checkout,
    lineStart: 200,
  },
  {
    sprintIdx: 1,
    category: "attention",
    label: "Friction",
    note: "ApiClient error handling is inconsistent between modules",
    filePath: FILES.apiClient,
    lineStart: 30,
    lineEnd: 90,
  },

  // ---- Sprint 3 (active, started last week) ----
  {
    sprintIdx: 2,
    category: "attention",
    label: "Friction",
    note: "CheckoutSpec is STILL flaky — retry logic didn't help enough",
    filePath: FILES.checkoutSpec,
    lineStart: 112,
  },
  {
    sprintIdx: 2,
    category: "attention",
    label: "Friction",
    note: "Dashboard renders twice on first load",
    filePath: FILES.dashboard,
    lineStart: 40,
    lineEnd: 90,
  },
  {
    sprintIdx: 2,
    category: "positive",
    label: "Win",
    note: "New billing docs saved an hour of onboarding for our partner integration",
    filePath: FILES.apiClient,
  },
  {
    sprintIdx: 2,
    category: "positive",
    label: "Win",
    note: "Refactored PaymentService — when-branch is now three small handlers",
    filePath: FILES.payment,
    lineStart: 88,
    lineEnd: 180,
  },
  {
    sprintIdx: 2,
    category: "learning",
    label: "Learned",
    note: "Turns out OAuthFlow needed a single mutex, not two — simpler model works",
    filePath: FILES.oauth,
    lineStart: 88,
  },
  {
    sprintIdx: 2,
    category: "discussion",
    label: "Discuss",
    note: "Should we adopt a stricter Kotlin style guide for nullability?",
    filePath: FILES.payment,
  },
  {
    sprintIdx: 2,
    category: "discussion",
    label: "Discuss",
    note: "Retro board needs real-time presence indicators — scope next sprint?",
    filePath: FILES.retroBoard,
  },
  {
    sprintIdx: 2,
    category: "attention",
    label: "Friction",
    note: "UserRepository test fixtures are huge and slow to maintain",
    filePath: FILES.userRepo,
    lineStart: 1,
    lineEnd: 220,
  },
  {
    sprintIdx: 2,
    category: "learning",
    label: "Learned",
    note: "React Query invalidation pattern finally clicked with the team",
    filePath: FILES.retroBoard,
    lineStart: 110,
  },
];

interface ActionItemSeed {
  sprintIdx: 0 | 1 | 2;
  title: string;
  description: string;
  state: "open" | "in_progress" | "completed";
  // Indexes into FLAG_SEEDS (post-insert we map them to UUIDs).
  targetFlagSeedIdx: number[];
  externalRef?: string | null;
  completedOffsetDays?: number; // days-ago the action was completed
}

const ACTION_SEEDS: ActionItemSeed[] = [
  // Sprint 1
  {
    sprintIdx: 0,
    title: "Add retry logic to flaky CheckoutSpec",
    description:
      "Wrap HTTP calls in the integration test with a 3-retry strategy to stop the CI failures.",
    state: "completed",
    targetFlagSeedIdx: [1],
    externalRef: "ENG-412",
    completedOffsetDays: 16,
  },
  {
    sprintIdx: 0,
    title: "Document billing API consumers",
    description:
      "Write a short README under docs/billing/ listing every consumer, their auth method, and expected SLAs.",
    state: "open",
    targetFlagSeedIdx: [6],
    externalRef: "ENG-415",
  },
  {
    sprintIdx: 0,
    title: "Refactor nested when in PaymentService.kt",
    description:
      "Break the 50-line when block at line 88 into per-payment-method handlers.",
    state: "completed",
    targetFlagSeedIdx: [2],
    externalRef: "ENG-417",
    completedOffsetDays: 9,
  },
  {
    sprintIdx: 0,
    title: "Batch dashboard queries",
    description:
      "Combine the three separate fetches on Dashboard load into a single batched request.",
    state: "in_progress",
    targetFlagSeedIdx: [7],
    externalRef: "ENG-420",
  },

  // Sprint 2
  {
    sprintIdx: 1,
    title: "Unify ApiClient error handling",
    description:
      "Introduce a single ApiError sealed class and route every network call through it.",
    state: "in_progress",
    targetFlagSeedIdx: [15],
    externalRef: "ENG-451",
  },
  {
    sprintIdx: 1,
    title: "Adopt feature flags for checkout flow",
    description:
      "Evaluate Unleash vs. LaunchDarkly for gating the new checkout path. Decision by end of Sprint 3.",
    state: "open",
    targetFlagSeedIdx: [14],
    externalRef: "ENG-455",
  },
  {
    sprintIdx: 1,
    title: "Rewrite CheckoutSpec with stable fixtures",
    description:
      "Retry logic was a band-aid; fix the underlying time-based flakiness.",
    state: "open",
    // Carry-over: targets the Sprint-1 flaky flag AND the Sprint-2 one.
    targetFlagSeedIdx: [1, 8],
    externalRef: "ENG-462",
  },
  {
    sprintIdx: 1,
    title: "Roll out partial-index optimisation",
    description:
      "Apply the 10x-faster partial-index approach to the top-5 sprint queries.",
    state: "completed",
    targetFlagSeedIdx: [12],
    externalRef: "ENG-463",
    completedOffsetDays: 5,
  },

  // Sprint 3 (active)
  {
    sprintIdx: 2,
    title: "Kill the double-render on Dashboard",
    description:
      "Profile the render tree and eliminate the duplicate effect triggering on mount.",
    state: "in_progress",
    targetFlagSeedIdx: [17],
    externalRef: "ENG-501",
  },
  {
    sprintIdx: 2,
    title: "Shrink UserRepository test fixtures",
    description: "Generate fixtures lazily; aim for <100ms per test.",
    state: "open",
    targetFlagSeedIdx: [23],
  },
  {
    sprintIdx: 2,
    title: "Draft a Kotlin nullability style guide",
    description:
      "Spike: 1-page RFC covering when to use ?, !!, lateinit, and requireNotNull.",
    state: "open",
    targetFlagSeedIdx: [21],
  },
];

async function hasDemoTeam(): Promise<boolean> {
  const db = getDb();
  const rows = await db
    .select({ id: teams.id })
    .from(teams)
    .where(eq(teams.name, DEMO_TEAM_NAME))
    .limit(1);
  return rows.length > 0;
}

async function main(): Promise<void> {
  console.log("[seed] starting demo seed...");

  if (await hasDemoTeam()) {
    console.log(
      `[seed] a team named "${DEMO_TEAM_NAME}" already exists; nothing to do.`,
    );
    return;
  }

  const db = getDb();

  await db.transaction(async (tx) => {
    // -------- user --------
    const existingUsers = await tx
      .select()
      .from(users)
      .orderBy(asc(users.createdAt))
      .limit(1);

    let adminUserId: string;
    if (existingUsers.length > 0) {
      adminUserId = existingUsers[0]!.id;
      console.log(
        `[seed] reusing existing user ${existingUsers[0]!.email} as team admin`,
      );
    } else {
      const [u] = await tx
        .insert(users)
        .values({
          googleSub: `demo-seed-${Date.now()}`,
          email: "demo@retroscope.dev",
          name: "Demo Admin",
          avatarUrl: null,
        })
        .returning();
      if (!u) throw new Error("failed to create demo user");
      adminUserId = u.id;
      console.log(`[seed] created demo user ${u.email}`);
    }

    // -------- team + vocab --------
    const [team] = await tx
      .insert(teams)
      .values({
        name: DEMO_TEAM_NAME,
        sprintCadenceDays: 14,
        anonymityLevel: "public",
      })
      .returning();
    if (!team) throw new Error("failed to create demo team");
    console.log(`[seed] created team "${team.name}" (${team.id})`);

    await tx.insert(teamMembers).values({
      teamId: team.id,
      userId: adminUserId,
      role: "admin",
    });
    console.log("[seed]   + admin membership");

    const [vocab] = await tx
      .insert(vocabularies)
      .values({
        teamId: team.id,
        name: "Default",
        mode: "work-reflection",
        configJson: DEFAULT_VOCAB_CONFIG,
      })
      .returning();
    if (vocab) {
      await tx
        .update(teams)
        .set({ vocabularyId: vocab.id })
        .where(eq(teams.id, team.id));
      console.log("[seed]   + default vocabulary");
    }

    // -------- sprints --------
    const now = Date.now();
    // Sprint 1: closed, ran 3 weeks ago for 1 week
    const s1Start = new Date(now - 21 * DAY_MS);
    const s1End = new Date(now - 14 * DAY_MS);
    // Sprint 2: closed, ran 2 weeks ago for 1 week
    const s2Start = new Date(now - 14 * DAY_MS);
    const s2End = new Date(now - 7 * DAY_MS);
    // Sprint 3: active, started last week, ends next week
    const s3Start = new Date(now - 7 * DAY_MS);
    const s3End = new Date(now + 7 * DAY_MS);

    const [sprint1] = await tx
      .insert(sprints)
      .values({
        teamId: team.id,
        name: "Sprint 1",
        startsAt: s1Start,
        endsAt: s1End,
        state: "closed",
      })
      .returning();
    const [sprint2] = await tx
      .insert(sprints)
      .values({
        teamId: team.id,
        name: "Sprint 2",
        startsAt: s2Start,
        endsAt: s2End,
        state: "closed",
      })
      .returning();
    const [sprint3] = await tx
      .insert(sprints)
      .values({
        teamId: team.id,
        name: "Sprint 3",
        startsAt: s3Start,
        endsAt: s3End,
        state: "active",
      })
      .returning();
    if (!sprint1 || !sprint2 || !sprint3) {
      throw new Error("failed to create sprints");
    }
    const sprintIds = [sprint1.id, sprint2.id, sprint3.id] as const;
    console.log(`[seed] created 3 sprints`);

    // -------- flags --------
    const insertedFlagIds: string[] = [];
    for (const seed of FLAG_SEEDS) {
      // Spread flag createdAt across the sprint window so they don't all
      // share the same timestamp — makes the sprint timeline look alive.
      const sprintStarts = [s1Start, s2Start, s3Start][seed.sprintIdx]!;
      const sprintEnds = [s1End, s2End, s3End][seed.sprintIdx]!;
      const windowMs = sprintEnds.getTime() - sprintStarts.getTime();
      const createdAt = new Date(
        sprintStarts.getTime() + Math.random() * windowMs,
      );
      const [inserted] = await tx
        .insert(flags)
        .values({
          sprintId: sprintIds[seed.sprintIdx],
          teamId: team.id,
          authorId: adminUserId,
          category: seed.category,
          label: seed.label,
          note: seed.note,
          psiPath: null,
          filePath: seed.filePath,
          gitBlobSha: null,
          lineStart: seed.lineStart ?? null,
          lineEnd: seed.lineEnd ?? null,
          createdAt,
        })
        .returning({ id: flags.id });
      if (!inserted) throw new Error("failed to insert flag");
      insertedFlagIds.push(inserted.id);
    }
    console.log(`[seed] inserted ${insertedFlagIds.length} flags`);

    // -------- action items --------
    let actionCount = 0;
    for (const seed of ACTION_SEEDS) {
      const targetFlagIds = seed.targetFlagSeedIdx
        .map((i) => insertedFlagIds[i])
        .filter((x): x is string => typeof x === "string");
      const completedAt =
        seed.state === "completed" && seed.completedOffsetDays !== undefined
          ? new Date(now - seed.completedOffsetDays * DAY_MS)
          : null;
      await tx.insert(actionItems).values({
        sprintId: sprintIds[seed.sprintIdx],
        teamId: team.id,
        title: seed.title,
        description: seed.description,
        state: seed.state,
        // Drizzle serializes a plain string[] into a pg text[] literal
        // automatically for .array() columns — passing an sql`...::uuid[]`
        // wrapper inlines the JS array as a comma-joined scalar which
        // Postgres then rejects ("malformed array literal").
        targetFlagIds: targetFlagIds,
        externalRef: seed.externalRef ?? null,
        completedAt,
      });
      actionCount++;
    }
    console.log(`[seed] inserted ${actionCount} action items`);
  });

  console.log(`[seed] done. Team "${DEMO_TEAM_NAME}" is ready.`);
}

main()
  .catch((err) => {
    console.error("[seed] FAILED:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
