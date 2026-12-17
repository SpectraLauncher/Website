// Paddle.js from Paddle's CDN, loaded on the first purchase rather than on every
// page. The server opens the transaction and prices it; this only shows it.

// Launcher payment links use Initialize defaults, the storefront opens checkout explicitly.
// Only Spectra accepts promo codes. The Paddle account also sells unrelated products.
const discountSettings = { showAddDiscounts: false, allowDiscountRemoval: false }
interface PaddleEvent { name?: string }
interface PaddleJs {
  Environment: { set: (env: string) => void }
  Initialize: (options: { token: string, checkout: { settings: typeof discountSettings }, eventCallback?: (event: PaddleEvent) => void }) => void
  Checkout: { open: (options: { transactionId: string, customer?: { email: string }, settings: typeof discountSettings }) => void }
}

let ready: Promise<PaddleJs> | null = null
const listeners = new Set<(event: PaddleEvent) => void>()

function loadPaddle(token: string, env: string): Promise<PaddleJs> {
  ready ??= new Promise<PaddleJs>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js'
    script.onload = () => {
      const paddle = (window as unknown as { Paddle: PaddleJs }).Paddle
      if (env !== 'production') paddle.Environment.set('sandbox')
      paddle.Initialize({
        token,
        checkout: { settings: discountSettings },
        eventCallback: event => listeners.forEach(listener => listener(event)),
      })
      resolve(paddle)
    }
    script.onerror = () => { ready = null; reject(new Error('The checkout could not load. Check your connection and try again.')) }
    document.head.appendChild(script)
  })
  return ready
}

/** `paid` runs a few times after a completed checkout, while the payment notification arrives. */
export function usePaddleCheckout(paid?: () => unknown) {
  const config = useRuntimeConfig().public
  const available = Boolean(config.paddleClientToken) && (config.decorationSales === true || config.decorationSales === 'true')
  const busy = ref('')
  const problem = ref('')
  // A promotional code typed beside the Buy button; the server decides whether it applies.
  const promo = ref('')
  const session = useAuthSession()
  // Only accounts with a linked premium Minecraft profile can buy; the server checks it too.
  const needsPremium = computed(() => Boolean(session.value.data?.user) && !(session.value.data?.user as { mcUuid?: string | null } | undefined)?.mcUuid)
  const route = useRoute()
  const localePath = useLocalePath()
  const load = () => loadPaddle(String(config.paddleClientToken), String(config.paddleEnv))

  if (paid && import.meta.client) {
    const timers: ReturnType<typeof setTimeout>[] = []
    const listener = (event: PaddleEvent) => {
      if (event.name === 'checkout.completed') for (const ms of [2000, 6000, 15000]) timers.push(setTimeout(paid, ms))
    }
    listeners.add(listener)
    onScopeDispose(() => { listeners.delete(listener); timers.forEach(clearTimeout) })
  }

  async function buy(kind: 'item' | 'bundle', id: string) {
    busy.value = `${kind}:${id}`
    problem.value = ''
    try {
      const { transactionId, email } = await $fetch<{ transactionId: string, email?: string }>('/api/catalog/decorations/checkout', { method: 'POST', body: { kind, id, promo: promo.value.trim() || undefined } })
      const paddle = await load()
      paddle.Checkout.open({ transactionId, ...(email ? { customer: { email } } : {}), settings: discountSettings })
    }
    catch (error: any) {
      if (error?.statusCode === 401) return navigateTo({ path: localePath('/auth/login'), query: { next: route.fullPath } })
      problem.value = error?.data?.statusMessage || error?.message || 'The checkout could not open. Please try again.'
    }
    finally { busy.value = '' }
  }

  return { available, busy, problem, promo, needsPremium, buy, load }
}
