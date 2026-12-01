export const COSMETICS_SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS cosmetic_profile (
    uuid UUID PRIMARY KEY,
    wear TEXT[] NOT NULL DEFAULT '{}',
    last_seen BIGINT NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS cosmetic_session (
    token_hash TEXT PRIMARY KEY,
    uuid UUID NOT NULL REFERENCES cosmetic_profile(uuid) ON DELETE CASCADE,
    expires BIGINT NOT NULL,
    owner_id TEXT REFERENCES "user"(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_cosmetic_session_expires ON cosmetic_session(expires);
  CREATE INDEX IF NOT EXISTS idx_cosmetic_session_uuid ON cosmetic_session(uuid);
`
