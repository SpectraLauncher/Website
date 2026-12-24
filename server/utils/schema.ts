
import { usePool } from './db'
import { COSMETICS_SCHEMA_SQL } from './cosmetics-schema'

export async function ensureSchema() {
  const pool = usePool()
  await pool.query(COSMETICS_SCHEMA_SQL)
  await pool.query(`
    -- Share codes. The pack itself lives in R2; only its key is here.
    CREATE TABLE IF NOT EXISTS shares (
      code        TEXT PRIMARY KEY,
      created     BIGINT NOT NULL,
      expires     BIGINT NOT NULL,
      name        TEXT,
      mc_version  TEXT,
      loader      TEXT,
      mods        INTEGER NOT NULL DEFAULT 0,
      size        BIGINT NOT NULL DEFAULT 0,
      downloads   INTEGER NOT NULL DEFAULT 0,
      owner_id    TEXT,
      instance_id TEXT,
      revision    INTEGER NOT NULL DEFAULT 1,
      object_key  TEXT,
      uploaded    BOOLEAN NOT NULL DEFAULT TRUE,
      pending_key TEXT,
      pending_at  BIGINT
    );
    CREATE INDEX IF NOT EXISTS idx_shares_expires ON shares(expires);
    CREATE INDEX IF NOT EXISTS idx_shares_owner ON shares(owner_id, instance_id);

    -- One private cloud snapshot per account. The ZIP lives in R2; only the
    -- current revision and an in-progress upload live in Postgres.
    CREATE TABLE IF NOT EXISTS launcher_cloud_sync (
      user_id      TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
      revision     BIGINT NOT NULL DEFAULT 0,
      object_key   TEXT,
      size         BIGINT NOT NULL DEFAULT 0,
      updated      BIGINT,
      pending_key  TEXT,
      pending_size BIGINT,
      pending_at   BIGINT
    );

    -- One row per pair, not per direction: requester_id remembers who asked.
    CREATE TABLE IF NOT EXISTS friendship (
      id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      requester_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      addressee_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      status       TEXT NOT NULL DEFAULT 'pending',
      created      BIGINT NOT NULL,
      UNIQUE (requester_id, addressee_id)
    );
    CREATE INDEX IF NOT EXISTS idx_friendship_addressee ON friendship(addressee_id, status);
    CREATE INDEX IF NOT EXISTS idx_friendship_requester ON friendship(requester_id, status);

    CREATE TABLE IF NOT EXISTS notification (
      id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      user_id    TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      kind       TEXT NOT NULL,
      actor_id   TEXT REFERENCES "user"(id) ON DELETE CASCADE,
      share_code TEXT,
      data       JSONB,
      read       BOOLEAN NOT NULL DEFAULT FALSE,
      created    BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_notification_user ON notification(user_id, id);

    -- Who a code was sent to, and which revision they installed.
    CREATE TABLE IF NOT EXISTS share_recipient (
      code              TEXT NOT NULL,
      user_id           TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      sent              BIGINT NOT NULL,
      imported_revision INTEGER,
      PRIMARY KEY (code, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_share_recipient_user ON share_recipient(user_id);
    -- A recipient with can_push may push new revisions of the same code.
    -- pending_by keeps two people from uploading over each other.
    ALTER TABLE share_recipient ADD COLUMN IF NOT EXISTS can_push BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE shares ADD COLUMN IF NOT EXISTS pending_by TEXT;
    ALTER TABLE shares ADD COLUMN IF NOT EXISTS pending_size BIGINT;

    -- Odznaki. Kolumna rule wybiera warunek z rejestru BADGE_RULES, a rule_value
    -- niesie jego parametr — liczbe, date albo tekst (patrz server/utils/badges.ts).
    CREATE TABLE IF NOT EXISTS badge (
      slug        TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image       TEXT,
      rule        TEXT NOT NULL DEFAULT 'manual',
      rule_value  TEXT,
      created     BIGINT NOT NULL
    );

    -- Para konto-odznaka jest kluczem, wiec ponowne przyznanie nie duplikuje
    -- wiersza i nie trzeba nigdzie sprawdzac, czy ktos juz ja ma.
    CREATE TABLE IF NOT EXISTS user_badge (
      user_id TEXT   NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      slug    TEXT   NOT NULL REFERENCES badge(slug) ON DELETE CASCADE,
      awarded BIGINT NOT NULL,
      PRIMARY KEY (user_id, slug)
    );
    CREATE INDEX IF NOT EXISTS idx_user_badge_slug ON user_badge(slug);

    -- Aktywnosc konta dzien po dniu, pod wykres na profilu publicznym.
    --
    -- Osobno od tabeli events, i to celowo: tamta jest anonimowa z zalozenia
    -- (losowy identyfikator instalacji, zero powiazania z kontem) i ma taka
    -- zostac. Tutaj wiemy, czyja jest aktywnosc, bo launcher wysyla ja z
    -- zalogowana sesja — dwa rozne kontrakty, dwie rozne tabele.
    --
    -- Kolumna day to 'YYYY-MM-DD' w UTC, ten sam ksztalt co w events, zeby dalo
    -- sie je kiedys zestawiac. Klucz na parze (konto, dzien) sprawia, ze dosylanie
    -- tego samego dnia dodaje, a nie duplikuje wierszy.
    CREATE TABLE IF NOT EXISTS user_activity (
      user_id  TEXT    NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      day      TEXT    NOT NULL,
      launches INTEGER NOT NULL DEFAULT 0,
      seconds  INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, day)
    );
    CREATE INDEX IF NOT EXISTS idx_user_activity_day ON user_activity(user_id, day DESC);

    -- Anonymous telemetry. No PII: a random per-install id and coarse counts.
    CREATE TABLE IF NOT EXISTS events (
      id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      ts         BIGINT NOT NULL,
      day        TEXT   NOT NULL,
      install_id TEXT   NOT NULL,
      event      TEXT   NOT NULL,
      version    TEXT,
      os         TEXT,
      arch       TEXT,
      locale     TEXT,
      props      JSONB
    );
    CREATE INDEX IF NOT EXISTS idx_events_day     ON events(day);
    CREATE INDEX IF NOT EXISTS idx_events_event   ON events(event);
    CREATE INDEX IF NOT EXISTS idx_events_install ON events(install_id);

    -- Crash reports a player chose to send. No install id and no address: the
    -- report must not lead back to the anonymous telemetry above or to a person.
    CREATE TABLE IF NOT EXISTS crash_reports (
      id        TEXT   PRIMARY KEY,
      created   BIGINT NOT NULL,
      signature TEXT   NOT NULL,
      title     TEXT   NOT NULL,
      version   TEXT,
      os        TEXT,
      arch      TEXT,
      mc        TEXT,
      loader    TEXT,
      code      INTEGER,
      report    TEXT   NOT NULL,
      log       TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_crash_reports_created   ON crash_reports(created);
    CREATE INDEX IF NOT EXISTS idx_crash_reports_signature ON crash_reports(signature, created DESC);

    -- Where a mod runs, decided by hand in the panel. The launcher trusts it
    -- over the mod's own file and its page.
    CREATE TABLE IF NOT EXISTS mod_side (
      mod_id      TEXT   PRIMARY KEY,
      name        TEXT   NOT NULL DEFAULT '',
      side        TEXT   NOT NULL CHECK (side IN ('client', 'server', 'both')),
      modrinth_id TEXT,
      updated     BIGINT NOT NULL
    );

    -- Discord. Written by the admin panel, read by the bot process in the
    -- dc-bot repo — the two never call each other, this database is the whole
    -- interface between them. Created here rather than there because this app
    -- is the one with a schema step, and the panel writes the config before the
    -- bot has any reason to read it.
    --
    -- Prefixed, because guild_config and tickets are far too generic to sit
    -- unqualified next to shares and events.
    CREATE TABLE IF NOT EXISTS discord_config (
      guild_id                TEXT PRIMARY KEY,
      log_channel             TEXT,
      ticket_category         TEXT,
      ticket_archive_category TEXT,
      ticket_panel_channel    TEXT,
      ticket_prefix           TEXT NOT NULL DEFAULT 'ticket-',
      ticket_open_embed       JSONB NOT NULL DEFAULT '{}',
      ticket_panel_embed      JSONB NOT NULL DEFAULT '{}'
    );

    -- Temporary voice channels, added after discord_config already existed.
    --
    -- These cannot go in the CREATE TABLE above. On a database that already has
    -- the table, IF NOT EXISTS skips the whole statement — so the columns would
    -- appear on a fresh install and nowhere else, which is exactly what
    -- happened: column "voice_hub" does not exist, in production only.
    --
    -- Any future column on a table that already exists needs its own ALTER for
    -- the same reason. ADD COLUMN IF NOT EXISTS is idempotent, so this is safe
    -- to run on every boot and safe on a fresh database too.
    ALTER TABLE discord_config ADD COLUMN IF NOT EXISTS voice_hub      TEXT;
    ALTER TABLE discord_config ADD COLUMN IF NOT EXISTS voice_category TEXT;
    ALTER TABLE discord_config ADD COLUMN IF NOT EXISTS release_channel TEXT;
    ALTER TABLE discord_config ADD COLUMN IF NOT EXISTS release_role    TEXT;

    -- One row per launcher release already announced. GitHub retries a webhook
    -- it thinks failed and lets you redeliver by hand, and neither should ping
    -- the server twice — the release id is the thing that must be unique.
    CREATE TABLE IF NOT EXISTS discord_releases (
      release_id TEXT PRIMARY KEY,
      tag        TEXT NOT NULL,
      posted     BIGINT NOT NULL
    );

    -- The channels that hub created. They are deleted the moment the last
    -- person leaves, so this table is a list of what is currently alive — and
    -- the only way to tell an auto-created channel from a permanent one.
    CREATE TABLE IF NOT EXISTS discord_temp_channels (
      channel_id TEXT PRIMARY KEY,
      guild_id   TEXT NOT NULL,
      owner_id   TEXT NOT NULL,
      created    BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_discord_temp_guild ON discord_temp_channels(guild_id);

    -- Roles that can see every ticket. Pinged when one opens.
    CREATE TABLE IF NOT EXISTS discord_ticket_roles (
      guild_id TEXT NOT NULL,
      role_id  TEXT NOT NULL,
      PRIMARY KEY (guild_id, role_id)
    );

    CREATE TABLE IF NOT EXISTS discord_tickets (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      guild_id        TEXT NOT NULL,
      channel_id      TEXT NOT NULL UNIQUE,
      user_id         TEXT NOT NULL,
      topic           TEXT,
      status          TEXT NOT NULL DEFAULT 'open',
      -- The channel is renamed and archived on close, so the transcript is the
      -- only durable record of what was actually said.
      transcript_html TEXT,
      created         BIGINT NOT NULL,
      closed          BIGINT,
      closed_by       TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_discord_tickets_open ON discord_tickets(guild_id, status);
    CREATE INDEX IF NOT EXISTS idx_discord_tickets_user ON discord_tickets(guild_id, user_id);

    CREATE TABLE IF NOT EXISTS discord_warnings (
      id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      guild_id     TEXT NOT NULL,
      user_id      TEXT NOT NULL,
      moderator_id TEXT NOT NULL,
      reason       TEXT,
      created      BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_discord_warnings_user ON discord_warnings(guild_id, user_id);

    -- One row per guild per direction. embed_json is a Discord embed as the
    -- panel's editor produced it; the bot substitutes {username} and friends at
    -- send time rather than storing anything resolved.
    CREATE TABLE IF NOT EXISTS discord_welcome (
      guild_id     TEXT NOT NULL,
      event_type   TEXT NOT NULL,
      enabled      BOOLEAN NOT NULL DEFAULT FALSE,
      channel_id   TEXT,
      message_type TEXT NOT NULL DEFAULT 'text',
      content      TEXT NOT NULL DEFAULT '',
      embed_json   JSONB NOT NULL DEFAULT '{}',
      PRIMARY KEY (guild_id, event_type)
    );
  `)

  const narrow = await pool.query(`
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user' AND column_name = 'lastSeen' AND data_type = 'integer'
  `)
  if (narrow.rowCount) {
    await pool.query('ALTER TABLE "user" ALTER COLUMN "lastSeen" TYPE BIGINT')
  }

  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS uniq_user_mc_uuid ON "user"("mcUuid")
    WHERE "mcUuid" IS NOT NULL
  `)

  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS uniq_notification_moment
      ON notification(user_id, kind, created)
  `)

  await pool.query(`
    ALTER TABLE "user" ADD COLUMN IF NOT EXISTS bio TEXT;
    ALTER TABLE "user" ADD COLUMN IF NOT EXISTS notification_prefs JSONB;
    ALTER TABLE "user" ADD COLUMN IF NOT EXISTS locale TEXT;
    ALTER TABLE "user" ADD COLUMN IF NOT EXISTS limits JSONB;
  `)

  await pool.query(`
    -- Background work. In the database rather than in memory so a restart does
    -- not drop it and several replicas can share one line.
    CREATE TABLE IF NOT EXISTS job (
      id         TEXT PRIMARY KEY,
      kind       TEXT NOT NULL,
      payload    JSONB NOT NULL DEFAULT '{}',
      status     TEXT NOT NULL DEFAULT 'pending',
      attempts   INTEGER NOT NULL DEFAULT 0,
      run_after  BIGINT NOT NULL,
      locked_by  TEXT,
      locked_at  BIGINT,
      last_error TEXT,
      created    BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_job_claim ON job (status, run_after);
  `)

  await pool.query(`
    -- One direction, and never shown to the blocked person.
    CREATE TABLE IF NOT EXISTS user_block (
      user_id    TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      blocked_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      created    BIGINT NOT NULL,
      PRIMARY KEY (user_id, blocked_id)
    );
  `)

  await pool.query(`
    -- Personal access tokens. Only the hash is stored, exactly like a password:
    -- a database dump must not hand over live credentials.
    CREATE TABLE IF NOT EXISTS access_token (
      id         TEXT PRIMARY KEY,
      user_id    TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      name       TEXT NOT NULL,
      hint       TEXT NOT NULL DEFAULT '',
      token_hash TEXT NOT NULL UNIQUE,
      scopes     BIGINT NOT NULL DEFAULT 0,
      expires    BIGINT,
      last_used  BIGINT,
      created    BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_access_token_user ON access_token (user_id, created DESC);
  `)

  await pool.query(`
    -- A token issued through OAuth belongs to a client as well as to a person,
    -- so withdrawing consent can take exactly those tokens with it.
    ALTER TABLE access_token ADD COLUMN IF NOT EXISTS client_id TEXT;

    CREATE TABLE IF NOT EXISTS oauth_client (
      id            TEXT PRIMARY KEY,
      owner_id      TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      name          TEXT NOT NULL,
      icon          TEXT,
      secret_hash   TEXT NOT NULL,
      redirect_uris TEXT[] NOT NULL DEFAULT '{}',
      max_scopes    BIGINT NOT NULL DEFAULT 0,
      token_days    INTEGER NOT NULL DEFAULT 30,
      created       BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_oauth_client_owner ON oauth_client (owner_id);

    -- What one person agreed to give one application.
    CREATE TABLE IF NOT EXISTS oauth_grant (
      client_id TEXT NOT NULL REFERENCES oauth_client(id) ON DELETE CASCADE,
      user_id   TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      scopes    BIGINT NOT NULL DEFAULT 0,
      created   BIGINT NOT NULL,
      PRIMARY KEY (client_id, user_id)
    );

    -- Ten minutes, one use. Only the hash is kept, as with any credential.
    CREATE TABLE IF NOT EXISTS oauth_code (
      code_hash    TEXT PRIMARY KEY,
      client_id    TEXT NOT NULL REFERENCES oauth_client(id) ON DELETE CASCADE,
      user_id      TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      scopes       BIGINT NOT NULL DEFAULT 0,
      redirect_uri TEXT NOT NULL,
      expires      BIGINT NOT NULL,
      created      BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_oauth_code_expiry ON oauth_code (expires);

    ALTER TABLE oauth_client ADD COLUMN IF NOT EXISTS token_days INTEGER NOT NULL DEFAULT 30;
    ALTER TABLE "user" ADD COLUMN IF NOT EXISTS links JSONB NOT NULL DEFAULT '{}';
    -- The wide picture behind a profile, the way a project wears its feature
    -- image. Null is the normal state and the page falls back to the site's own.
    ALTER TABLE "user" ADD COLUMN IF NOT EXISTS banner TEXT;
    -- Friends who may see that this person is playing. Null means all of them.
    ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "playingFor" TEXT[];
  `)
}

// Admin is a column, not an e-mail address. `ADMIN_EMAILS` only seeds the very
// first admin on a database that has none; after that the column is the truth
// and changing the environment variable does nothing.
export async function ensureAdminRole(): Promise<number> {
  const pool = usePool()
  await pool.query('ALTER TABLE "user" ADD COLUMN IF NOT EXISTS role TEXT')

  // The gate is the owner, not staff in general. A database that already had an
  // admin from before roles existed has nobody at the top, and only the owner
  // hands out roles or moves platform policy — so gating on "any staff" would
  // leave that deployment permanently unable to appoint one.
  const existing = await pool.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM "user" WHERE role = 'owner'`)
  if (existing.rows[0]!.n > 0) return 0

  const emails = bootstrapAdminEmails()
  const promoted = await pool.query(
    `UPDATE "user" SET role = 'owner' WHERE lower(email) = ANY($1)`, [emails])

  if (!promoted.rowCount) {
    console.warn('[db] no owner yet and none of ADMIN_EMAILS ('
      + `${emails.join(', ')}) matches a registered address. Sign up with one of them, or run:`
      + `\n      UPDATE "user" SET role = 'owner' WHERE username = '<your-username>';`)
  }
  return promoted.rowCount ?? 0
}

export async function ensureAccountIssuer() {
  const pool = usePool()

  const table = await pool.query(`
    SELECT 1 FROM information_schema.tables WHERE table_name = 'account'
  `)
  if (!table.rowCount) return

  const column = await pool.query(`
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'account' AND column_name = 'issuer'
  `)
  if (column.rowCount) return

  await pool.query('ALTER TABLE account ADD COLUMN issuer TEXT')

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    await client.query(`UPDATE account SET issuer = 'local:credential' WHERE "providerId" = 'credential'`)
    await client.query(`UPDATE account SET issuer = 'https://accounts.google.com' WHERE "providerId" = 'google'`)
    await client.query(`
      UPDATE account SET issuer = 'local:oauth:' || "providerId"
      WHERE "providerId" NOT IN ('credential', 'google', 'microsoft')
    `)

    const ms = await client.query<{ id: string, idToken: string | null }>(
      `SELECT id, "idToken" FROM account WHERE "providerId" = 'microsoft'`
    )
    for (const row of ms.rows) {
      const claims = decodeJwtClaims(row.idToken)
      const iss = typeof claims?.iss === 'string' ? claims.iss : null
      const oid = typeof claims?.oid === 'string' ? claims.oid : null
      if (!iss || !oid) {
        console.error(`[db] account ${row.id}: microsoft row has no usable id_token — cannot derive issuer/oid`)
        continue
      }
      await client.query('UPDATE account SET issuer = $1, "accountId" = $2 WHERE id = $3', [iss, oid, row.id])
    }

    const blank = await client.query('SELECT count(*)::int AS n FROM account WHERE issuer IS NULL')
    if (blank.rows[0]!.n > 0) {
      throw new Error(`${blank.rows[0]!.n} account row(s) have no issuer — refusing to finish the migration`)
    }

    const dupes = await client.query<{ issuer: string, accountId: string, n: number }>(`
      SELECT issuer, "accountId", count(*)::int AS n FROM account
      GROUP BY issuer, "accountId" HAVING count(*) > 1
    `)
    if (dupes.rowCount) {
      const list = dupes.rows.map(d => `${d.issuer} / ${d.accountId} (${d.n}x)`).join(', ')
      throw new Error(`identity collisions after backfill: ${list}`)
    }

    await client.query('ALTER TABLE account ALTER COLUMN issuer SET NOT NULL')
    await client.query('CREATE UNIQUE INDEX IF NOT EXISTS "account_issuer_accountId_uidx" ON account (issuer, "accountId")')

    await client.query('COMMIT')
    console.info(`[db] backfilled account.issuer for better-auth 1.7 (${ms.rowCount} microsoft row(s) re-keyed to oid)`)
  } catch (e) {
    await client.query('ROLLBACK')
    await pool.query('ALTER TABLE account DROP COLUMN IF EXISTS issuer')
    throw e
  } finally {
    client.release()
  }
}

function decodeJwtClaims(token: string | null): Record<string, unknown> | null {
  const part = token?.split('.')[1]
  if (!part) return null
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
  } catch {
    return null
  }
}
