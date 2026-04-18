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

const PRESETS: Record<
  Exclude<VocabularyMode, "custom">,
  { name: string; entries: [string, VocabularyConfigEntry][] }
> = {
  "work-reflection": {
    name: "Work reflection",
    entries: [
      ["painful", { label: "Painful", category: "attention" }],
      ["risky", { label: "Risky", category: "attention" }],
      ["learned", { label: "Learned", category: "learning" }],
      ["proud", { label: "Proud of", category: "positive" }],
      ["unclear", { label: "Unclear", category: "discussion" }],
    ],
  },
  "feeling-based": {
    name: "Feeling-based",
    entries: [
      ["frustrated", { label: "Frustrated", category: "attention" }],
      ["curious", { label: "Curious", category: "learning" }],
      ["happy", { label: "Happy", category: "positive" }],
      ["confused", { label: "Confused", category: "discussion" }],
    ],
  },
  minimal: {
    name: "Minimal",
    entries: [
      ["bad", { label: "Bad", category: "attention" }],
      ["note", { label: "Note", category: "learning" }],
      ["good", { label: "Good", category: "positive" }],
      ["question", { label: "Question", category: "discussion" }],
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
    <div className="mx-auto w-full max-w-5xl space-y-6 p-6 lg:p-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Vocabulary</h1>
        <p className="text-sm text-muted-foreground">
          Pick the language your team uses — every label maps to one of four
          universal categories.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        {(["work-reflection", "feeling-based", "minimal", "custom"] as const).map(
          (m) => (
            <button
              key={m}
              onClick={() => pickMode(m)}
              className={cn(
                "rounded-xl border p-4 text-left transition-all",
                mode === m
                  ? "border-primary bg-primary/10 shadow-sm"
                  : "border-border hover:bg-muted",
              )}
            >
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {m}
              </p>
              <p className="mt-1 font-semibold">
                {m === "custom" ? "Custom" : PRESETS[m].name}
              </p>
            </button>
          ),
        )}
      </div>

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

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Live preview</CardTitle>
          <CardDescription>
            How flag cards look with this vocabulary.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-2">
            {entries.slice(0, 5).map(([key, entry]) => {
              const meta = CATEGORY_META[entry.category];
              const Icon = meta.icon;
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
                    Example: "The flaky test in checkout still breaks CI."
                  </p>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
