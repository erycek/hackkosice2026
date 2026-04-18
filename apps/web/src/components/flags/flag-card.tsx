import type { Flag } from "@retroscope/protocol";
import { motion } from "framer-motion";
import { fmtRelative } from "@/lib/format";
import { CATEGORY_META, FlagCategoryIcon } from "./flag-category-icon";
import { cn } from "@/lib/cn";
import { FileCode2, Hash, ExternalLink, Copy, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { toast } from "sonner";
import { useTeamStore } from "@/stores/team-store";

/**
 * Build a JetBrains deep-link for a file:line. Clicking opens the file at
 * that line in the user's IntelliJ IDEA (if the `jetbrains://` URL scheme is
 * registered — the IDE installer / JetBrains Toolbox handles that).
 *
 * Format docs: https://www.jetbrains.com/help/idea/remote-development.html
 * The `project` param is the IntelliJ project *name*, not an id — we use the
 * team name as a reasonable default, but a teammate whose project is named
 * differently can still click through: IntelliJ falls back to resolving the
 * path across all open projects.
 */
function jetBrainsUrl(
  projectName: string | null,
  filePath: string,
  line: number | null,
): string {
  const params = new URLSearchParams();
  if (projectName) params.set("project", projectName);
  params.set("path", filePath);
  if (line != null && line > 0) params.set("line", String(line));
  return `jetbrains://idea/navigate/reference?${params.toString()}`;
}

export function FlagCard({ flag }: { flag: Flag }) {
  const meta = CATEGORY_META[flag.category];
  const teamName = useTeamStore(
    (s) => s.teams.find((t) => t.id === s.currentTeamId)?.name ?? null,
  );
  const hasFile = !!flag.file_path && flag.file_path.trim().length > 0;
  const hasLine = flag.line_start != null && flag.line_start > 0;

  const displayPath = hasFile ? flag.file_path.split("/").slice(-2).join("/") : null;
  const lineText = hasLine
    ? flag.line_end !== flag.line_start
      ? `${flag.line_start}–${flag.line_end}`
      : `${flag.line_start}`
    : null;

  const ideUrl = hasFile
    ? jetBrainsUrl(teamName, flag.file_path, flag.line_start ?? null)
    : null;

  function copyPath() {
    if (!hasFile) return;
    const withLine = hasLine ? `${flag.file_path}:${flag.line_start}` : flag.file_path;
    navigator.clipboard.writeText(withLine).then(
      () => toast.success("Copied path", { description: withLine }),
      () => toast.error("Copy failed"),
    );
  }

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
            <h3 className="font-semibold leading-snug truncate">{flag.label}</h3>
            <p className={cn("text-xs font-medium", meta.color)}>{meta.label}</p>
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

      <footer className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
        {hasFile ? (
          <TooltipProvider delayDuration={300}>
            <Tooltip>
              <TooltipTrigger asChild>
                <a
                  href={ideUrl ?? "#"}
                  className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 -mx-1.5 hover:bg-muted hover:text-foreground transition-colors"
                  title="Open in IntelliJ"
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  <span className="truncate max-w-[220px]">{displayPath}</span>
                  {lineText && (
                    <span className="inline-flex items-center gap-0.5 tabular-nums">
                      <Hash className="h-3 w-3" />
                      {lineText}
                    </span>
                  )}
                  <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                </a>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="font-mono text-[11px]">
                <div className="max-w-[480px] break-all">{flag.file_path}{hasLine ? `:${flag.line_start}` : ""}</div>
                <div className="mt-1 text-muted-foreground text-[10px]">
                  Click to open in IntelliJ
                </div>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ) : (
          <span className="inline-flex items-center gap-1.5 italic">
            <MessageSquare className="h-3.5 w-3.5" />
            note only
          </span>
        )}

        {hasFile && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 opacity-0 group-hover:opacity-100 transition-opacity"
            onClick={copyPath}
            title="Copy path"
          >
            <Copy className="h-3 w-3" />
          </Button>
        )}
      </footer>
    </motion.article>
  );
}
