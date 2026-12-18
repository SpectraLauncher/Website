import MarkdownIt from 'markdown-it'
import xss from 'xss'

// Authors may write the HTML Modrinth descriptions use (<center>, <details>,
// <img align>...), so imported descriptions look the same here. Only the raw
// HTML the author typed goes through the filter; everything markdown-it builds
// itself is escaped already.
const md = new MarkdownIt({
  html: true,
  linkify: true,
  breaks: false,
  typographer: false,
})

// markdown-it decodes a punycode hostname back to Unicode for display, so a bare
// https://xn--pple-43d.com/ renders as apple.com with a Cyrillic a while linking
// to the real thing. The address is what a reader judges before clicking, so it
// is shown exactly as it will be visited.
md.normalizeLinkText = (url: string) => url

// Every link leaves for somewhere we do not control, so it opens away from the
// page and cannot reach back through window.opener.
const defaultLink = md.renderer.rules.link_open
  ?? ((tokens, i, options, _env, self) => self.renderToken(tokens, i, options))

md.renderer.rules.link_open = (tokens, i, options, env, self) => {
  const token = tokens[i]!
  token.attrSet('rel', 'nofollow ugc noopener noreferrer')
  token.attrSet('target', '_blank')
  return defaultLink(tokens, i, options, env, self)
}

// Images come from anywhere a description points at, so they never get to run
// layout-shifting tricks or hotlink-track with referrers.
const defaultImage = md.renderer.rules.image
  ?? ((tokens, i, options, _env, self) => self.renderToken(tokens, i, options))

md.renderer.rules.image = (tokens, i, options, env, self) => {
  const token = tokens[i]!
  token.attrSet('loading', 'lazy')
  token.attrSet('referrerpolicy', 'no-referrer')
  return defaultImage(tokens, i, options, env, self)
}

// A YouTube link alone on a line becomes a player. html:false means an <iframe>
// written by an author is escaped like any other tag, so this is the only way to
// have one — and it is safe because nothing from the source reaches an
// attribute: the id is matched against [A-Za-z0-9_-]{11} and the URL is built
// here, out of the id alone.
//
// To support another host: one pattern and one embed URL. Keep the id strict.
const YOUTUBE = /^https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})(?:[?&#]\S*)?$/

export function youtubeId(url: string): string | null {
  return YOUTUBE.exec(url.trim())?.[1] ?? null
}

const YOUTUBE_EMBED = /^https:\/\/(?:www\.)?youtube(?:-nocookie)?\.com\/embed\/([A-Za-z0-9_-]{11})(\?(?:start|end)=\d+(?:&(?:start|end)=\d+)?)?$/

// The tags and attributes the xss library allows by default, with the changes
// Modrinth makes. To allow another tag: one entry here, and a test that its
// attributes cannot carry a script.
const { FilterXSS, safeAttrValue, whiteList } = xss

const ALLOWED = {
  ...whiteList,
  a: ['href', 'title'],
  img: ['src', 'alt', 'title', 'width', 'height', 'align', 'style'],
  p: ['align'],
  div: ['align'],
  td: [...whiteList.td ?? [], 'style'],
  th: [...whiteList.th ?? [], 'style'],
  iframe: ['src', 'width', 'height', 'allowfullscreen', 'frameborder', 'title'],
}

const filter = new FilterXSS({
  whiteList: ALLOWED,
  css: { whiteList: { 'text-align': /^(?:center|left|right)$/, 'float': /^(?:left|right)$/, 'image-rendering': /^pixelated$/ } },
  safeAttrValue(tag, name, value, cssFilter) {
    if (tag === 'iframe' && name === 'src') {
      const [, id, times = ''] = YOUTUBE_EMBED.exec(value.trim()) ?? []
      return id ? `https://www.youtube-nocookie.com/embed/${id}${times.replace('&', '&amp;')}` : ''
    }
    return safeAttrValue(tag, name, value, cssFilter)
  },
})

// What every link and picture an author writes gets, whatever they asked for:
// the filter has already escaped every "<" inside a value, so "<a " here can
// only be the start of a tag.
function cleanHtml(html: string): string {
  return filter.process(html)
    .replace(/<a /g, '<a rel="nofollow ugc noopener noreferrer" target="_blank" ')
    .replace(/<img /g, '<img loading="lazy" referrerpolicy="no-referrer" ')
    .replace(/<iframe /g, '<iframe loading="lazy" referrerpolicy="strict-origin-when-cross-origin" ')
}

md.core.ruler.push('clean_html', (state) => {
  for (const token of state.tokens) {
    if (token.type === 'html_block') token.content = cleanHtml(token.content)
    for (const child of token.children ?? []) {
      if (child.type === 'html_inline') child.content = cleanHtml(child.content)
    }
  }
})

md.core.ruler.push('youtube', (state) => {
  const tokens = state.tokens

  for (let i = 0; i + 2 < tokens.length; i++) {
    if (tokens[i]!.type !== 'paragraph_open') continue
    if (tokens[i + 1]!.type !== 'inline') continue
    if (tokens[i + 2]!.type !== 'paragraph_close') continue

    const id = youtubeId(tokens[i + 1]!.content)
    if (!id) continue

    const embed = new state.Token('html_block', '', 0)
    embed.content = '<div class="aspect-video overflow-hidden rounded-xl border border-white/10">'
      + `<iframe src="https://www.youtube-nocookie.com/embed/${id}" title="YouTube"`
      + ' loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"'
      + ' frameborder="0" class="size-full"></iframe></div>'

    tokens.splice(i, 3, embed)
  }
})

export function renderMarkdown(source: string): string {
  return md.render(source || '')
}

export function markdownExcerpt(source: string, max = 200): string {
  const text = (source || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}
