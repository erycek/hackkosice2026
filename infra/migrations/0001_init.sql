-- RetroScope initial schema
-- Wave 1-C (Phase 0 — Foundations). Matches CLAUDE.md §7 data model.
--
-- This migration is intentionally idempotent at the extension level only.
-- The real migration runner (in apps/backend) is responsible for tracking
-- which migrations have been applied. Running this file twice against the
-- same database will fail on the CREATE TABLE statements, as expected.

BEGIN;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
CREATE TABLE users (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    google_sub  TEXT UNIQUE NOT NULL,
    email       TEXT NOT NULL,
    name        TEXT,
    avatar_url  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- teams
-- vocabulary_id FK is added later via ALTER TABLE because of the
-- circular reference with vocabularies.team_id.
-- ---------------------------------------------------------------------------
CREATE TABLE teams (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                TEXT NOT NULL,
    vocabulary_id       UUID,
    sprint_cadence_days INT  NOT NULL DEFAULT 14,
    anonymity_level     TEXT NOT NULL DEFAULT 'anonymous'
        CHECK (anonymity_level IN ('public', 'anonymous', 'pseudonymous')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- team_members
-- ---------------------------------------------------------------------------
CREATE TABLE team_members (
    team_id   UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role      TEXT NOT NULL CHECK (role IN ('dev', 'facilitator', 'admin')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (team_id, user_id)
);

-- ---------------------------------------------------------------------------
-- sprints
-- ---------------------------------------------------------------------------
CREATE TABLE sprints (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id    UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    starts_at  TIMESTAMPTZ NOT NULL,
    ends_at    TIMESTAMPTZ NOT NULL,
    state      TEXT NOT NULL DEFAULT 'planning'
        CHECK (state IN ('planning', 'active', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- vocabularies
-- ---------------------------------------------------------------------------
CREATE TABLE vocabularies (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id     UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    mode        TEXT NOT NULL
        CHECK (mode IN ('work-reflection', 'feeling-based', 'minimal', 'custom')),
    config_json JSONB NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Now that both tables exist, wire up the circular FK.
ALTER TABLE teams
    ADD CONSTRAINT teams_vocabulary_fk
    FOREIGN KEY (vocabulary_id) REFERENCES vocabularies(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------------
-- flags
-- ---------------------------------------------------------------------------
CREATE TABLE flags (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sprint_id    UUID REFERENCES sprints(id) ON DELETE CASCADE,
    team_id      UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    author_id    UUID REFERENCES users(id) ON DELETE SET NULL,
    category     TEXT NOT NULL
        CHECK (category IN ('attention', 'learning', 'positive', 'discussion')),
    label        TEXT NOT NULL,
    note         TEXT,
    psi_path     TEXT,
    file_path    TEXT NOT NULL,
    git_blob_sha TEXT,
    line_start   INT,
    line_end     INT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at  TIMESTAMPTZ,
    orphaned_at  TIMESTAMPTZ
);

-- ---------------------------------------------------------------------------
-- action_items
-- ---------------------------------------------------------------------------
CREATE TABLE action_items (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sprint_id       UUID REFERENCES sprints(id) ON DELETE CASCADE,
    team_id         UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    title           TEXT NOT NULL,
    description     TEXT,
    state           TEXT NOT NULL DEFAULT 'open'
        CHECK (state IN ('open', 'in_progress', 'completed', 'abandoned')),
    target_flag_ids UUID[] NOT NULL DEFAULT '{}',
    external_ref    TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at    TIMESTAMPTZ
);

-- ---------------------------------------------------------------------------
-- sessions  (session JWTs issued by the backend)
-- ---------------------------------------------------------------------------
CREATE TABLE sessions (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    jwt_id     TEXT UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at TIMESTAMPTZ
);

-- ---------------------------------------------------------------------------
-- device_flow_requests  (OAuth2 Device Authorization Grant, plugin)
-- ---------------------------------------------------------------------------
CREATE TABLE device_flow_requests (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_code TEXT UNIQUE NOT NULL,
    user_code   TEXT UNIQUE NOT NULL,
    user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
    approved    BOOLEAN NOT NULL DEFAULT false,
    expires_at  TIMESTAMPTZ NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
CREATE INDEX flags_sprint_id_idx            ON flags (sprint_id);
CREATE INDEX flags_team_id_created_at_idx   ON flags (team_id, created_at DESC);
CREATE INDEX action_items_sprint_id_idx     ON action_items (sprint_id);
CREATE INDEX team_members_user_id_idx       ON team_members (user_id);
CREATE INDEX sessions_user_id_idx           ON sessions (user_id);
CREATE INDEX device_flow_requests_user_code_idx   ON device_flow_requests (user_code);
CREATE INDEX device_flow_requests_device_code_idx ON device_flow_requests (device_code);

COMMIT;
