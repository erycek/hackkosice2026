// AI-generated retro agenda.
//
// Primary path: calls the Anthropic API (model `claude-sonnet-4-6`) with a
// compact summary of the sprint's flags and asks for 4–6 agenda bullets.
// If ANTHROPIC_API_KEY is missing/empty, or the API call fails, we fall
// back to a deterministic heuristic so the demo never hard-fails.
import Anthropic from "@anthropic-ai/sdk";
import { and, eq } from "drizzle-orm";
import { getDb } from "../db/index.js";
import { flags } from "../db/schema.js";
import { getConfig } from "../config.js";

export interface AgendaResult {
  agenda: string[];
}

interface FlagRowLite {
  category: string;
  label: string;
  note: string | null;
  filePath: string;
}

const MODEL = "claude-sonnet-4-6";

/**
 * Build the short text summary handed to the model (and inspected by the
 * heuristic). Keeps the prompt compact — max 10 notes.
 */
function summarize(rows: FlagRowLite[]): {
  counts: Record<string, number>;
  topNotes: string[];
  topFiles: string[];
} {
  const counts: Record<string, number> = {
    attention: 0,
    learning: 0,
    positive: 0,
    discussion: 0,
  };
  for (const r of rows) {
    counts[r.category] = (counts[r.category] ?? 0) + 1;
  }

  // Pick up to 10 non-empty notes, preferring attention + discussion.
  const priority = (c: string) => {
    if (c === "attention") return 0;
    if (c === "discussion") return 1;
    if (c === "learning") return 2;
    return 3;
  };
  const topNotes = rows
    .filter((r) => r.note && r.note.trim().length > 0)
    .sort((a, b) => priority(a.category) - priority(b.category))
    .slice(0, 10)
    .map((r) => `- [${r.category}] ${r.label}: ${r.note!.trim()}`);

  const fileCounts = new Map<string, number>();
  for (const r of rows) {
    fileCounts.set(r.filePath, (fileCounts.get(r.filePath) ?? 0) + 1);
  }
  const topFiles = Array.from(fileCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([f, n]) => `${f} (${n})`);

  return { counts, topNotes, topFiles };
}

/**
 * Heuristic fallback that inspects the flag-counts and emits canned bullets
 * — used when no API key is configured or the Anthropic call fails.
 */
function heuristicAgenda(
  counts: Record<string, number>,
  topFiles: string[],
): string[] {
  const bullets: string[] = [];
  const total =
    (counts.attention ?? 0) +
    (counts.learning ?? 0) +
    (counts.positive ?? 0) +
    (counts.discussion ?? 0);
  if (total === 0) {
    return [
      "Review the sprint goal and what the team set out to deliver",
      "Share one thing that went well (warm-up round)",
      "Open floor: any concerns that didn't get flagged during the sprint?",
      "Decide on a single improvement experiment for next sprint",
    ];
  }
  if ((counts.positive ?? 0) > 0) {
    bullets.push(
      `Celebrate wins — ${counts.positive} positive flag${counts.positive === 1 ? "" : "s"} from this sprint`,
    );
  }
  if ((counts.attention ?? 0) > 0) {
    bullets.push(
      `Walk through the ${counts.attention} attention flag${counts.attention === 1 ? "" : "s"} and identify recurring friction`,
    );
  }
  if (topFiles.length > 0) {
    bullets.push(
      `Discuss the hotspot file${topFiles.length === 1 ? "" : "s"}: ${topFiles.slice(0, 2).join(", ")}`,
    );
  }
  if ((counts.discussion ?? 0) > 0) {
    bullets.push(
      `Resolve the ${counts.discussion} open question${counts.discussion === 1 ? "" : "s"} raised during the sprint`,
    );
  }
  if ((counts.learning ?? 0) > 0) {
    bullets.push(
      `Share ${counts.learning} learning${counts.learning === 1 ? "" : "s"} so the knowledge spreads across the team`,
    );
  }
  bullets.push(
    "Agree on 1–2 concrete action items with owners and target dates",
  );
  return bullets.slice(0, 6);
}

/**
 * Parse Claude's text reply into a list of short bullets.
 * Accepts either a bullet list (lines starting with `-`, `*`, or `1.`) or
 * plain newline-separated text. Strips markers, trims, filters empties.
 */
function parseBullets(text: string): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const cleaned = lines
    .map((l) => l.replace(/^[-*•]\s+/, "").replace(/^\d+[.)]\s+/, "").trim())
    .filter((l) => l.length > 0);
  // Drop any line that looks like a heading ("Agenda:", "Here is...").
  const dropLeading = cleaned.filter(
    (l) => !/^(agenda|here|below|these|suggested)[:]/i.test(l),
  );
  return dropLeading.slice(0, 6);
}

async function callAnthropic(
  apiKey: string,
  sprintName: string,
  counts: Record<string, number>,
  topNotes: string[],
  topFiles: string[],
): Promise<string[]> {
  const client = new Anthropic({ apiKey });
  const system =
    "You are an experienced agile coach preparing a sprint retrospective agenda for an engineering team. " +
    "Given a summary of flags (attention / learning / positive / discussion) raised during the sprint, " +
    "write a tight agenda of 4 to 6 bullets tailored to the data — not a generic template. " +
    "Each bullet must be a single short sentence (max 18 words), action-oriented, and reference the actual distribution " +
    "when it tells a story (e.g. many attention flags on one file, zero positives, lots of learning). " +
    "Respond with ONLY the bullets, one per line, starting with '- '. No preamble, no numbering, no headings.";

  const userPrompt = [
    `Sprint: ${sprintName}`,
    "",
    "Flag counts:",
    `- attention: ${counts.attention ?? 0}`,
    `- learning:  ${counts.learning ?? 0}`,
    `- positive:  ${counts.positive ?? 0}`,
    `- discussion:${counts.discussion ?? 0}`,
    "",
    topFiles.length > 0 ? `Top files by flag count:\n${topFiles.map((f) => `- ${f}`).join("\n")}` : "No files with flags.",
    "",
    topNotes.length > 0 ? `Top notes (up to 10):\n${topNotes.join("\n")}` : "No notes attached to flags.",
    "",
    "Write the agenda now.",
  ].join("\n");

  const resp = await client.messages.create({
    model: MODEL,
    max_tokens: 600,
    system,
    messages: [{ role: "user", content: userPrompt }],
  });

  const text = resp.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n");

  const bullets = parseBullets(text);
  if (bullets.length === 0) {
    throw new Error("Anthropic returned an empty agenda");
  }
  return bullets;
}

/**
 * Generate a retrospective agenda for the given sprint.
 * Fetches flags by sprint_id, summarises by category, calls Anthropic, and
 * falls back to a heuristic on missing key / API error.
 */
export async function generateAgendaForSprint(
  teamId: string,
  sprintId: string,
  sprintName: string,
): Promise<AgendaResult> {
  const db = getDb();
  const rows = await db
    .select({
      category: flags.category,
      label: flags.label,
      note: flags.note,
      filePath: flags.filePath,
    })
    .from(flags)
    .where(and(eq(flags.sprintId, sprintId), eq(flags.teamId, teamId)));

  const { counts, topNotes, topFiles } = summarize(rows);

  const cfg = getConfig();
  if (!cfg.ANTHROPIC_API_KEY || cfg.ANTHROPIC_API_KEY.trim() === "") {
    return { agenda: heuristicAgenda(counts, topFiles) };
  }

  try {
    const agenda = await callAnthropic(
      cfg.ANTHROPIC_API_KEY,
      sprintName,
      counts,
      topNotes,
      topFiles,
    );
    return { agenda };
  } catch (err) {
    // Don't surface the API error to clients — the demo must not fail on a
    // transient rate-limit or missing model permission. Just log and use
    // the heuristic.
    // eslint-disable-next-line no-console
    console.error(
      "agenda: Anthropic call failed, using heuristic fallback",
      (err as Error).message ?? err,
    );
    return { agenda: heuristicAgenda(counts, topFiles) };
  }
}
