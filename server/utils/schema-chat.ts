import { usePool } from './db'

/**
 * Conversations between friends.
 *
 * Message bodies and group names are ciphertext (see chat-crypto.ts), so a
 * database dump on its own does not hand over what people wrote.
 */
export async function ensureChatSchema() {
  await usePool().query(`
    CREATE TABLE IF NOT EXISTS chat (
      id       TEXT PRIMARY KEY,
      kind     TEXT NOT NULL,
      name     BYTEA,
      owner_id TEXT REFERENCES "user"(id) ON DELETE SET NULL,
      -- Both user ids in order, so two people can only ever have one chat.
      dm_key   TEXT UNIQUE,
      created  BIGINT NOT NULL,
      updated  BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_member (
      chat_id   TEXT NOT NULL REFERENCES chat(id) ON DELETE CASCADE,
      user_id   TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      joined    BIGINT NOT NULL,
      -- The last message before they joined: what was said earlier was not
      -- said to them.
      from_id   BIGINT NOT NULL DEFAULT 0,
      last_read BIGINT NOT NULL DEFAULT 0,
      PRIMARY KEY (chat_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_chat_member_user ON chat_member (user_id);

    CREATE TABLE IF NOT EXISTS chat_message (
      id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      chat_id   TEXT NOT NULL REFERENCES chat(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      kind      TEXT NOT NULL DEFAULT 'text',
      -- NULL once the author deleted it.
      body      BYTEA,
      created   BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_chat_message_chat ON chat_message (chat_id, id);

    ALTER TABLE chat_message ADD COLUMN IF NOT EXISTS reply_to BIGINT REFERENCES chat_message(id) ON DELETE SET NULL;
    -- A pack sent as a message. Only the code: the pack itself lives in shares.
    ALTER TABLE chat_message ADD COLUMN IF NOT EXISTS share_code TEXT;
    CREATE INDEX IF NOT EXISTS idx_chat_message_reply ON chat_message (reply_to) WHERE reply_to IS NOT NULL;

    -- Everything one person put under one message, as one sealed list.
    CREATE TABLE IF NOT EXISTS chat_reaction (
      message_id BIGINT NOT NULL REFERENCES chat_message(id) ON DELETE CASCADE,
      user_id    TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      emoji      BYTEA NOT NULL,
      PRIMARY KEY (message_id, user_id)
    );
  `)
}
