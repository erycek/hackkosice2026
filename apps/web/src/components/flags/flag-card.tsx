import type { Flag } from "@retroscope/protocol";
import { motion } from "framer-motion";
import { fmtRelative } from "@/lib/format";
import { CATEGORY_META, FlagCategoryIcon } from "./flag-category-icon";
import { cn } from "@/lib/cn";
import { FileCode2, Hash } from "lucide-react";

export function FlagCard({ flag }: { flag: Flag }) {
  const meta = CATEGORY_META[flag.category];
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.15, ease: "easeOut" }}
      className={cn(
        "group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-sm border-l-4 transition-colors hover:border-border/80",
        meta.border,
      )}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <FlagCategoryIcon category={flag.category} />
          <div className="min-w-0">
            <h3 className="font-semibold leading-snug truncate">
              {flag.label}
            </h3>
            <p className={cn("text-xs font-medium", meta.color)}>
              {meta.label}
            </p>
          </div>
        </div>
        <time
          className="text-xs text-muted-foreground tabular-nums shrink-0"
          dateTime={flag.created_at}
        >
          {fmtRelative(flag.created_at)}
        </time>
      </header>

      {flag.note && (
        <p className="mt-3 text-sm text-foreground/80 leading-relaxed">
          {flag.note}
        </p>
      )}

      <footer className="mt-4 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <FileCode2 className="h-3.5 w-3.5" />
          <span className="truncate max-w-[200px]">
            {flag.file_path.split("/").slice(-2).join("/")}
          </span>
        </span>
        {flag.line_start > 0 && (
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Hash className="h-3.5 w-3.5" />
            {flag.line_start}
            {flag.line_end !== flag.line_start && `–${flag.line_end}`}
          </span>
        )}
      </footer>
    </motion.article>
  );
}
