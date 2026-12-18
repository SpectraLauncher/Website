import { createHmac } from 'node:crypto'

// The code a claimant puts somewhere only the real author can write. Derived,
// not stored, so the form can show it before the claim exists, and tied to
// both the person and the project so one code proves nothing anywhere else.
export function claimCode(userId: string, projectId: string): string {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret) throw createError({ statusCode: 500, statusMessage: 'no signing secret' })
  const digest = createHmac('sha256', secret).update(`claim:${userId}:${projectId}`).digest('hex')
  return `spectra-claim-${digest.slice(0, 16)}`
}

// Registry: where a claimant may point, and the plain text behind that page
// which the server reads. Only these hosts are ever fetched, and the address is
// rebuilt from the matched parts, so a claim cannot steer the server anywhere
// else. To add a host: one entry, a pattern for the page people paste and the
// raw address it maps to.
//   { pattern: /^https:\/\/codeberg\.org\/([\w.-]+)\/([\w.-]+)\/?$/,
//     raw: ([, owner, repo]) => `https://codeberg.org/${owner}/${repo}/raw/branch/main/README.md` },
const PROOF_SOURCES: Array<{ pattern: RegExp, raw: (match: RegExpMatchArray) => string }> = [
  {
    pattern: /^https:\/\/modrinth\.com\/(?:mod|plugin|modpack|resourcepack|shader|datapack|project)\/([\w.-]+)\/?$/,
    raw: ([, slug]) => `https://api.modrinth.com/v2/project/${slug}`,
  },
  {
    pattern: /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/,
    raw: ([, owner, repo]) => `https://raw.githubusercontent.com/${owner}/${repo}/HEAD/README.md`,
  },
  {
    pattern: /^https:\/\/gitlab\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/,
    raw: ([, owner, repo]) => `https://gitlab.com/${owner}/${repo}/-/raw/HEAD/README.md`,
  },
]

const MAX_PROOF_BYTES = 1024 * 1024

export function proofSource(url: string): string | null {
  for (const source of PROOF_SOURCES) {
    const match = url.trim().match(source.pattern)
    if (match) return source.raw(match)
  }
  return null
}

/** true when the code is there, false when it is not, null when the page could not be read. */
export async function checkProof(url: string, code: string): Promise<boolean | null> {
  const raw = proofSource(url)
  if (!raw) return null
  try {
    const res = await fetch(raw, {
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
      headers: { 'user-agent': 'spectra-ownership-check' },
    })
    if (!res.ok) return null
    if (Number(res.headers.get('content-length')) > MAX_PROOF_BYTES) return null
    const text = (await res.text()).slice(0, MAX_PROOF_BYTES)
    return text.includes(code)
  }
  catch {
    return null
  }
}
