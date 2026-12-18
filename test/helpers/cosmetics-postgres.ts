import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import pg from 'pg'
import { COSMETICS_SCHEMA_SQL } from '../../server/utils/cosmetics-schema'
import { MIGRATIONS } from '../../server/utils/migrations'

export async function cosmeticsPostgres() {
  const container = execFileSync('docker', ['run', '--detach', '--rm', '--publish', '127.0.0.1::5432',
    '--label', 'spectra.cosmetics-test=true', '--env', 'POSTGRES_PASSWORD=spectra-local-test', 'postgres:17-alpine'],
  { encoding: 'utf8', windowsHide: true }).trim()
  let pool: pg.Pool | null = null
  const close = async () => {
    await pool?.end()
    execFileSync('docker', ['rm', '--force', container], { stdio: 'ignore', windowsHide: true })
  }
  try {
    const port = execFileSync('docker', ['port', container, '5432/tcp'], { encoding: 'utf8', windowsHide: true }).trim().split(':').at(-1)
    pool = new pg.Pool({ host: '127.0.0.1', port: Number(port), user: 'postgres', password: 'spectra-local-test', database: 'postgres' })
    for (let attempt = 0; ; attempt++) {
      try { await pool.query('SELECT 1'); break }
      catch (error) { if (attempt === 59) throw error; await new Promise(resolve => setTimeout(resolve, 250)) }
    }
    await pool.query('CREATE TABLE "user" (id TEXT PRIMARY KEY, role TEXT, banned BOOLEAN DEFAULT FALSE); INSERT INTO "user"(id, role) VALUES (\'game-test-admin\', \'admin\')')
    await pool.query(COSMETICS_SCHEMA_SQL)
    await pool.query(COSMETICS_SCHEMA_SQL)
    // The website wardrobe whose decoration options the game state reads.
    await pool.query(`CREATE TABLE cosmetic_wardrobe (user_id TEXT PRIMARY KEY, wear TEXT[] NOT NULL DEFAULT '{}',
      revision INTEGER NOT NULL DEFAULT 0, updated BIGINT NOT NULL DEFAULT 0, settings JSONB NOT NULL DEFAULT '{}'::jsonb)`)
    // The columns of the publication tables the game's model and cape files are served from.
    await pool.query(`CREATE TABLE project (id TEXT PRIMARY KEY, type TEXT NOT NULL, status TEXT NOT NULL);
      CREATE TABLE version (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES project(id), created BIGINT NOT NULL DEFAULT 0);
      CREATE TABLE version_file (id TEXT PRIMARY KEY, version_id TEXT NOT NULL REFERENCES version(id), sha512 TEXT NOT NULL, is_primary BOOLEAN NOT NULL DEFAULT TRUE);
      CREATE TABLE cosmetic_blob (sha512 TEXT PRIMARY KEY, content BYTEA NOT NULL);
      CREATE TABLE cosmetic_cape_upload (user_id TEXT NOT NULL, sha512 TEXT NOT NULL, PRIMARY KEY (user_id, sha512));
      CREATE TABLE cosmetic_bundle (id TEXT PRIMARY KEY)`)
    // Purchases exactly as the migration makes them.
    for (const id of ['007-cosmetic-purchases', '009-decoration-grants']) await pool.query(MIGRATIONS.find(migration => migration.id === id)!.up)
    for (const [letter, uuid] of [['h', '3c5ae9e3-4797-4f36-a037-b32f7977cf02'], ['g', 'c157afbf-d3ae-3ee2-a8ed-c832d4745939']]) {
      await pool.query('INSERT INTO cosmetic_profile(uuid) VALUES ($1)', [uuid])
      await pool.query('INSERT INTO cosmetic_session(token_hash, uuid, expires, owner_id) VALUES ($1, $2, $3, $4)',
        [createHash('sha256').update(letter!.repeat(43)).digest('hex'), uuid, Date.now() + 600_000, 'game-test-admin'])
    }
    return { pool, close }
  } catch (error) { await close(); throw error }
}
