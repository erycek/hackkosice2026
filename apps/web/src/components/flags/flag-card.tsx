import { useState } from "react";
import type { Flag } from "@retroscope/protocol";
import { motion } from "framer-motion";
import { fmtRelative } from "@/lib/format";
import { CATEGORY_META, FlagCategoryIcon } from "./flag-category-icon";
import { cn } from "@/lib/cn";
import {
  FileCode2,
  Hash,
  ExternalLink,
  Copy,
  MessageSquare,
  ListPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useTeamStore } from "@/stores/team-store";
import { CreateActionItemDialog } from "@/components/retro/create-action-item-dialog";
import { FlagDetailModal } from "./flag-detail-modal";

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

export function FlagCard({
  flag,
  showCreateAction = false,
}: {
  flag: Flag;
  showCreateAction?: boolean;
}) {
  const meta = CATEGORY_META[flag.category];
  const teamId = useTeamStore((s) => s.currentTeamId);
  const teamName = useTeamStore(
    (s) => s.teams.find((t) => t.id === s.currentTeamId)?.name ?? null,
  );
  const hasFile = !!flag.file_path && flag.file_path.trim().length > 0;
  const hasLine = flag.line_start != null && flag.line_start > 0;

  const displayPath = hasFile ? flag.file_path : null;
  const shortPath = hasFile
    ? flag.file_path.split("/").slice(-2).join("/")
    : null;
  const lineText = hasLine
    ? flag.line_end != null && flag.line_end !== flag.line_start
      ? `${flag.line_start}–${flag.line_end}`
      : `${flag.line_start}`
    : null;

  const ideUrl = hasFile
    ? jetBrainsUrl(teamName, flag.file_path, flag.line_start ?? null)
    : null;

  const [creatingAction, setCreatingAction] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);

  function copyPath() {
    if (!hasFile) return;
    const withLine = hasLine
      ? `${flag.file_path}:${flag.line_start}`
      : flag.file_path;
    navigator.clipboard.writeText(withLine).then(
      () => toast.success("Copied path", { description: withLine }),
      () => toast.error("Copy failed"),
    );
  }

  return (
    <>
      <motion.article
        layout
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.15, ease: "easeOut" }}
        className={cn(
          "group relative cursor-pointer overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-sm border-l-4 transition-colors hover:border-border/80 hover:bg-card/80",
          meta.border,
        )}
        onClick={() => setDetailOpen(true)}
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

        {flag.author_name && (
          <p className="mt-2 text-xs text-muted-foreground">
            — {flag.author_name}
          </p>
        )}

        {/* Code location — always visible */}
        {hasFile && (
          <div className="mt-3 rounded-lg bg-muted/50 px-3 py-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 text-xs">
              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate font-mono text-foreground/70">
                {shortPath}
                {lineText && (
                  <span className="text-muted-foreground">:{lineText}</span>
                )}
              </span>
              <div className="ml-auto flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-5 w-5 p-0"
                  onClick={(e) => { e.stopPropagation(); copyPath(); }}
                  title="Copy path"
                >
                  <Copy className="h-3 w-3" />
                </Button>
                <a
                  href={ideUrl ?? "#"}
                  className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:text-foreground"
                  title="Open in IntelliJ"
                >
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>
        )}

        {!hasFile && (
          <div className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground italic">
            <MessageSquare className="h-3.5 w-3.5" />
            note only
          </div>
        )}

        {/* Action item button */}
        {showCreateAction && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-3 h-7 w-full justify-start gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            onClick={(e) => { e.stopPropagation(); setCreatingAction(true); }}
          >
            <ListPlus className="h-3.5 w-3.5" />
            Create action item from this flag
          </Button>
        )}
      </motion.article>

      <FlagDetailModal
        flag={flag}
        open={detailOpen}
        onOpenChange={setDetailOpen}
      />

      {creatingAction && teamId && flag.sprint_id && (
        <CreateActionItemDialog
          open={creatingAction}
          onOpenChange={setCreatingAction}
          teamId={teamId}
          sprintId={flag.sprint_id}
          flags={[flag]}
          prefillTitle={flag.note ?? flag.label}
          prefillFlagIds={[flag.id]}
        />
      )}
    </>
  );
}
