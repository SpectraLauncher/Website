import { execFileSync } from 'node:child_process'
import pg from 'pg'

// A throwaway Postgres in Docker, handed to server/utils/db through the same
// global the dev server caches its pool on, so q/one/exec talk to it unchanged.
export async function testPostgres() {
  const container = execFileSync('docker', ['run', '--detach', '--rm', '--publish', '127.0.0.1::5432',
    '--label', 'spectra.web-test=true', '--env', 'POSTGRES_PASSWORD=spectra-local-test', 'postgres:17-alpine'],
  { encoding: 'utf8', windowsHide: true }).trim()
  let pool: pg.Pool | null = null
  const close = async () => {
    await pool?.end()
    delete (globalThis as { __spectraPool?: pg.Pool }).__spectraPool
    execFileSync('docker', ['rm', '--force', container], { stdio: 'ignore', windowsHide: true })
  }
  try {
    const port = execFileSync('docker', ['port', container, '5432/tcp'], { encoding: 'utf8', windowsHide: true }).trim().split(':').at(-1)
    pool = new pg.Pool({ host: '127.0.0.1', port: Number(port), user: 'postgres', password: 'spectra-local-test', database: 'postgres' })
    for (let attempt = 0; ; attempt++) {
      try { await pool.query('SELECT 1'); break }
      catch (error) { if (attempt === 59) throw error; await new Promise(resolve => setTimeout(resolve, 250)) }
    }
    ;(globalThis as { __spectraPool?: pg.Pool }).__spectraPool = pool
    return { pool, close }
  }
  catch (error) { await close(); throw error }
}
