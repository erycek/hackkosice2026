import { useState } from "react";
import { format, parseISO } from "date-fns";
import { ClipboardList, CheckCircle2, ArrowRight, AlertTriangle, Plus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { useTeamStore } from "@/stores/team-store";
import { useRealtimeStore } from "@/stores/realtime-store";
import { useDailyReports, useSubmitDailyReport, useCurrentSprint } from "@/hooks/use-sprint";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import type { DailyReport } from "@retroscope/protocol";

// ---------------------------------------------------------------------------
// Submit form
// ---------------------------------------------------------------------------
function SubmitReportForm({
  teamId,
  sprintId,
  onClose,
}: {
  teamId: string;
  sprintId: string | null;
  onClose: () => void;
}) {
  const [completed, setCompleted] = useState("");
  const [planned, setPlanned] = useState("");
  const [blockers, setBlockers] = useState("");
  const submit = useSubmitDailyReport();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!completed.trim()) return;
    try {
      await submit.mutateAsync({
        team_id: teamId,
        sprint_id: sprintId ?? undefined,
        completed: completed.trim(),
        planned: planned.trim() || null,
        blockers: blockers.trim() || null,
      });
      toast.success("Daily report submitted!");
      onClose();
    } catch (err) {
      toast.error((err as Error).message ?? "Failed to submit report");
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="rounded-xl border bg-card p-6 shadow-sm"
    >
      <h3 className="mb-4 text-base font-semibold">Today's standup report</h3>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-foreground">
            ✅ What did you complete?
            <span className="ml-1 text-destructive">*</span>
          </label>
          <Textarea
            placeholder="Closed the auth bug, reviewed PR #42, updated migrations…"
            value={completed}
            onChange={(e) => setCompleted(e.target.value)}
            rows={3}
            required
            className="resize-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-foreground">
            🔜 What's next?
          </label>
          <Textarea
            placeholder="Start the dashboard widget, write tests for the flag service…"
            value={planned}
            onChange={(e) => setPlanned(e.target.value)}
            rows={2}
            className="resize-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-foreground">
            🚧 Any blockers?
          </label>
          <Textarea
            placeholder="Waiting on design review, need DB access for staging…"
            value={blockers}
            onChange={(e) => setBlockers(e.target.value)}
            rows={2}
            className="resize-none"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={!completed.trim() || submit.isPending}
          >
            {submit.isPending ? (
              <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
            ) : null}
            Submit report
          </Button>
        </div>
      </form>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Single report card
// ---------------------------------------------------------------------------
function ReportCard({ report }: { report: DailyReport }) {
  const dateLabel = (() => {
    try {
      return format(parseISO(report.report_date), "EEEE, MMM d");
    } catch {
      return report.report_date;
    }
  })();

  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">
            {report.author_name ?? "Anonymous"}
          </span>
          <Badge variant="outline" className="text-[10px]">
            {dateLabel}
          </Badge>
        </div>
        <span className="text-xs text-muted-foreground">
          {format(parseISO(report.created_at), "HH:mm")}
        </span>
      </div>

      <div className="space-y-3 text-sm">
        <div className="flex gap-2">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          <p className="text-foreground">{report.completed}</p>
        </div>
        {report.planned && (
          <div className="flex gap-2">
            <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
            <p className="text-muted-foreground">{report.planned}</p>
          </div>
        )}
        {report.blockers && (
          <div className="flex gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <p className="text-amber-700 dark:text-amber-400">{report.blockers}</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Grouped by date
// ---------------------------------------------------------------------------
function groupByDate(reports: DailyReport[]) {
  const groups = new Map<string, DailyReport[]>();
  for (const r of reports) {
    const key = r.report_date;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }
  return Array.from(groups.entries()).sort(([a], [b]) => b.localeCompare(a));
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export function DailyReports() {
  const teamId = useTeamStore((s) => s.currentTeamId);
  const sprintQ = useCurrentSprint(teamId);
  const sprint = sprintQ.data?.sprint ?? null;
  const [showForm, setShowForm] = useState(false);

  useDailyReports(teamId);
  const dailyReports = useRealtimeStore((s) => s.dailyReports);
  const grouped = groupByDate(dailyReports);

  if (!teamId) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center p-10 text-center">
        <ClipboardList className="mb-4 h-12 w-12 text-muted-foreground/40" />
        <h2 className="text-2xl font-bold tracking-tight">No team selected</h2>
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">
          Pick or create a team first to view and submit daily reports.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 p-6 lg:p-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Daily Reports</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quick standup updates from the team — straight from the IDE or here.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => setShowForm((v) => !v)}
          className={cn(showForm && "bg-muted text-foreground hover:bg-muted")}
        >
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          {showForm ? "Cancel" : "Post update"}
        </Button>
      </div>

      {/* Inline form */}
      <AnimatePresence>
        {showForm && (
          <SubmitReportForm
            teamId={teamId}
            sprintId={sprint?.id ?? null}
            onClose={() => setShowForm(false)}
          />
        )}
      </AnimatePresence>

      {/* Reports list */}
      {dailyReports.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-16 text-center">
          <ClipboardList className="mb-3 h-10 w-10 text-muted-foreground/30" />
          <p className="text-sm font-medium text-muted-foreground">
            No reports yet for this sprint
          </p>
          <p className="mt-1 text-xs text-muted-foreground/70">
            Submit one here or use the plugin's{" "}
            <kbd className="rounded border px-1 py-0.5 text-[10px] font-mono">
              Tools → Post Daily Report
            </kbd>{" "}
            action in IntelliJ.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {grouped.map(([date, reports]) => {
            const label = (() => {
              try {
                const d = parseISO(date);
                const today = new Date().toISOString().slice(0, 10);
                const yesterday = new Date(Date.now() - 86_400_000)
                  .toISOString()
                  .slice(0, 10);
                if (date === today) return "Today";
                if (date === yesterday) return "Yesterday";
                return format(d, "EEEE, MMMM d");
              } catch {
                return date;
              }
            })();

            return (
              <section key={date}>
                <div className="mb-3 flex items-center gap-3">
                  <h2 className="text-sm font-semibold text-muted-foreground">
                    {label}
                  </h2>
                  <div className="h-px flex-1 bg-border" />
                  <Badge variant="secondary" className="text-[10px]">
                    {reports.length} update{reports.length !== 1 ? "s" : ""}
                  </Badge>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {reports.map((r) => (
                    <ReportCard key={r.id} report={r} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
