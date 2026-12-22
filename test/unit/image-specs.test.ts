import { readFileSync, readdirSync } from 'node:fs'
import { join, sep } from 'node:path'

import { describe, expect, it } from 'vitest'

import { BANNER_HEIGHT, IMAGE_SPECS, specDimensions } from '../../shared/utils/image-specs'
import { MOVING_IMAGE_TYPES, STILL_IMAGE_TYPES, acceptedLabel } from '../../shared/utils/image-uploads'
import { CAPE_MAX_SCALE, CAPE_SOURCE_BYTES, CAPE_UPLOAD_BYTES } from '../../shared/utils/cape-design'

const read = (file: string) => readFileSync(file, 'utf8')

// A hint that disagrees with the server is worse than no hint: somebody sizes a
// banner to what the form promised and it comes back cropped. Each entry is
// checked against the endpoint it describes.
const ENDPOINTS: Record<keyof typeof IMAGE_SPECS, string> = {
  cosmeticTexture: 'server/utils/decoration-bundle.ts',
  capePhoto: 'shared/utils/cape-design.ts',
  capeTexture: 'server/utils/decoration-capes.ts',
  avatar: 'server/api/me/avatar.post.ts',
  banner: 'server/api/me/banner.post.ts',
  projectBanner: 'server/api/catalog/project/[slug]/banner.post.ts',
  projectIcon: 'server/api/catalog/project/[slug]/icon.post.ts',
  projectGallery: 'server/api/catalog/project/[slug]/gallery.post.ts',
  orgLogo: 'server/api/org/[slug]/logo.post.ts',
  badge: 'server/api/admin/badges/image.post.ts',
  postImage: 'server/api/admin/posts/[id]/image.post.ts',
}

describe('podpowiedzi zgadzaja sie z serwerem', () => {
  it.each(Object.keys(IMAGE_SPECS) as Array<keyof typeof IMAGE_SPECS>)('%s', (id) => {
    const spec = IMAGE_SPECS[id]
    const source = read(ENDPOINTS[id])
    if (id === 'capePhoto') { expect(spec.size).toBe(CAPE_MAX_SCALE * 22); expect(spec.maxMb * 1024 * 1024).toBe(CAPE_SOURCE_BYTES); return }
    if (id === 'capeTexture') { expect(source).toContain(`meta.width > ${spec.size}`); expect(spec.maxMb * 1024 * 1024).toBe(CAPE_UPLOAD_BYTES); return }
    if (id === 'cosmeticTexture') {
      expect(source).toContain(`TEXTURE_SIZE = ${spec.size}`)
      expect(source).toContain('TEXTURE_MAX_BYTES = 512 * 1024')
      expect(spec.maxMb).toBe(0.5)
      expect(spec.types).toEqual(['image/png'])
      return
    }

    const sizes = [...source.matchAll(/(?:size|SIZE|WIDTH)\s*[:=]\s*(\d+)/g)].map(m => Number(m[1]))
    expect(sizes, `${id}: brak rozmiaru w ${ENDPOINTS[id]}`).toContain(spec.size)

    // both shapes appear: N * 1024 * 1024 and, for the small ones, N * 1024
    const mb = /MAX_BYTES\s*=\s*(\d+)\s*\*\s*1024\s*\*\s*1024/.exec(source)
    const kb = /MAX_BYTES\s*=\s*(\d+)\s*\*\s*1024\b(?!\s*\*)/.exec(source)

    const declared = mb ? Number(mb[1]) : Number(kb?.[1]) / 1024
    expect(declared, `${id}: limit rozmiaru`).toBe(spec.maxMb)

    // GIF is offered exactly where the spec says an animation survives
    const takesGif = /MOVING_IMAGE_TYPES/.test(source)
    expect(takesGif, `${id}: typy`).toBe(spec.animated)
  })

  it('ksztalt tam, gdzie powierzchnia go ma; sam bok tam, gdzie nie', () => {
    // a banner is drawn in a shape, so the hint names both sides
    expect(specDimensions(IMAGE_SPECS.banner)).toBe('1920 × 560')
    expect(specDimensions(IMAGE_SPECS.projectBanner)).toBe('1920 × 560')

    expect(specDimensions(IMAGE_SPECS.avatar)).toBe('512 × 512')
    // a gallery shot keeps whatever shape it came in
    expect(specDimensions(IMAGE_SPECS.projectGallery)).toBe('1280')
  })

  it('oba banery sa rysowane na te sama wysokosc', () => {
    const backdrop = readFileSync('app/components/ui/Backdrop.vue', 'utf8')

    expect(backdrop).toContain(`max-h-[${BANNER_HEIGHT}px]`)
    expect(IMAGE_SPECS.banner.height).toBe(BANNER_HEIGHT)
    expect(IMAGE_SPECS.projectBanner.height).toBe(BANNER_HEIGHT)
  })

  it('animacja idzie w parze z przyjmowaniem gifow', () => {
    for (const [id, spec] of Object.entries(IMAGE_SPECS)) {
      const expected = id === 'cosmeticTexture' || id === 'capeTexture' ? ['image/png'] : spec.animated ? MOVING_IMAGE_TYPES : STILL_IMAGE_TYPES
      expect(spec.types, id).toEqual(expected)
    }
  })

  it('lista typow czyta sie po ludzku', () => {
    expect(acceptedLabel(STILL_IMAGE_TYPES)).toBe('webp, png, jpeg')
    expect(acceptedLabel(MOVING_IMAGE_TYPES)).toBe('webp, png, jpeg, gif')
  })
})

// Every place a picture can be chosen says what it will become. A form that
// stays silent is how somebody uploads a 3000px logo and finds it cropped.
describe('kazdy upload mowi, czego oczekuje', () => {
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
    .flatMap(entry => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]))

  // These inputs read a file in the browser or upload project archives.
  const NOT_IMAGE_UPLOADS = [
    'app/pages/tools/skin-editor.vue',
    'app/pages/tools/rank.vue',
    'app/pages/[type]/[slug]/settings/versions.vue',
    'app/pages/[type]/[slug]/settings/version/[version].vue',
    'app/components/ui/MarkdownEditor.vue',
    'app/pages/admin/catalog.vue',
    'app/components/decorations/AdminImport.vue',
  ]

  it('przy kazdym wyborze zdjecia jest podpowiedz', () => {
    const silent = walk('app')
      .filter(file => file.endsWith('.vue'))
      .map(file => file.split(sep).join('/'))
      .filter(file => !NOT_IMAGE_UPLOADS.includes(file))
      .filter(file => /type="file"/.test(readFileSync(file, 'utf8')))
      .filter(file => !/<UiUploadHint/.test(readFileSync(file, 'utf8')))

    expect(silent).toEqual([])
  })
})
