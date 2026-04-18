import type { Flag, FlagCategory } from "@retroscope/protocol";
import { CATEGORY_META } from "@/components/flags/flag-category-icon";
import { FlagCard } from "@/components/flags/flag-card";
import { cn } from "@/lib/cn";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";

function Column({
  category,
  flags,
}: {
  category: FlagCategory;
  flags: Flag[];
}) {
  const meta = CATEGORY_META[category];
  const Icon = meta.icon;
  return (
    <div className="flex h-full flex-col rounded-2xl border border-border bg-card/60">
      <header
        className={cn(
          "flex items-center gap-3 border-b border-border px-4 py-3",
          meta.bg,
        )}
      >
        <Icon className={cn("h-5 w-5", meta.color)} />
        <h3 className="font-semibold">{meta.label}</h3>
        <span className="ml-auto text-xs font-medium tabular-nums text-muted-foreground">
          {flags.length}
        </span>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto p-3 scrollbar-thin">
        {flags.length === 0 ? (
          <p className="px-3 py-8 text-center text-xs text-muted-foreground/70">
            No {meta.label.toLowerCase()} flags yet.
          </p>
        ) : (
          flags.map((f) => <FlagCard key={f.id} flag={f} showCreateAction />)
        )}
      </div>
    </div>
  );
}

/** Retro order: positive → attention → discussion → learning */
const RETRO_ORDER: FlagCategory[] = [
  "positive",
  "attention",
  "discussion",
  "learning",
];

export function RetroBoard({ flags }: { flags: Flag[] }) {
  const byCat: Record<FlagCategory, Flag[]> = {
    attention: [],
    learning: [],
    positive: [],
    discussion: [],
  };
  for (const f of flags) byCat[f.category].push(f);

  // Desktop: 4 cols
  return (
    <>
      <div className="hidden lg:grid lg:grid-cols-4 gap-4 min-h-[60vh]">
        {RETRO_ORDER.map((c) => (
          <Column key={c} category={c} flags={byCat[c]} />
        ))}
      </div>
      {/* Mobile/tablet: tabs */}
      <div className="lg:hidden">
        <Tabs defaultValue="positive">
          <TabsList className="grid w-full grid-cols-4">
            {RETRO_ORDER.map((c) => (
              <TabsTrigger key={c} value={c} className="text-xs">
                {CATEGORY_META[c].label}
                <span className="ml-1 text-muted-foreground">
                  {byCat[c].length}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
          {RETRO_ORDER.map((c) => (
            <TabsContent key={c} value={c}>
              <Column category={c} flags={byCat[c]} />
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </>
  );
}
