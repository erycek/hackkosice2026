-- ---------------------------------------------------------------------------
-- daily_reports
-- Stand-up/daily report submitted by a developer from the IDE or web.
-- Fields map to the classic standup format: completed / planned / blockers.
-- ---------------------------------------------------------------------------
BEGIN;

CREATE TABLE daily_reports (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id      UUID        NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    author_id    UUID        REFERENCES users(id) ON DELETE SET NULL,
    sprint_id    UUID        REFERENCES sprints(id) ON DELETE SET NULL,
    report_date  DATE        NOT NULL DEFAULT CURRENT_DATE,
    completed    TEXT        NOT NULL,
    planned      TEXT,
    blockers     TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX daily_reports_team_date_idx ON daily_reports (team_id, report_date DESC);
CREATE INDEX daily_reports_author_idx    ON daily_reports (author_id);

COMMIT;
