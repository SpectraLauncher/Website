import xss from 'xss'

/**
 * The HTML an author may write: in a project description, between the markdown,
 * and in a blog post's HTML block. The tags and attributes are the xss library's
 * defaults with Modrinth's changes, so a description imported from there looks
 * the same here.
 */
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
export function cleanHtml(html: string): string {
  return filter.process(html)
    .replace(/<a /g, '<a rel="nofollow ugc noopener noreferrer" target="_blank" ')
    .replace(/<img /g, '<img loading="lazy" referrerpolicy="no-referrer" ')
    .replace(/<iframe /g, '<iframe loading="lazy" referrerpolicy="strict-origin-when-cross-origin" ')
}

