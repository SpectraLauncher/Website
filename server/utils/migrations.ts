
import type pg from 'pg'

// ensureSchema() and ensureCatalogSchema() build the schema additively: every
// statement is CREATE TABLE IF NOT EXISTS or ALTER TABLE ADD COLUMN IF NOT
// EXISTS, so running them twice changes nothing. That works right up to the
// first destructive change, which cannot be expressed that way — a DROP has no
// idempotent form that is also safe, and there is nothing to tell a database
// that never had the column from one where it was deliberately removed.
//
// So: the ensure* pair stays the baseline, and everything destructive lives
// here as a numbered step applied once and recorded. Migrations run after the
// baseline, because a step that alters a table needs the table to exist.
//
// The registry is TypeScript rather than .sql files on disk on purpose. Nitro
// bundles the server, and files read at runtime are not part of that bundle
// unless they are declared as assets — a migration that works in dev and is
// missing in production is exactly the failure this is supposed to prevent.
//
// To add a migration: append an entry. Never edit or renumber an applied one —
// it has already run somewhere, and the recorded id is all that says so.
//
//   {
//     id: '002-short-name',
//     up: `ALTER TABLE ...`,
//     down: `ALTER TABLE ...`,
//   },
//
// `down` has to actually reverse `up`. Where that is impossible without losing
// data, say so in the SQL as a comment and reverse the structure at least.

export interface Migration {
  id: string
  up: string
  down: string
}

export const MIGRATIONS: readonly Migration[] = [
  {
    id: '001-drop-express-payment-tables',
    // Built for Express accounts and destination charges, replaced wholesale.
    // They only ever held two test seller rows, both already deleted.
    up: `
      DROP TABLE IF EXISTS payout_ledger;
      DROP TABLE IF EXISTS payout;
      DROP TABLE IF EXISTS purchase;
      DROP TABLE IF EXISTS seller;
    `,
    down: `
      CREATE TABLE IF NOT EXISTS seller (
        id                TEXT PRIMARY KEY,
        user_id           TEXT REFERENCES "user"(id) ON DELETE CASCADE,
        org_id            TEXT,
        stripe_account    TEXT NOT NULL,
        charges_enabled   BOOLEAN NOT NULL DEFAULT FALSE,
        payouts_enabled   BOOLEAN NOT NULL DEFAULT FALSE,
        details_submitted BOOLEAN NOT NULL DEFAULT FALSE,
        country           TEXT,
        created           BIGINT NOT NULL,
        updated           BIGINT NOT NULL,
        CONSTRAINT seller_one_subject CHECK (num_nonnulls(user_id, org_id) = 1)
      );
      CREATE UNIQUE INDEX IF NOT EXISTS uniq_seller_user ON seller (user_id) WHERE user_id IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS uniq_seller_org ON seller (org_id) WHERE org_id IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS uniq_seller_account ON seller (stripe_account);

      CREATE TABLE IF NOT EXISTS purchase (
        id         TEXT PRIMARY KEY,
        buyer_id   TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
        seller_id  TEXT REFERENCES seller(id) ON DELETE SET NULL,
        amount     INTEGER NOT NULL,
        currency   TEXT NOT NULL,
        fee        INTEGER NOT NULL,
        status     TEXT NOT NULL DEFAULT 'pending',
        session_id TEXT,
        intent_id  TEXT,
        created    BIGINT NOT NULL,
        completed  BIGINT
      );
      CREATE INDEX IF NOT EXISTS idx_purchase_buyer ON purchase (buyer_id, project_id);
      CREATE UNIQUE INDEX IF NOT EXISTS uniq_purchase_session ON purchase (session_id)
        WHERE session_id IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_purchase_status ON purchase (status, created);
      CREATE UNIQUE INDEX IF NOT EXISTS uniq_purchase_owned
        ON purchase (buyer_id, project_id) WHERE status = 'paid';
      CREATE UNIQUE INDEX IF NOT EXISTS uniq_purchase_open
        ON purchase (buyer_id, project_id) WHERE status = 'pending';

      CREATE TABLE IF NOT EXISTS payout_ledger (
        id        TEXT PRIMARY KEY,
        seller_id TEXT NOT NULL REFERENCES seller(id) ON DELETE CASCADE,
        kind      TEXT NOT NULL,
        amount    BIGINT NOT NULL,
        currency  TEXT NOT NULL,
        reference TEXT,
        note      TEXT NOT NULL DEFAULT '',
        created   BIGINT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_ledger_seller ON payout_ledger (seller_id, created DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS uniq_ledger_reference
        ON payout_ledger (seller_id, kind, reference) WHERE reference IS NOT NULL;

      CREATE TABLE IF NOT EXISTS payout (
        id        TEXT PRIMARY KEY,
        seller_id TEXT NOT NULL REFERENCES seller(id) ON DELETE CASCADE,
        amount    BIGINT NOT NULL,
        currency  TEXT NOT NULL,
        status    TEXT NOT NULL DEFAULT 'requested',
        note      TEXT NOT NULL DEFAULT '',
        requested BIGINT NOT NULL,
        settled   BIGINT
      );
      CREATE INDEX IF NOT EXISTS idx_payout_seller ON payout (seller_id, requested DESC);
    `,
  },
  {
    id: '002-one-featured-image-per-project',
    // The project page uses the featured image as its backdrop, so two of them
    // means the backdrop depends on which row comes back first. Nothing stopped
    // that until now, hence the cleanup before the index.
    up: `
      UPDATE project_gallery g SET featured = FALSE
      WHERE g.featured AND g.id <> (
        SELECT id FROM project_gallery
        WHERE project_id = g.project_id AND featured
        ORDER BY ordering, id
        LIMIT 1
      );

      CREATE UNIQUE INDEX IF NOT EXISTS uniq_gallery_featured
        ON project_gallery (project_id) WHERE featured;
    `,
    // Structure only. Which images were featured before the cleanup is not
    // recorded anywhere, so dropping the index cannot bring them back.
    down: `
      DROP INDEX IF EXISTS uniq_gallery_featured;
    `,
  },
  {
    id: '003-drop-payments',
    up: `
      DROP TABLE IF EXISTS payout_request, webhook_event, entitlement, ledger_entry, sale_item, sale,
        org_split, connected_account;
      ALTER TABLE project DROP COLUMN IF EXISTS price, DROP COLUMN IF EXISTS currency;
    `,
    down: `
      ALTER TABLE project ADD COLUMN IF NOT EXISTS price INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE project ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'EUR';

      CREATE TABLE IF NOT EXISTS connected_account (
        id                TEXT PRIMARY KEY,
        user_id           TEXT NOT NULL UNIQUE REFERENCES "user"(id) ON DELETE CASCADE,
        stripe_account    TEXT NOT NULL UNIQUE,
        country           TEXT,
        transfers_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        payouts_enabled   BOOLEAN NOT NULL DEFAULT FALSE,
        details_submitted BOOLEAN NOT NULL DEFAULT FALSE,
        requirements      JSONB   NOT NULL DEFAULT '{}',
        commission_override_bps INTEGER,
        created           BIGINT NOT NULL,
        updated           BIGINT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS org_split (
        org_id    TEXT NOT NULL,
        user_id   TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        share_bps INTEGER NOT NULL CHECK (share_bps >= 0 AND share_bps <= 10000),
        updated   BIGINT NOT NULL,
        PRIMARY KEY (org_id, user_id)
      );
      CREATE INDEX IF NOT EXISTS idx_org_split_user ON org_split (user_id);

      CREATE TABLE IF NOT EXISTS sale (
        id            TEXT PRIMARY KEY,
        buyer_id      TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        status        TEXT NOT NULL DEFAULT 'pending',
        currency      TEXT NOT NULL DEFAULT 'eur',
        total_minor   INTEGER NOT NULL,
        fee_minor     INTEGER NOT NULL,
        intent_id     TEXT,
        charge_id     TEXT,
        consent_at    BIGINT NOT NULL,
        consent_terms TEXT NOT NULL,
        created       BIGINT NOT NULL,
        paid          BIGINT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS uniq_sale_intent ON sale (intent_id)
        WHERE intent_id IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_sale_buyer ON sale (buyer_id, status);
      CREATE INDEX IF NOT EXISTS idx_sale_status ON sale (status, created);
      ALTER TABLE sale ALTER COLUMN buyer_id DROP NOT NULL;
      ALTER TABLE sale ADD COLUMN IF NOT EXISTS buyer_email TEXT;
      ALTER TABLE sale ADD COLUMN IF NOT EXISTS access_token TEXT;
      CREATE UNIQUE INDEX IF NOT EXISTS uniq_sale_token ON sale (access_token)
        WHERE access_token IS NOT NULL;

      CREATE TABLE IF NOT EXISTS sale_item (
        id             TEXT PRIMARY KEY,
        sale_id        TEXT NOT NULL REFERENCES sale(id) ON DELETE CASCADE,
        project_id     TEXT REFERENCES project(id) ON DELETE SET NULL,
        title          TEXT NOT NULL,
        seller_user_id TEXT REFERENCES "user"(id) ON DELETE SET NULL,
        seller_org_id  TEXT,
        price_minor    INTEGER NOT NULL,
        fee_minor      INTEGER NOT NULL,
        rate_bps       INTEGER NOT NULL,
        min_fee_minor  INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_sale_item_sale ON sale_item (sale_id);
      CREATE INDEX IF NOT EXISTS idx_sale_item_project ON sale_item (project_id);

      CREATE TABLE IF NOT EXISTS ledger_entry (
        id           TEXT PRIMARY KEY,
        user_id      TEXT REFERENCES "user"(id) ON DELETE SET NULL,
        sale_item_id TEXT REFERENCES sale_item(id) ON DELETE SET NULL,
        kind         TEXT NOT NULL,
        state        TEXT NOT NULL DEFAULT 'pending',
        share_bps    INTEGER,
        amount_minor BIGINT NOT NULL,
        transfer_id  TEXT,
        reference    TEXT,
        note         TEXT NOT NULL DEFAULT '',
        created      BIGINT NOT NULL,
        settled      BIGINT
      );
      CREATE INDEX IF NOT EXISTS idx_ledger_user ON ledger_entry (user_id, state);
      CREATE INDEX IF NOT EXISTS idx_ledger_item ON ledger_entry (sale_item_id);
      CREATE INDEX IF NOT EXISTS idx_ledger_due ON ledger_entry (state, created)
        WHERE state = 'pending';
      CREATE UNIQUE INDEX IF NOT EXISTS uniq_ledger_sale
        ON ledger_entry (sale_item_id, user_id, kind) WHERE sale_item_id IS NOT NULL;

      CREATE TABLE IF NOT EXISTS entitlement (
        user_id      TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        project_id   TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
        sale_item_id TEXT REFERENCES sale_item(id) ON DELETE SET NULL,
        granted      BIGINT NOT NULL,
        revoked      BIGINT,
        PRIMARY KEY (user_id, project_id)
      );
      CREATE INDEX IF NOT EXISTS idx_entitlement_project ON entitlement (project_id);

      CREATE TABLE IF NOT EXISTS webhook_event (
        id        TEXT PRIMARY KEY,
        type      TEXT NOT NULL,
        payload   JSONB NOT NULL,
        received  BIGINT NOT NULL,
        processed BIGINT,
        attempts  INTEGER NOT NULL DEFAULT 0,
        error     TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_webhook_unprocessed ON webhook_event (received)
        WHERE processed IS NULL;

      CREATE TABLE IF NOT EXISTS payout_request (
        id           TEXT PRIMARY KEY,
        user_id      TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        payout_id    TEXT,
        amount_minor BIGINT NOT NULL,
        status       TEXT NOT NULL DEFAULT 'requested',
        note         TEXT NOT NULL DEFAULT '',
        requested    BIGINT NOT NULL,
        settled      BIGINT
      );
      CREATE INDEX IF NOT EXISTS idx_payout_user ON payout_request (user_id, requested DESC);
    `,
  },
  {
    id: '004-remember-approval',
    up: `
      UPDATE project SET approved = COALESCE(published, updated)
      WHERE approved IS NULL AND status IN ('published', 'unlisted', 'archived');
    `,
    down: `
      UPDATE project SET approved = NULL;
    `,
  },
  {
    id: '005-addons-have-no-minecraft-fields',
    up: `
      UPDATE version SET loaders = '{}', game_versions = '{}'
      WHERE project_id IN (SELECT id FROM project WHERE type = 'addon');
      UPDATE project SET loaders = '{}', game_versions = '{}', environment = '{}'
      WHERE type = 'addon';
    `,
    down: `
      UPDATE version SET loaders = '{spectra}'
      WHERE project_id IN (SELECT id FROM project WHERE type = 'addon');
      UPDATE project SET loaders = '{spectra}', environment = '{client}'
      WHERE type = 'addon';
    `,
  },
  {
    // Bundles of decorations made on the website. The collections that were
    // written into the code before then become its first bundles.
    id: '006-decoration-bundles',
    up: `
      CREATE TABLE IF NOT EXISTS cosmetic_bundle (
        id       TEXT PRIMARY KEY,
        slug     TEXT NOT NULL UNIQUE,
        title    TEXT NOT NULL,
        summary  TEXT NOT NULL DEFAULT '',
        items    TEXT[] NOT NULL DEFAULT '{}',
        position INTEGER NOT NULL DEFAULT 0,
        created  BIGINT NOT NULL,
        updated  BIGINT NOT NULL
      );
      INSERT INTO cosmetic_bundle (id, slug, title, summary, items, position, created, updated)
      SELECT md5(b.slug), b.slug, b.title, b.summary,
        ARRAY(SELECT p.id FROM project p WHERE p.type = 'cosmetic'
          AND (p.meta->>'builtinId' = ANY(b.builtins) OR COALESCE(p.meta->'collections', '[]'::jsonb) ? b.slug)
          ORDER BY p.created),
        b.position, (extract(epoch FROM now()) * 1000)::bigint, (extract(epoch FROM now()) * 1000)::bigint
      FROM (VALUES
        ('christmas', 'Christmas', 'Candlelight, little reindeer and a little holiday magic.', ARRAY[]::text[], 0),
        ('arcana', 'Arcana', 'An ancient book, a celestial dragon and glowing runes.', ARRAY[]::text[], 1),
        ('crystal-and-glow', 'Crystal & glow', 'Crystals, violet wings and a luminous companion.', ARRAY['crystal_crown', 'moth_wings', 'wisp'], 2),
        ('stardust', 'Stardust', 'Keep the stars close, or leave them in your wake.', ARRAY['stardust_aura', 'stardust_trail'], 3),
        ('wild-side', 'A little wild', 'Add a fox tail and bring a friend along.', ARRAY['fox_tail', 'wisp'], 4)
      ) AS b(slug, title, summary, builtins, position)
      ON CONFLICT (slug) DO NOTHING;
    `,
    // Bundles made since are lost with the table.
    down: `DROP TABLE IF EXISTS cosmetic_bundle;`,
  },
  {
    // Selling decorations and bundles through Paddle. A purchase keeps the
    // decorations it covered when it was paid for, so editing a bundle later
    // neither takes them away nor hands out new ones.
    id: '007-cosmetic-purchases',
    up: `
      ALTER TABLE cosmetic_bundle ADD COLUMN IF NOT EXISTS price_minor INTEGER NOT NULL DEFAULT 0;
      CREATE TABLE IF NOT EXISTS cosmetic_purchase (
        transaction_id TEXT PRIMARY KEY,
        user_id        TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        kind           TEXT NOT NULL CHECK (kind IN ('item', 'bundle')),
        ref_id         TEXT NOT NULL,
        items          TEXT[] NOT NULL,
        amount_minor   INTEGER NOT NULL,
        currency       TEXT NOT NULL,
        status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'refunded')),
        created        BIGINT NOT NULL,
        updated        BIGINT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS cosmetic_purchase_owner ON cosmetic_purchase (user_id) WHERE status = 'completed';
    `,
    // Purchase records are lost with the table; Paddle still holds every transaction.
    down: `
      DROP TABLE IF EXISTS cosmetic_purchase;
      ALTER TABLE cosmetic_bundle DROP COLUMN IF EXISTS price_minor;
    `,
  },
  {
    // Promotional codes that make a number of decoration purchases free. Paddle can
    // only limit a discount overall, so the per-account limit lives here: every free
    // purchase takes a numbered slot, unique per account and per Minecraft profile,
    // so two checkouts opened at once cannot both take the last one.
    id: '008-decoration-promo-codes',
    up: `
      CREATE TABLE IF NOT EXISTS decoration_promo (
        code           TEXT PRIMARY KEY,
        free_purchases INTEGER NOT NULL CHECK (free_purchases BETWEEN 1 AND 20),
        expires        BIGINT,
        active         BOOLEAN NOT NULL DEFAULT TRUE,
        created        BIGINT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS decoration_promo_use (
        code           TEXT NOT NULL REFERENCES decoration_promo(code) ON DELETE CASCADE,
        slot           INTEGER NOT NULL,
        user_id        TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        mc_uuid        TEXT NOT NULL,
        transaction_id TEXT,
        claimed        BIGINT NOT NULL,
        PRIMARY KEY (code, user_id, slot),
        UNIQUE (code, mc_uuid, slot)
      );
    `,
    down: `
      DROP TABLE IF EXISTS decoration_promo_use;
      DROP TABLE IF EXISTS decoration_promo;
    `,
  },
  {
    // A decoration handed to an account by staff. Kept apart from purchases so a
    // refund takes back only what was paid for, and a grant survives it.
    id: '009-decoration-grants',
    up: `
      CREATE TABLE IF NOT EXISTS cosmetic_grant (
        user_id    TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        item_id    TEXT NOT NULL,
        granted_by TEXT REFERENCES "user"(id) ON DELETE SET NULL,
        granter    TEXT NOT NULL DEFAULT '',
        created    BIGINT NOT NULL,
        PRIMARY KEY (user_id, item_id)
      );
      CREATE INDEX IF NOT EXISTS cosmetic_grant_item ON cosmetic_grant (item_id);
      CREATE INDEX IF NOT EXISTS cosmetic_purchase_items ON cosmetic_purchase USING GIN (items);
    `,
    down: `
      DROP INDEX IF EXISTS cosmetic_purchase_items;
      DROP TABLE IF EXISTS cosmetic_grant;
    `,
  },
  {
    id: '010-creator-applications',
    up: `
      CREATE TABLE IF NOT EXISTS creator_application (
        user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
        project_url TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created BIGINT NOT NULL
      );
    `,
    down: `DROP TABLE IF EXISTS creator_application;`,
  },
  {
    id: '011-creator-messages',
    up: `
      CREATE TABLE IF NOT EXISTS creator_message (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        author_id TEXT REFERENCES "user"(id) ON DELETE SET NULL,
        from_staff BOOLEAN NOT NULL,
        body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
        nonce UUID NOT NULL,
        created BIGINT NOT NULL,
        UNIQUE (user_id, from_staff, nonce)
      );
      CREATE INDEX IF NOT EXISTS idx_creator_message_user_id ON creator_message (user_id, id DESC);
    `,
    down: `DELETE FROM notification WHERE kind IN ('creator_message', 'creator_reply'); DROP TABLE IF EXISTS creator_message;`,
  },
  {
    id: '012-unique-project-release-notices',
    up: `CREATE UNIQUE INDEX IF NOT EXISTS uniq_project_release_notice
      ON notification (user_id, project_id, (data->>'versionId'))
      WHERE kind = 'project_updated' AND data ? 'versionId';`,
    down: 'DROP INDEX IF EXISTS uniq_project_release_notice;',
  },
]

// Chosen once and never changed: two instances booting together must queue on
// the same number or they both run the same migration.
const LOCK_KEY = 8_147_205_311

async function ensureTable(pool: pg.Pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migration (
      id      TEXT PRIMARY KEY,
      applied BIGINT NOT NULL
    )
  `)
}

export async function appliedMigrations(pool: pg.Pool): Promise<string[]> {
  await ensureTable(pool)
  const res = await pool.query<{ id: string }>('SELECT id FROM schema_migration ORDER BY id')
  return res.rows.map(row => row.id)
}

// Postgres runs DDL inside transactions, so a migration that throws halfway
// leaves nothing behind — the schema and the record of it move together or not
// at all.
export async function runSchemaMigrations(pool: pg.Pool): Promise<string[]> {
  await ensureTable(pool)

  const client = await pool.connect()
  const ran: string[] = []

  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY])

    const done = new Set(
      (await client.query<{ id: string }>('SELECT id FROM schema_migration')).rows.map(r => r.id),
    )

    for (const migration of MIGRATIONS) {
      if (done.has(migration.id)) continue

      await client.query('BEGIN')
      try {
        // The current baseline already removed featured; an empty installation
        // must not run the old cleanup against a column that no longer exists.
        const retiredGalleryStep = migration.id === '002-one-featured-image-per-project'
          && !(await client.query(`SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'project_gallery' AND column_name = 'featured'`)).rowCount
        if (!retiredGalleryStep) await client.query(migration.up)
        await client.query(
          'INSERT INTO schema_migration (id, applied) VALUES ($1, $2)',
          [migration.id, Date.now()],
        )
        await client.query('COMMIT')
      }
      catch (e) {
        await client.query('ROLLBACK')
        throw new Error(`migration ${migration.id} failed: ${(e as Error).message}`, { cause: e })
      }

      ran.push(migration.id)
    }
  }
  finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => {})
    client.release()
  }

  return ran
}

export async function rollbackMigration(pool: pg.Pool, id: string): Promise<void> {
  const migration = MIGRATIONS.find(m => m.id === id)
  if (!migration) throw new Error(`no migration called ${id}`)

  await ensureTable(pool)

  const client = await pool.connect()
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY])
    await client.query('BEGIN')
    try {
      await client.query(migration.down)
      await client.query('DELETE FROM schema_migration WHERE id = $1', [id])
      await client.query('COMMIT')
    }
    catch (e) {
      await client.query('ROLLBACK')
      throw e
    }
  }
  finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => {})
    client.release()
  }
}
