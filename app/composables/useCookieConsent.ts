const KEY = 'spectra_cookie_consent'
type Choice = 'granted' | 'denied'

/**
 * The visitor's answer about analytics cookies (Google Tag Manager). `null`
 * until they answer; nothing from Google loads before 'granted'.
 */
export function useCookieConsent() {
  const choice = useState<Choice | null | undefined>('cookie-consent', () => undefined)
  if (import.meta.client && choice.value === undefined) {
    try { choice.value = (localStorage.getItem(KEY) as Choice | null) ?? null }
    catch { choice.value = 'denied' }
  }

  // Tags already running cannot be unloaded: drop Google's cookies and start the page again without them.
  function dropGoogle() {
    for (const name of document.cookie.split(';').map(entry => entry.split('=')[0]!.trim()).filter(name => /^_(ga|gid|gat)/.test(name))) {
      for (const domain of ['', `; domain=${location.hostname}`, `; domain=.${location.hostname.split('.').slice(-2).join('.')}`]) document.cookie = `${name}=; Max-Age=0; path=/${domain}`
    }
    location.reload()
  }

  function decide(value: Choice) {
    const withdrawn = choice.value === 'granted' && value === 'denied'
    choice.value = value
    try { localStorage.setItem(KEY, value) }
    catch { /* the answer lasts until the page closes */ }
    if (withdrawn) dropGoogle()
  }

  /** Forgets the answer so the bar asks again. */
  function ask() {
    const granted = choice.value === 'granted'
    try { localStorage.removeItem(KEY) }
    catch { /* nothing stored */ }
    choice.value = null
    if (granted) dropGoogle()
  }

  return { choice, decide, ask }
}
