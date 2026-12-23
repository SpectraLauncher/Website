import { usePool } from './db'

export const DECORATIONS_SCHEMA_SQL = `
  CREATE UNIQUE INDEX IF NOT EXISTS uniq_builtin_cosmetic ON project ((meta->>'builtinId')) WHERE type = 'cosmetic' AND meta ? 'builtinId';
  CREATE TABLE IF NOT EXISTS cosmetic_creator (
    user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
    approved_by TEXT NOT NULL REFERENCES "user"(id),
    created BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cosmetic_blob (
    sha512 TEXT PRIMARY KEY,
    content BYTEA NOT NULL,
    created BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cosmetic_wardrobe (
    user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
    wear TEXT[] NOT NULL DEFAULT '{}',
    revision INTEGER NOT NULL DEFAULT 0,
    updated BIGINT NOT NULL
  );
  ALTER TABLE cosmetic_wardrobe ADD COLUMN IF NOT EXISTS settings JSONB NOT NULL DEFAULT '{}'::jsonb;
  CREATE TABLE IF NOT EXISTS cosmetic_outfit (
    user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    wear TEXT[] NOT NULL,
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    created BIGINT NOT NULL,
    PRIMARY KEY (user_id, id)
  );
  CREATE TABLE IF NOT EXISTS cosmetic_cape_upload (
    user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    sha512 TEXT NOT NULL,
    object_key TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    created BIGINT NOT NULL,
    PRIMARY KEY (user_id, sha512)
  );
`

export async function ensureDecorationsSchema() {
  await usePool().query(DECORATIONS_SCHEMA_SQL)
}
