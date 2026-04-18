// AI-generated retro agenda. For Wave 2-A this is a stub that returns a
// plausible-looking agenda based on the sprint/flag/carry-over inputs.
// TODO(wave-6): replace with real Anthropic Claude call using
// `@anthropic-ai/sdk` and config.ANTHROPIC_API_KEY.
import type { ActionItem, Flag, Sprint } from "@retroscope/protocol";

export interface AgendaInput {
  sprint: Sprint;
  flags: Flag[];
  carryOver: ActionItem[];
}

export interface AgendaSection {
  title: string;
  bullets: string[];
}

export interface GeneratedAgenda {
  title: string;
  sections: AgendaSection[];
  generated_at: string;
  model: string; // "stub" | actual claude model id
}

export async function generateAgenda(
  input: AgendaInput,
): Promise<GeneratedAgenda> {
  const { sprint, flags, carryOver } = input;

  const attention = flags.filter((f) => f.category === "attention");
  const learning = flags.filter((f) => f.category === "learning");
  const positive = flags.filter((f) => f.category === "positive");
  const discussion = flags.filter((f) => f.category === "discussion");

  const topFiles = Array.from(
    flags.reduce((acc, f) => {
      acc.set(f.file_path, (acc.get(f.file_path) ?? 0) + 1);
      return acc;
    }, new Map<string, number>()),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([path, n]) => `${path} (${n} flags)`);

  return {
    title: `Retro — ${sprint.name}`,
    sections: [
      {
        title: "Carry-over from last sprint",
        bullets:
          carryOver.length === 0
            ? ["No carry-over action items."]
            : carryOver.map(
                (a) => `${a.title} [${a.state}]${a.external_ref ? ` (${a.external_ref})` : ""}`,
              ),
      },
      {
        title: "Wins",
        bullets:
          positive.length === 0
            ? ["No wins flagged this sprint."]
            : positive.slice(0, 5).map((f) => `${f.label} — ${f.file_path}`),
      },
      {
        title: "Hotspots (attention)",
        bullets:
          attention.length === 0
            ? ["No attention flags."]
            : attention.slice(0, 5).map((f) => `${f.label} — ${f.file_path}`),
      },
      {
        title: "Questions & discussion",
        bullets:
          discussion.length === 0
            ? ["No open questions."]
            : discussion.slice(0, 5).map((f) => `${f.label} — ${f.file_path}`),
      },
      {
        title: "Learning & knowledge sharing",
        bullets:
          learning.length === 0
            ? ["No learning flags."]
            : learning.slice(0, 5).map((f) => `${f.label} — ${f.file_path}`),
      },
      {
        title: "Code concentration",
        bullets: topFiles.length === 0 ? ["No flags to aggregate."] : topFiles,
      },
    ],
    generated_at: new Date().toISOString(),
    model: "stub",
  };
}
