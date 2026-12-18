export interface PostPreview {
  title: string
  summary: string
  cover: string | null
  body: Record<string, any>
}

// The editor hands the preview tab its unsaved draft through localStorage: a new
// tab shares it, and the storage event lets an open preview follow every edit.
export const postPreviewKey = (id: string) => `spectra:post-preview:${id}`

export function writePostPreview(id: string, draft: PostPreview) {
  try {
    localStorage.setItem(postPreviewKey(id), JSON.stringify(draft))
  }
  catch {}
}

export function readPostPreview(id: string): PostPreview | null {
  try {
    const value = JSON.parse(localStorage.getItem(postPreviewKey(id)) ?? 'null')
    return value && typeof value === 'object' && typeof value.title === 'string' ? value as PostPreview : null
  }
  catch {
    return null
  }
}
