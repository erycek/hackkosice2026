import { useState } from "react";
import type { Flag } from "@retroscope/protocol";
import { FlagGrid, FlagGridSkeleton } from "@/components/flags/flag-grid";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronUp, Plus, Filter, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const COLLAPSED_COUNT = 6;

export function RecentFlagsSection({
  flags,
  loading,
  onCreate,
  filterFile = null,
  onClearFilter,
}: {
  flags: Flag[];
  loading?: boolean;
  onCreate?: () => void;
  filterFile?: string | null;
  onClearFilter?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const filtered = filterFile
    ? flags.filter((f) => f.file_path === filterFile)
    : flags;

  const hasMore = filtered.length > COLLAPSED_COUNT;
  const visible = expanded ? filtered : filtered.slice(0, COLLAPSED_COUNT);

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold tracking-tight">
            Recent activity
          </h3>
          <p className="text-sm text-muted-foreground">
            {flags.length === 0
              ? "Nothing yet — flags from your IDE will show up here live."
              : `${filtered.length} of ${flags.length} flag${flags.length === 1 ? "" : "s"} shown`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {filterFile && (
            <Button
              variant="outline"
              size="sm"
              onClick={onClearFilter}
              className="h-8 text-xs"
            >
              <Filter className="h-3 w-3" />
              <span className="font-mono max-w-[220px] truncate">
                {filterFile.split("/").slice(-2).join("/")}
              </span>
              <X className="h-3 w-3" />
            </Button>
          )}
          <Button size="sm" onClick={onCreate}>
            <Plus className="h-4 w-4" />
            New flag
          </Button>
        </div>
      </div>

      <div className="mt-4">
        {loading ? (
          <FlagGridSkeleton />
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={expanded ? "expanded" : "collapsed"}
              initial={{ opacity: 0.6 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.15 }}
            >
              <FlagGrid flags={visible} onCreate={onCreate} />
            </motion.div>
          </AnimatePresence>
        )}

        {hasMore && !loading && (
          <div className="mt-4 flex justify-center">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? (
                <>
                  <ChevronUp className="h-4 w-4" />
                  Show less
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4" />
                  Show all ({filtered.length})
                </>
              )}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
