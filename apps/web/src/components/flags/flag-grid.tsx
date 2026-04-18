import type { Flag } from "@retroscope/protocol";
import { AnimatePresence } from "framer-motion";
import { Flag as FlagIcon } from "lucide-react";
import { FlagCard } from "./flag-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";

export function FlagGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="h-32 rounded-2xl" />
      ))}
    </div>
  );
}

export function FlagGrid({
  flags,
  loading,
  onCreate,
}: {
  flags: Flag[];
  loading?: boolean;
  onCreate?: () => void;
}) {
  if (loading) return <FlagGridSkeleton />;

  if (flags.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 px-6 py-20 text-center">
        <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-5">
          <FlagIcon className="h-8 w-8" />
        </div>
        <h3 className="text-xl font-semibold tracking-tight">
          No flags yet this sprint
        </h3>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          Flags will appear here as you or teammates add them in the IDE.
          You can also create one manually to get the conversation started.
        </p>
        {onCreate && (
          <Button className="mt-6" onClick={onCreate}>
            Create flag
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      <AnimatePresence initial={false}>
        {flags.map((f) => (
          <FlagCard key={f.id} flag={f} />
        ))}
      </AnimatePresence>
    </div>
  );
}
