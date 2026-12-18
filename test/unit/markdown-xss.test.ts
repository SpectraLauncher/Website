import { describe, expect, it } from 'vitest'

import { renderMarkdown, youtubeId } from '../../app/utils/markdown'

// Project descriptions, organization readmes and text from strangers go through
// this renderer straight into v-html. It is the only thing standing between them
// and code running on the page.
describe('renderMarkdown nie wpuszcza kodu', () => {
  it('surowy HTML jest escapowany, nie wykonywany', () => {
    const out = renderMarkdown('<script>alert(1)</script>')
    expect(out).not.toContain('<script>')
    expect(out).toContain('&lt;script&gt;')
  })

  it('atrybuty zdarzen nie staja sie atrybutami', () => {
    for (const payload of ['<img src=x onerror=alert(1)>', '<IMG SRC=x OnError="alert(1)">', '<details open ontoggle=alert(1)>', '<a href="#" onclick="x">a</a>', '<svg onload=alert(1)>']) {
      expect(renderMarkdown(payload).toLowerCase(), payload).not.toMatch(/<[a-z]+[^>]*\son[a-z]+=/)
    }
  })

  it('iframe spoza YouTube traci adres, object i embed w ogole nie przechodza', () => {
    for (const payload of ['<iframe src="//evil"></iframe>', '<iframe src="https://evil.com/embed/dQw4w9WgXcQ"></iframe>', '<iframe srcdoc="<script>alert(1)</script>"></iframe>']) {
      const out = renderMarkdown(payload).toLowerCase()
      expect(out, payload).not.toContain('evil')
      expect(out, payload).not.toContain('srcdoc')
    }
    for (const payload of ['<object data="//evil"></object>', '<embed src="//evil">', '<form action="//evil"><input name="password"></form>', '<style>body{display:none}</style>', '<meta http-equiv="refresh" content="0;url=//evil">']) {
      const out = renderMarkdown(payload).toLowerCase()
      for (const tag of ['<object', '<embed', '<form', '<input', '<style', '<meta']) expect(out, payload).not.toContain(tag)
    }
  })

  it('javascript: nie przechodzi tez przez surowy HTML', () => {
    for (const payload of ['<a href="javascript:alert(1)">x</a>', '<a href="JaVaScRiPt:alert(1)">x</a>', '<a href="&#106;avascript:alert(1)">x</a>', '<img src="javascript:alert(1)">', '<a href="data:text/html,<script>alert(1)</script>">x</a>']) {
      const out = renderMarkdown(payload).toLowerCase()
      expect(out, payload).not.toMatch(/(href|src)="\s*(javascript|data:text)/)
      expect(out, payload).not.toContain('<script')
    }
  })

  it('styl tylko wyrownanie, plywanie i pikselowe skalowanie; bez klas i id', () => {
    const out = renderMarkdown('<img src="https://x/a.png" style="float:right;position:fixed" class="fixed inset-0" id="__nuxt">')
    expect(out).toContain('style="float:right;"')
    expect(out).not.toContain('position')
    expect(renderMarkdown('<img src="https://x/a.png" style="float:left;background:url(javascript:x)">')).not.toContain('javascript')
    expect(out).not.toContain('class=')
    expect(out).not.toContain('id=')
  })

  it('javascript: w linku nie zostaje adresem', () => {
    for (const payload of [
      '[klik](javascript:alert(1))',
      '[klik](JaVaScRiPt:alert(1))',
      '[klik](vbscript:msgbox(1))',
      '[klik](data:text/html,<script>alert(1)</script>)',
    ]) {
      const out = renderMarkdown(payload)
      expect(out.toLowerCase(), payload).not.toContain('href="javascript:')
      expect(out.toLowerCase(), payload).not.toContain('href="vbscript:')
      expect(out.toLowerCase(), payload).not.toContain('href="data:text/html')
    }
  })

  it('javascript: w obrazku nie zostaje zrodlem', () => {
    const out = renderMarkdown('![x](javascript:alert(1))')
    expect(out.toLowerCase()).not.toContain('src="javascript:')
  })

  it('zwykly link dostaje rel i target', () => {
    const out = renderMarkdown('[a](https://example.com)')
    expect(out).toContain('rel="nofollow ugc noopener noreferrer"')
    expect(out).toContain('target="_blank"')
  })

  it('autolinkowany adres tez dostaje rel', () => {
    expect(renderMarkdown('https://example.com')).toContain('nofollow ugc noopener noreferrer')
  })

  it('obrazek nie wysyla referrera', () => {
    const out = renderMarkdown('![a](https://example.com/a.png)')
    expect(out).toContain('referrerpolicy="no-referrer"')
    expect(out).toContain('loading="lazy"')
  })
})

// markdown-it decodes a punycode hostname back to Unicode for display, so a bare
// address renders as a lookalike while linking to the real one. The address is
// what a reader judges before clicking.
describe('a link reads as the place it goes', () => {
  const homograph = 'https://xn--pple-43d.com/'

  it('an autolinked address is shown as it will be visited', () => {
    const out = renderMarkdown(homograph)
    expect(out).toContain(`>${homograph}<`)
    expect(out).not.toContain('аpple.com')
  })

  it('the address itself is untouched', () => {
    expect(renderMarkdown(homograph)).toContain(`href="${homograph}"`)
  })

  it('an ordinary address still reads normally', () => {
    const out = renderMarkdown('https://example.com/a')
    expect(out).toContain('>https://example.com/a<')
  })
})

describe('osadzony film', () => {
  it('sam link w linijce staje sie odtwarzaczem', () => {
    const html = renderMarkdown('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
    expect(html).toContain('youtube-nocookie.com/embed/dQw4w9WgXcQ')
    expect(html).toContain('<iframe')
  })

  it('rozpoznaje skrocony adres i shorts', () => {
    expect(youtubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(youtubeId('https://youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30')).toBe('dQw4w9WgXcQ')
  })

  // The whole safety of this is that nothing from the source reaches an
  // attribute: only an eleven-character id gets through, and the URL is built
  // from it here.
  it('nie przepuszcza niczego, co nie jest identyfikatorem', () => {
    expect(youtubeId('https://youtube.com/watch?v=../../evil')).toBeNull()
    expect(youtubeId('https://youtube.com/watch?v="onload=alert(1)')).toBeNull()
    expect(youtubeId('https://evil.com/watch?v=dQw4w9WgXcQ')).toBeNull()
    expect(youtubeId('https://youtube.com/watch?v=short')).toBeNull()
  })

  it('link w srodku zdania zostaje linkiem', () => {
    const html = renderMarkdown('zobacz https://youtu.be/dQw4w9WgXcQ tutaj')
    expect(html).not.toContain('<iframe')
    expect(html).toContain('<a href')
  })

  it('iframe autora z YouTube gra przez youtube-nocookie i zachowuje czas startu', () => {
    expect(renderMarkdown('<iframe width="560" src="https://www.youtube.com/embed/dQw4w9WgXcQ?start=10&end=20" allowfullscreen></iframe>'))
      .toContain('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=10&amp;end=20"')
  })
})

describe('HTML, ktorego uzywaja opisy z Modrinth', () => {
  it('przepuszcza center, details, summary, br, listy, linki i obrazki z wyrownaniem', () => {
    const out = renderMarkdown([
      '<center><img src="https://cdn.modrinth.com/data/a/b.png" align="center" width="128" alt="logo"></center>',
      '',
      '<details><summary>Changelog</summary>',
      '',
      '* one',
      '',
      '</details>',
      '',
      'first<br/>second',
      '',
      '<ul><li><a href="https://modrinth.com/mod/x">x</a></li></ul>',
    ].join('\n'))
    expect(out).toContain('<center>')
    expect(out).toContain('<img loading="lazy" referrerpolicy="no-referrer" src="https://cdn.modrinth.com/data/a/b.png" align="center" width="128" alt="logo">')
    expect(out).toContain('<details><summary>Changelog</summary>')
    expect(out).toContain('<li>one</li>')
    expect(out).toContain('first<br />second')
    expect(out).toContain('<a rel="nofollow ugc noopener noreferrer" target="_blank" href="https://modrinth.com/mod/x">x</a>')
  })

  it('link z surowego HTML zawsze otwiera sie bez dostepu do strony, cokolwiek wpisal autor', () => {
    const out = renderMarkdown('<a href="https://x.com" target="_self" rel="opener">x</a>')
    expect(out).toContain('rel="nofollow ugc noopener noreferrer" target="_blank" href="https://x.com"')
    expect(out).not.toContain('_self')
    expect(out).not.toContain('rel="opener"')
  })

  it('wycinek z opisu nie pokazuje tagow', async () => {
    const { markdownExcerpt } = await import('../../app/utils/markdown')
    expect(markdownExcerpt('<center><b>Best</b> mod</center>')).toBe('Best mod')
  })
})

describe('odtwarzacz YouTube w opisie', () => {
  it('CSP wpuszcza jedyny host, ktory buduje renderer, i zaden inny', async () => {
    const { readFileSync } = await import('node:fs')
    const csp = readFileSync('server/middleware/security-headers.ts', 'utf8')
    expect(csp).toMatch(/frame-src [^`]*https:\/\/www\.youtube-nocookie\.com/)
    expect(renderMarkdown('https://youtu.be/dQw4w9WgXcQ')).toContain('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"')
  })
})
