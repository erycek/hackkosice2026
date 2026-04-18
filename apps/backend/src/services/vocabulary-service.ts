import { desc, eq } from "drizzle-orm";
import type {
  UpdateVocabularyRequest,
  Vocabulary,
  VocabularyMode,
} from "@retroscope/protocol";
import { getDb } from "../db/index.js";
import { teams, vocabularies, type VocabularyRow } from "../db/schema.js";

function rowToVocab(row: VocabularyRow): Vocabulary {
  const iso = row.createdAt.toISOString();
  return {
    id: row.id,
    team_id: row.teamId,
    name: row.name,
    mode: row.mode as VocabularyMode,
    config_json: row.configJson as Vocabulary["config_json"],
    created_at: iso,
    updated_at: iso,
  };
}

export async function getVocabulary(teamId: string): Promise<Vocabulary | null> {
  const db = getDb();
  // Prefer the team's configured vocabulary_id if set; otherwise latest by team.
  const [team] = await db
    .select()
    .from(teams)
    .where(eq(teams.id, teamId))
    .limit(1);
  if (!team) return null;
  if (team.vocabularyId) {
    const [row] = await db
      .select()
      .from(vocabularies)
      .where(eq(vocabularies.id, team.vocabularyId))
      .limit(1);
    return row ? rowToVocab(row) : null;
  }
  const [latest] = await db
    .select()
    .from(vocabularies)
    .where(eq(vocabularies.teamId, teamId))
    .orderBy(desc(vocabularies.createdAt))
    .limit(1);
  return latest ? rowToVocab(latest) : null;
}

export async function upsertVocabulary(
  req: UpdateVocabularyRequest,
): Promise<Vocabulary> {
  const db = getDb();
  // Create a new row; set team.vocabulary_id to point at it. Keeping history.
  return await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(vocabularies)
      .values({
        teamId: req.team_id,
        name: req.name,
        mode: req.mode,
        configJson: req.config_json,
      })
      .returning();
    if (!inserted) throw new Error("failed to upsert vocabulary");
    await tx
      .update(teams)
      .set({ vocabularyId: inserted.id })
      .where(eq(teams.id, req.team_id));
    return rowToVocab(inserted);
  });
}
