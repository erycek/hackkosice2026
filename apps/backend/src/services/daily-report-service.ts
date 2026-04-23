import { and, desc, eq } from "drizzle-orm";
import type {
  CreateDailyReportRequest,
  DailyReport,
  ListDailyReportsRequest,
} from "@retroscope/protocol";
import { getDb } from "../db/index.js";
import { dailyReports, users, type DailyReportRow } from "../db/schema.js";
import { publish, teamChannel } from "../ws/hub.js";

type ReportRow = { report: DailyReportRow; authorName: string | null };

function rowToReport(row: DailyReportRow, authorName?: string | null): DailyReport {
  return {
    id: row.id,
    team_id: row.teamId,
    author_id: row.authorId ?? null,
    author_name: authorName ?? null,
    sprint_id: row.sprintId ?? null,
    report_date: row.reportDate,
    completed: row.completed,
    planned: row.planned ?? null,
    blockers: row.blockers ?? null,
    created_at: row.createdAt.toISOString(),
  };
}

export async function createDailyReport(
  authorId: string,
  req: CreateDailyReportRequest,
): Promise<DailyReport> {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const [inserted] = await db
    .insert(dailyReports)
    .values({
      teamId: req.team_id,
      authorId,
      sprintId: req.sprint_id ?? null,
      reportDate: req.report_date ?? today,
      completed: req.completed,
      planned: req.planned ?? null,
      blockers: req.blockers ?? null,
    })
    .returning();
  if (!inserted) throw new Error("failed to create daily report");

  // Fetch author name for broadcast
  const [authorRow] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, authorId))
    .limit(1);

  const report = rowToReport(inserted, authorRow?.name ?? null);
  await publish(teamChannel(report.team_id), {
    type: "daily-report:created",
    ts: new Date().toISOString(),
    actor_id: authorId,
    payload: { daily_report: report },
  });
  return report;
}

export async function listDailyReports(
  req: ListDailyReportsRequest,
): Promise<DailyReport[]> {
  const db = getDb();
  const conditions = [eq(dailyReports.teamId, req.team_id)];
  if (req.sprint_id) conditions.push(eq(dailyReports.sprintId, req.sprint_id));
  if (req.date) conditions.push(eq(dailyReports.reportDate, req.date));

  const rows = await db
    .select({
      report: dailyReports,
      authorName: users.name,
    })
    .from(dailyReports)
    .leftJoin(users, eq(users.id, dailyReports.authorId))
    .where(and(...conditions))
    .orderBy(desc(dailyReports.reportDate), desc(dailyReports.createdAt))
    .limit(req.limit ?? 50);

  return rows.map((r: ReportRow) => rowToReport(r.report, r.authorName));
}
