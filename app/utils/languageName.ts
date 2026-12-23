export function languageName(code: string, locale: string): string {
  const name = new Intl.DisplayNames([locale], { type: 'language' }).of(code) ?? code
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1)
}

/** English first, then the reader's own language, then the rest by name. */
export function sortedLanguages(codes: readonly string[], locale: string): string[] {
  const rank = (code: string) => (code === 'en' ? 0 : code === locale.slice(0, 2) ? 1 : 2)
  return [...codes].sort((a, b) => rank(a) - rank(b) || languageName(a, locale).localeCompare(languageName(b, locale), locale))
}
