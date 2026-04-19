import type { Flag } from "@retroscope/protocol";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CATEGORY_META, FlagCategoryIcon } from "./flag-category-icon";
import { cn } from "@/lib/cn";
import { fmtRelative } from "@/lib/format";
import { Copy, MessageSquare, FileCode2, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { useTeamStore } from "@/stores/team-store";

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

export function FlagDetailModal({
  flag,
  open,
  onOpenChange,
}: {
  flag: Flag;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const meta = CATEGORY_META[flag.category];
  const teamName = useTeamStore(
    (s) => s.teams.find((t) => t.id === s.currentTeamId)?.name ?? null,
  );

  const hasFile = !!flag.file_path && flag.file_path.trim().length > 0;
  const hasLine = flag.line_start != null && flag.line_start > 0;
  const isNoteOnly = !hasFile;

  const lineText = hasLine
    ? flag.line_end != null && flag.line_end !== flag.line_start
      ? `${flag.line_start}–${flag.line_end}`
      : `${flag.line_start}`
    : null;

  const ideUrl = hasFile
    ? jetBrainsUrl(teamName, flag.file_path, flag.line_start ?? null)
    : null;

  function copyPath() {
    if (!hasFile) return;
    const withLine = hasLine
      ? `${flag.file_path}:${flag.line_start}`
      : flag.file_path;
    navigator.clipboard.writeText(withLine).then(
      () => toast.success("Copied", { description: withLine }),
      () => toast.error("Copy failed"),
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl gap-0 overflow-hidden p-0">
        {/* Header */}
        <DialogHeader className="px-5 pt-5 pb-0">
          <div className="flex items-start gap-3">
            <FlagCategoryIcon category={flag.category} className="mt-0.5" />
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-base leading-tight">
                {flag.label}
              </DialogTitle>
              <div className="mt-0.5 flex items-center gap-2">
                <span className={cn("text-xs font-medium", meta.color)}>
                  {meta.label}
                </span>
                <span className="text-xs text-muted-foreground">
                  {fmtRelative(flag.created_at)}
                </span>
              </div>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3 px-5 pt-3 pb-5">
          {/* Note */}
          {flag.note && (
            <p className="text-sm leading-relaxed">{flag.note}</p>
          )}

          {flag.author_name && (
            <p className="text-xs text-muted-foreground">
              — {flag.author_name}
            </p>
          )}

          {/* Code context */}
          {isNoteOnly ? (
            <div className="flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2.5">
              <MessageSquare className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">
                Note only — no code attached
              </span>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-border">
              {/* File bar */}
              <div className="flex items-center gap-2 bg-muted/60 px-3 py-1.5">
                <FileCode2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="flex-1 truncate font-mono text-[11px] text-foreground/70">
                  {flag.file_path}
                  {lineText && (
                    <span className="text-muted-foreground">:{lineText}</span>
                  )}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-5 w-5 p-0"
                  onClick={copyPath}
                  title="Copy path"
                >
                  <Copy className="h-3 w-3" />
                </Button>
              </div>

              {/* Code preview area */}
              <div className="bg-[hsl(var(--muted)/0.3)] px-3 py-3">
                {hasLine ? (
                  <div className="font-mono text-xs leading-relaxed">
                    {Array.from(
                      {
                        length: Math.min(
                          (flag.line_end ?? flag.line_start!) -
                            flag.line_start! +
                            1,
                          20,
                        ),
                      },
                      (_, i) => {
                        const lineNum = flag.line_start! + i;
                        return (
                          <div
                            key={lineNum}
                            className="flex gap-3 rounded px-1 py-px hover:bg-muted/50"
                          >
                            <span className="w-8 shrink-0 text-right tabular-nums text-muted-foreground/50">
                              {lineNum}
                            </span>
                            <span className="text-muted-foreground/70">
                              {"// flagged code line " + lineNum}
                            </span>
                          </div>
                        );
                      },
                    )}
                    {flag.line_end != null &&
                      flag.line_end - flag.line_start! > 20 && (
                        <div className="mt-1 px-1 text-muted-foreground/50">
                          ... {flag.line_end - flag.line_start! - 20} more
                          lines
                        </div>
                      )}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Entire file flagged
                  </p>
                )}
              </div>

              {/* Open in IDE */}
              {ideUrl && (
                <div className="border-t border-border bg-muted/40 px-3 py-1.5">
                  <a
                    href={ideUrl}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Open in IntelliJ
                  </a>
                </div>
              )}
            </div>
          )}

          {/* PSI path if available */}
          {flag.psi_path && (
            <p className="font-mono text-[10px] text-muted-foreground/60">
              {flag.psi_path}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
