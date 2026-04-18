import { useState, useMemo, useEffect } from "react";
import { useTeamStore } from "@/stores/team-store";
import {
  useUpdateVocabulary,
  useVocabulary,
} from "@/hooks/use-team";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  FlagCategory,
  VocabularyConfigEntry,
  VocabularyMode,
} from "@retroscope/protocol";
import { FlagCategoryValues } from "@retroscope/protocol";
import { CATEGORY_META } from "@/components/flags/flag-category-icon";
import { cn } from "@/lib/cn";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";

type ConfigMap = Record<string, VocabularyConfigEntry>;

// Contextual example notes per label key or label text, so every preview card
// shows a unique, realistic example instead of a generic placeholder.
const EXAMPLE_NOTES: Record<string, string> = {
  // ── work-reflection ──
  blocker: "Deployment pipeline blocked for 3 hours — missing env variable in staging.",
  "tech-debt": "PaymentService has a 200-line when-block that nobody dares touch.",
  flaky: "CheckoutServiceTest.shouldHandleConcurrentOrders fails ~20% of CI runs.",
  til: "Learned that Kotlin sealed interfaces are cleaner than sealed classes for our case.",
  aha: "Realized the N+1 query was causing the 4-second page load on team members.",
  shipped: "Billing V2 went live two days early — zero rollback incidents.",
  kudos: "Maria's pairing session on the auth refactor saved us a full sprint.",
  "open-question": "Should we split CheckoutService into smaller strategy classes?",
  "worth-discussing": "Do we want feature flags for the new checkout flow or ship directly?",
  // ── feeling-based ──
  frustrated: "Spent half a day debugging a CSS issue that turned out to be a caching bug.",
  overwhelmed: "Three PRs to review, a production incident, and sprint planning all before lunch.",
  stuck: "Can't figure out why the WebSocket reconnection drops messages after 30 seconds.",
  curious: "How does the new React compiler handle our memo patterns? Worth a spike.",
  inspired: "The search team's incremental indexer approach could work for our flag resolver too.",
  proud: "Our error rate dropped from 2.1% to 0.3% after the auth hardening sprint.",
  grateful: "Huge thanks to the infra team for the zero-downtime migration tooling.",
  energized: "The demo went so well that stakeholders approved the next phase immediately.",
  confused: "The retry logic in ApiClient has three different strategies — which one is canonical?",
  wondering: "What would happen if we moved session storage from Postgres to Redis entirely?",
  // ── minimal (emoji) ──
  alert: "Timeout errors spiking on the payment gateway — needs immediate attention.",
  bulb: "Discovered that partial Postgres indexes make our top queries 10x faster.",
  sparkle: "New onboarding flow reduced time-to-first-flag from 5 minutes to 30 seconds.",
  question: "Are we over-engineering the cache layer for a problem we don't have yet?",
  // ── sprint-health ──
  risk: "Migration V042 has no rollback script — risky for the production deploy Friday.",
  debt: "Test fixtures in UserRepository are 800 lines and take 4 seconds to set up.",
  slowdown: "CI pipeline takes 22 minutes — developers context-switch while waiting.",
  pattern: "Every service that uses idempotency keys has zero duplicate-processing bugs.",
  technique: "Using React.lazy + Suspense eliminated visible loading jank on dashboard.",
  win: "Search reindex time dropped from 45 minutes to 90 seconds with incremental mode.",
  milestone: "Passed the security audit with zero critical findings.",
  delivered: "All 8 action items from last sprint's retro are either done or in progress.",
  "needs-decision": "PagerDuty vs Opsgenie for post-launch monitoring — need to decide by Friday.",
  tradeoff: "Batching API calls reduces requests but adds complexity to error handling.",
  research: "Evaluate PASETO as a JWT replacement — simpler model, fewer cryptographic footguns.",
};

// Fallback examples per category for custom/unknown labels.
const CATEGORY_EXAMPLES: Record<FlagCategory, string[]> = {
  attention: [
    "This code path has caused three incidents in the last two sprints.",
    "Test coverage is 12% — one wrong change could break production silently.",
    "Error handling is inconsistent across all API client methods.",
  ],
  learning: [
    "Discovered a pattern that could simplify our entire event pipeline.",
    "Finally understood why the token refresh was racing between tabs.",
    "The team workshop on observability changed how I think about logging.",
  ],
  positive: [
    "Refactored the payment handler from 200 lines to three clean strategy classes.",
    "User feedback on the new UI has been overwhelmingly positive.",
    "Pair programming session resolved a week-old blocker in one afternoon.",
  ],
  discussion: [
    "Should we adopt a monorepo or keep separate repos for each service?",
    "The current error budget policy might be too aggressive for our stage.",
    "How do we handle backwards compatibility when the API contract changes?",
  ],
};

const EXAMPLE_FILES: Record<FlagCategory, string[]> = {
  attention: [
    "src/billing/CheckoutService.kt:88",
    "test/billing/CheckoutServiceTest.kt:112",
    "src/auth/AuthMiddleware.kt:45",
    ".github/workflows/ci.yml:1",
  ],
  learning: [
    "src/auth/OAuthFlow.kt:180",
    "src/infra/CacheLayer.kt:30",
    "src/ui/pages/Dashboard.tsx:25",
    "src/data/OrderRepository.kt:10",
  ],
  positive: [
    "src/billing/PaymentGateway.kt:1",
    "src/ui/pages/CheckoutForm.tsx:1",
    "src/search/SearchIndexer.kt:150",
    "src/user/UserProfile.kt:1",
  ],
  discussion: [
    "src/billing/CheckoutService.kt:200",
    "src/ui/components/CartWidget.tsx:1",
    "src/notification/NotificationService.kt:30",
    "src/net/ApiClient.kt:10",
  ],
};

function getExampleFilePath(label: string, category: FlagCategory): string {
  const files = EXAMPLE_FILES[category];
  const hash = Array.from(label).reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return files[hash % files.length]!;
}

function getExampleNote(label: string, category: FlagCategory): string {
  // Normalize: try the label as-is (lowercased), then try common slug forms.
  const key = label.toLowerCase().replace(/\s+/g, "-");
  if (EXAMPLE_NOTES[key]) return EXAMPLE_NOTES[key];

  // Try exact label match
  for (const [k, v] of Object.entries(EXAMPLE_NOTES)) {
    if (k.toLowerCase() === key || EXAMPLE_NOTES[label]) return v;
  }
  if (EXAMPLE_NOTES[label]) return EXAMPLE_NOTES[label];

  // Fallback: pick a category example based on a hash of the label for stability
  const examples = CATEGORY_EXAMPLES[category];
  const hash = Array.from(label).reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return examples[hash % examples.length]!;
}

const PRESETS: Record<
  Exclude<VocabularyMode, "custom">,
  { name: string; description: string; entries: [string, VocabularyConfigEntry][] }
> = {
  "work-reflection": {
    name: "Work reflection",
    description: "Professional, project-focused language.",
    entries: [
      ["blocker", { label: "Blocker", category: "attention" }],
      ["til", { label: "TIL", category: "learning" }],
      ["shipped", { label: "Shipped", category: "positive" }],
      ["open-question", { label: "Open question", category: "discussion" }],
    ],
  },
  "feeling-based": {
    name: "Feeling-based",
    description: "Emotion-first labels for a human retro.",
    entries: [
      ["frustrated", { label: "Frustrated", category: "attention" }],
      ["curious", { label: "Curious", category: "learning" }],
      ["proud", { label: "Proud", category: "positive" }],
      ["confused", { label: "Confused", category: "discussion" }],
    ],
  },
  minimal: {
    name: "Minimal",
    description: "Emoji-only. Zero reading cost.",
    entries: [
      ["alert", { label: "🚨", category: "attention" }],
      ["bulb", { label: "💡", category: "learning" }],
      ["sparkle", { label: "✨", category: "positive" }],
      ["question", { label: "❓", category: "discussion" }],
    ],
  },
  "sprint-health": {
    name: "Sprint health",
    description: "Metric-focused, outcome-oriented.",
    entries: [
      ["risk", { label: "Risk", category: "attention" }],
      ["pattern", { label: "Pattern", category: "learning" }],
      ["win", { label: "Win", category: "positive" }],
      ["needs-decision", { label: "Needs decision", category: "discussion" }],
    ],
  },
};

export function AdminVocabulary() {
  const teamId = useTeamStore((s) => s.currentTeamId);
  const { data } = useVocabulary(teamId);
  const updateVocab = useUpdateVocabulary();

  const [mode, setMode] = useState<VocabularyMode>(
    data?.vocabulary?.mode ?? "work-reflection",
  );
  const [name, setName] = useState(data?.vocabulary?.name ?? "Team vocabulary");
  const [config, setConfig] = useState<ConfigMap>(
    (data?.vocabulary?.config_json as ConfigMap | undefined) ??
      Object.fromEntries(PRESETS["work-reflection"].entries),
  );

  useEffect(() => {
    if (data?.vocabulary) {
      setMode(data.vocabulary.mode);
      setName(data.vocabulary.name);
      setConfig(data.vocabulary.config_json as ConfigMap);
    }
  }, [data]);

  function pickMode(m: VocabularyMode) {
    setMode(m);
    if (m !== "custom") {
      const preset = PRESETS[m];
      setName(preset.name);
      setConfig(Object.fromEntries(preset.entries));
    }
  }

  async function save() {
    if (!teamId) return;
    try {
      await updateVocab.mutateAsync({
        team_id: teamId,
        name,
        mode,
        config_json: config,
      });
      toast.success("Vocabulary saved");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const entries = useMemo(() => Object.entries(config), [config]);

  return (
    <div className="w-full space-y-6 p-6 lg:p-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Vocabulary</h1>
        <p className="text-sm text-muted-foreground">
          Pick the language your team uses — every label maps to one of four
          universal categories.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {(
          [
            "work-reflection",
            "feeling-based",
            "minimal",
            "sprint-health",
            "custom",
          ] as const
        ).map((m) => {
          const isCustom = m === "custom";
          const preset = isCustom ? null : PRESETS[m];
          const previewEntries = preset?.entries.slice(0, 3) ?? [];
          return (
            <button
              key={m}
              onClick={() => pickMode(m)}
              className={cn(
                "rounded-xl border p-4 text-left transition-all flex flex-col gap-3",
                mode === m
                  ? "border-primary bg-primary/10 shadow-sm"
                  : "border-border hover:bg-muted",
              )}
            >
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {m}
                </p>
                <p className="mt-1 font-semibold">
                  {isCustom ? "Custom" : preset!.name}
                </p>
                <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                  {isCustom
                    ? "Build your own labels from scratch."
                    : preset!.description}
                </p>
              </div>
              {!isCustom && previewEntries.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-auto">
                  {previewEntries.map(([key, entry]) => {
                    const meta = CATEGORY_META[entry.category];
                    return (
                      <span
                        key={key}
                        className={cn(
                          "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
                          meta.bg,
                          meta.color,
                          meta.border,
                        )}
                      >
                        {entry.label}
                      </span>
                    );
                  })}
                  {preset!.entries.length > 3 && (
                    <span className="inline-flex items-center rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      +{preset!.entries.length - 3}
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Live preview</CardTitle>
          <CardDescription>
            How flag cards look with this vocabulary — one example per label.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-2">
            {entries.map(([key, entry]) => {
              const meta = CATEGORY_META[entry.category];
              const Icon = meta.icon;
              const example = getExampleNote(entry.label, entry.category);
              const filePath = getExampleFilePath(entry.label, entry.category);
              return (
                <div
                  key={key}
                  className={cn(
                    "rounded-xl border border-border bg-card p-4 border-l-4",
                    meta.border,
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex h-6 w-6 items-center justify-center rounded-md",
                        meta.bg,
                        meta.color,
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <p className="font-semibold">{entry.label}</p>
                    <Badge
                      variant={entry.category as "attention"}
                      className="ml-auto text-[10px]"
                    >
                      {meta.label}
                    </Badge>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {example}
                  </p>
                  <p className="mt-1.5 text-xs text-muted-foreground/60 font-mono">
                    {filePath}
                  </p>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Configuration</CardTitle>
          <CardDescription>
            {mode === "custom"
              ? "Add your own labels, each mapped to a category."
              : "Previewing a preset — switch to Custom to edit."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="v-name">Name</Label>
            <Input
              id="v-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={mode !== "custom"}
            />
          </div>

          <div className="space-y-2">
            {entries.map(([key, entry]) => (
              <div
                key={key}
                className="grid grid-cols-[1fr,180px,auto] items-center gap-2"
              >
                <Input
                  value={entry.label}
                  disabled={mode !== "custom"}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      [key]: { ...entry, label: e.target.value },
                    }))
                  }
                />
                <Select
                  value={entry.category}
                  disabled={mode !== "custom"}
                  onValueChange={(v) =>
                    setConfig((c) => ({
                      ...c,
                      [key]: { ...entry, category: v as FlagCategory },
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FlagCategoryValues.map((c) => (
                      <SelectItem key={c} value={c}>
                        {CATEGORY_META[c].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={mode !== "custom"}
                  onClick={() =>
                    setConfig((c) => {
                      const copy = { ...c };
                      delete copy[key];
                      return copy;
                    })
                  }
                >
                  <Trash2 className="h-4 w-4 text-muted-foreground" />
                </Button>
              </div>
            ))}
            {mode === "custom" && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const key = `label_${Date.now()}`;
                  setConfig((c) => ({
                    ...c,
                    [key]: { label: "New label", category: "attention" },
                  }));
                }}
              >
                <Plus className="h-4 w-4" />
                Add label
              </Button>
            )}
          </div>

          <div className="flex justify-end">
            <Button onClick={save} disabled={updateVocab.isPending}>
              {updateVocab.isPending ? "Saving…" : "Save vocabulary"}
            </Button>
          </div>
        </CardContent>
      </Card>

    </div>
  );
}
