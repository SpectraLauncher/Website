<script setup lang="ts">
const localePath = useLocalePath()
const catalogOpen = useCatalogOpen()
const { t, tm, rt } = useI18n()

const { data: release } = useLauncherVersion()
const { badge: soon, inline } = useLauncherSoon()
const os = useOs()

const primaryHref = computed(() => {
  const dl = release.value?.downloads
  const fallback = release.value?.releasesUrl || GITHUB_REPO
  if (!dl) return fallback
  if (os.value === 'macOS') return dl.macArm
  if (os.value === 'Linux') return dl.linuxAppImage
  return dl.winInstaller
})

const siteUrl = String(useRuntimeConfig().public.siteUrl).replace(/\/$/, '')
const pageUrl = computed(() => `${siteUrl}${localePath('/launcher')}`)

const toast = useToast()
const linuxCommand = `curl -fsSL ${siteUrl}/install.sh | sh`
const copyLinuxCommand = async () => {
  await navigator.clipboard.writeText(linuxCommand)
  toast.add({ title: t('launcherPage.linuxInstall.copied'), icon: 'i-uil-check', color: 'success' })
}
const seoTitle = computed(() => `${t('launcherPage.metaTitle')}`)

defineOgImage('Spectra', {
  title: () => t('launcherPage.metaTitle'),
  description: () => t('launcherPage.sub', { soon: inline.value })
})

useSeoMeta({
  title: () => seoTitle.value,
  description: () => t('launcherPage.sub', { soon: inline.value }),
  ogTitle: () => seoTitle.value,
  ogDescription: () => t('launcherPage.sub', { soon: inline.value }),
  ogUrl: () => pageUrl.value
})

const list = (key: string) => {
  const value = tm(key)
  return Array.isArray(value) ? (value as unknown[]) : []
}

type Entry = { title: string, body: string, soon?: string }
const entry = (x: unknown) => {
  const { title, body, soon: isNew } = x as Entry
  return { title: rt(title), body: rt(body, { soon: inline.value }), badge: isNew ? soon.value : '' }
}

const SHOTS = [
  'ModalAddModsToInstanceModrinth',
  'InstanceScreen',
  'InviteFriends',
  'CrashHelp',
  'WorldsScreen'
]

const rows = computed(() => list('launcherPage.rows').map((x, i) => ({
  ...entry(x),
  shot: SHOTS[i] ?? SHOTS[0]!
})))

const DETAILS = [
  { shot: 'detail-settings', height: 620 },
  { shot: 'detail-groups', height: 447 },
  { shot: 'detail-worlds', height: 523 },
  { shot: 'detail-protection', height: 561 },
  { shot: 'detail-themes', height: 631 }
]

type Feature = Entry & { badge?: string, gate?: string }
const features = computed(() => list('launcherPage.features').map((x, i) => {
  const group = x as { title: string, items: Feature[] }
  return {
    ...DETAILS[i]!,
    title: rt(group.title),
    items: group.items.filter(item => !item.gate || catalogOpen).map((item) => {
      const shown = entry(item)
      return { ...shown, badge: shown.badge || (item.badge && rt(item.badge)) }
    })
  }
}))

const account = computed(() => list('launcherPage.account').map(entry))

const faq = computed(() => list('launcherPage.faq').map((x, i) => ({
  value: String(i),
  label: rt((x as { q: string }).q),
  content: rt((x as { a: string }).a, { soon: inline.value })
})))

const PLATFORMS = [
  { id: 'windows', icon: 'i-simple-icons-windows', builds: ['winInstaller', 'winMsi'] },
  { id: 'macos', icon: 'i-simple-icons-apple', builds: ['macArm', 'macIntel'] },
  { id: 'linux', icon: 'i-simple-icons-linux', builds: ['linuxAppImage', 'linuxDeb'] }
] as const

const platforms = computed(() => PLATFORMS.map(platform => ({
  id: platform.id,
  icon: platform.icon,
  name: t(`launcherPage.platforms.${platform.id}.name`),
  sub: t(`launcherPage.platforms.${platform.id}.sub`),
  builds: platform.builds.map(key => ({
    key,
    label: t(`launcherPage.builds.${key}.label`),
    hint: t(`launcherPage.builds.${key}.hint`),
    href: release.value?.downloads?.[key] || release.value?.releasesUrl || GITHUB_REPO
  }))
})))
useSchemaOrg(computed(() => [
  defineWebPage(faq.value.length ? { '@type': ['WebPage', 'FAQPage'] } : {}),
  ...faq.value.map(entry => defineQuestion({ name: entry.label, acceptedAnswer: entry.content })),
  defineSoftwareApp({
    name: 'Spectra Launcher',
    description: t('launcherPage.sub', { soon: inline.value }),
    applicationCategory: 'GameApplication',
    operatingSystem: 'Windows, macOS, Linux',
    isAccessibleForFree: true,
    license: 'https://www.gnu.org/licenses/agpl-3.0.html',
    ...(release.value?.version ? { softwareVersion: release.value.version } : {}),
    downloadUrl: release.value?.releasesUrl || GITHUB_REPO,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
  }),
  defineBreadcrumb({
    itemListElement: [
      { name: 'Spectra', item: localePath('/') },
      { name: t('nav.launcher') }
    ]
  })
]))


</script>

<template>
  <AeroPage>
    <AeroSky tag="section" tone="dusk" :stars="70" class="hero" aria-labelledby="launcher-title">
      <template #scenery>
        <AeroMoon class="moon" :size="64" />
        <AeroCloud class="cloud c1" :width="320" :height="28" :alpha="0.1" :seconds="130" />
        <AeroCloud class="cloud c2" :width="400" :height="32" :alpha="0.14" :seconds="110" />
        <div class="flock"><AeroFlyer src="/img/aero/fly-lead.webp" x="44%" y="13%" width="min(230px, 17vw)" :delay="1" class="flyer" /></div>
      </template>
      <div class="aero-wrap hero-grid">
        <div class="hero-copy">
          <p class="kicker"><img src="/logo-transparent.png" width="22" height="22" alt="">{{ t('launcherPage.kicker') }}</p>
          <h1 id="launcher-title" class="aero-display">{{ t('launcherPage.title1') }}<br><span class="aero-hl">{{ t('launcherPage.title2') }}</span></h1>
          <p class="aero-lede lede">{{ t('launcherPage.sub', { soon: inline }) }}</p>
          <div class="actions">
            <AeroButton :href="primaryHref" variant="primary" size="lg" icon="i-uil-download-alt">{{ t('hero.downloadFor', { os }) }}</AeroButton>
            <AeroButton href="#downloads" variant="ghost" size="lg" icon="i-uil-arrow-down">{{ t('hero.allPlatforms') }}</AeroButton>
          </div>
          <p class="facts"><NuxtLink :to="localePath('/launcher/changelog')"><span v-if="release?.version" class="mono">{{ release.version }}</span> {{ t('nav.changelog') }}</NuxtLink><span>Windows · macOS · Linux</span><span class="mono">AGPLv3</span><span>{{ t('launcherPage.free') }}</span></p>
        </div>
        <AeroWindow title="Spectra Launcher" :src="screenshot('MainMenu')" alt="Spectra Launcher" :width="1472" :height="862" class="hero-shot" />
      </div>
    </AeroSky>

    <main>
      <section class="aero-section">
        <div class="aero-wrap rows">
          <div v-for="(row, i) in rows" :key="row.title" class="row" :class="{ flip: i % 2 }">
            <div v-reveal class="row-copy">
              <h2 class="aero-headline">{{ row.title }}<span v-if="row.badge" class="badge">{{ row.badge }}</span></h2>
              <p class="aero-lede">{{ row.body }}</p>
            </div>
            <AeroWindow v-reveal="{ delay: 0.12 }" title="Spectra Launcher" :src="screenshot(row.shot)" :alt="row.title" :width="1472" :height="862" />
          </div>
        </div>
      </section>

      <section id="features" class="aero-section-tight features">
        <div class="aero-wrap">
          <AeroSectionHead v-reveal>{{ t('launcherPage.featuresTitle') }}</AeroSectionHead>
          <div v-for="group in features" :key="group.shot" v-reveal class="group">
            <div>
              <h3>{{ group.title }}</h3>
              <img :src="screenshot(group.shot)" alt="" width="1040" :height="group.height" loading="lazy">
            </div>
            <dl>
              <div v-for="item in group.items" :key="item.title">
                <dt>{{ item.title }}<span v-if="item.badge" class="badge">{{ item.badge }}</span></dt>
                <dd>{{ item.body }}</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <section class="aero-section-tight">
        <div class="aero-wrap">
          <AeroPanel v-reveal pad="lg" class="account">
            <div class="account-copy">
              <h2 class="aero-headline">{{ t('launcherPage.accountTitle') }}</h2>
              <p class="aero-lede">{{ t('launcherPage.accountSub') }}</p>
              <AeroButton :to="localePath('/auth/login')" variant="violet" icon="i-uil-user-plus">{{ t('launcherPage.accountCta') }}</AeroButton>
              <p class="note">{{ t('launcherPage.accountNote') }}</p>
            </div>
            <ul class="account-list">
              <li v-for="item in account" :key="item.title"><h3>{{ item.title }}<span v-if="item.badge" class="badge">{{ item.badge }}</span></h3><p>{{ item.body }}</p></li>
            </ul>
          </AeroPanel>
        </div>
      </section>

      <section id="downloads" class="aero-section-tight downloads">
        <div class="aero-wrap">
          <AeroSectionHead v-reveal size="title">{{ t('launcherPage.dlTitle') }}<template #lede>{{ t('launcherPage.dlSub') }}</template></AeroSectionHead>
          <ul class="platforms">
            <li v-for="(platform, i) in platforms" :key="platform.id" v-reveal="{ delay: i * 0.08 }">
              <AeroPanel class="platform">
                <div class="platform-head">
                  <UIcon :name="platform.icon" class="platform-icon" aria-hidden="true" />
                  <div><h3>{{ platform.name }}</h3><p>{{ platform.sub }}</p></div>
                </div>
                <a v-for="build in platform.builds" :key="build.key" :href="build.href" class="build"><span>{{ build.label }}</span><span>{{ build.hint }}</span></a>
              </AeroPanel>
            </li>
          </ul>
          <AeroPanel id="linux-install" v-reveal class="linux">
            <div class="platform-head">
              <UIcon name="i-simple-icons-linux" class="platform-icon" aria-hidden="true" />
              <div><h3>{{ t('launcherPage.linuxInstall.title') }}</h3><p>{{ t('launcherPage.linuxInstall.sub') }}</p></div>
            </div>
            <div class="command">
              <code>{{ linuxCommand }}</code>
              <AeroButton size="sm" variant="ghost" icon="i-uil-copy" @click="copyLinuxCommand">{{ t('colorCodes.copy') }}</AeroButton>
            </div>
            <p class="note">{{ t('launcherPage.linuxInstall.note') }} <a :href="`${siteUrl}/install.sh`">{{ t('launcherPage.linuxInstall.view') }}</a></p>
          </AeroPanel>
          <p class="dl-links">
            <span v-if="release?.version" class="mono">{{ release.version }}</span>
            <NuxtLink :to="localePath('/launcher/changelog')">{{ t('changelog.title') }}</NuxtLink>
            <a :href="release?.releasesUrl || GITHUB_REPO">{{ t('launcherPage.dlAll') }}</a>
            <a :href="GITHUB_REPO">{{ t('launcherPage.dlSource') }}</a>
            <span>{{ t('launcherPage.dlNote') }}</span>
          </p>
        </div>
      </section>

      <section v-if="faq.length" class="aero-section-tight">
        <div class="aero-wrap faq">
          <AeroSectionHead v-reveal size="title">{{ t('colorCodes.faqTitle') }}</AeroSectionHead>
          <UAccordion v-reveal="{ delay: 0.1 }" :items="faq" :ui="{ item: 'mb-3 rounded-2xl border border-white/10 border-b-0 bg-[#16181f] px-5', trigger: 'cursor-pointer py-4', body: 'pb-4 text-sm/relaxed text-muted' }" />
        </div>
      </section>

      <AeroSky tag="section" tone="dusk" :stars="40" :seed="5" class="closing" aria-labelledby="launcher-cta">
        <template #scenery>
          <AeroCloud class="cloud c3" :width="340" :height="30" :alpha="0.14" :seconds="120" />
          <AeroFlyer src="/img/aero/fly-right.webp" x="70%" y="12%" width="min(280px, 24vw)" class="closing-flyer" />
        </template>
        <div v-reveal class="aero-wrap closing-copy">
          <h2 id="launcher-cta" class="aero-display">{{ t('launcherPage.ctaTitle') }}</h2>
          <p class="aero-lede lede">{{ t('launcherPage.ctaSub') }}</p>
          <AeroButton :href="primaryHref" variant="primary" size="lg" icon="i-uil-download-alt">{{ t('hero.downloadFor', { os }) }}</AeroButton>
        </div>
      </AeroSky>
    </main>

    <DiscordCta />
  </AeroPage>
</template>

<style scoped>
.hero { padding: calc(72px + 8vh) 0 96px; }
.moon { position: absolute; top: 15%; right: 6%; }
.cloud { position: absolute; }
.c1 { top: 70%; left: 4%; }
.c2 { top: 80%; left: 56%; }
.c3 { top: 74%; left: 12%; }
.hero-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: 48px; align-items: center; }
.hero-copy { position: relative; display: grid; justify-items: start; gap: 20px; }
.hero-copy h1 { font-size: clamp(2.6rem, 4.4vw, 4rem); }
.kicker { display: inline-flex; align-items: center; gap: 8px; padding: 4px 10px 4px 6px; border-radius: 8px; background: rgb(0 0 0 / 25%); font-size: .9rem; font-weight: 650; }
.lede { max-width: 52ch; color: #d6daf0; }
.actions { display: flex; flex-wrap: wrap; gap: 12px; }
.facts { display: flex; flex-wrap: wrap; gap: 6px 16px; color: #b9bfdc; font-size: .9rem; }
.mono { font-family: ui-monospace, monospace; }
.hero-shot { box-shadow: 0 50px 120px -40px rgb(0 0 0 / 90%); animation: aero-rise 1.1s .3s var(--aero-ease) both; }
.hero-copy > * { animation: aero-rise .9s var(--aero-ease) both; }
.hero-copy > :nth-child(2) { animation-delay: .08s; }
.hero-copy > :nth-child(3) { animation-delay: .16s; }
.hero-copy > :nth-child(4) { animation-delay: .24s; }
.hero-copy > :nth-child(5) { animation-delay: .32s; }
.flock { position: absolute; inset: 0; animation: aero-glide-in 1.8s .1s var(--aero-ease) both; }
.moon { animation: aero-fade 1.6s var(--aero-ease) both; }

.rows { display: grid; gap: 88px; }
.row { display: grid; grid-template-columns: minmax(0, .85fr) minmax(0, 1.15fr); gap: 56px; align-items: center; }
.row.flip { grid-template-columns: minmax(0, 1.15fr) minmax(0, .85fr); }
.row.flip .row-copy { order: 2; }
.row-copy { display: grid; gap: 14px; }

.facts a { color: inherit; text-decoration: underline; text-underline-offset: 3px; }
.facts a:hover { color: #fff; }

.features { scroll-margin-top: 72px; }
.group { display: grid; grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr); gap: 24px 56px; padding: 44px 0; border-top: 1px solid var(--aero-line); }
.group h3 { margin-bottom: 20px; font-size: 1.35rem; font-weight: 700; letter-spacing: -.02em; }
.group img { display: block; width: 100%; height: auto; border: 1px solid var(--aero-line-strong); border-radius: var(--aero-r); }
.group dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-content: start; gap: 26px 36px; margin: 0; }
.group dt, .account-list h3, .platform h3 { font-weight: 650; }
.group dd { margin: 4px 0 0; }
.badge { margin-left: 8px; padding: 1px 7px; border: 1px solid var(--aero-line-strong); border-radius: 6px; color: var(--aero-soft); font-size: .75rem; font-weight: 600; letter-spacing: normal; line-height: 1.5; white-space: nowrap; vertical-align: middle; }
.group dd, .account-list p { color: var(--aero-muted); font-size: .93rem; line-height: 1.55; }

.account { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 40px; background: radial-gradient(80% 90% at 100% 0%, rgb(155 132 255 / 18%), transparent 60%), var(--aero-panel); }
.account-copy { display: grid; justify-items: start; align-content: start; gap: 16px; }
.account-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none; }
.account-list li { display: grid; gap: 6px; padding: 16px; border: 1px solid var(--aero-line); border-radius: var(--aero-r); background: rgb(0 0 0 / 20%); }
.note { color: var(--aero-muted); font-size: .82rem; }
.note a, .dl-links a { color: inherit; text-decoration: underline; text-underline-offset: 3px; }

.downloads { scroll-margin-top: 96px; }
.platforms { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin: 0 0 16px; padding: 0; list-style: none; }
.platform { display: grid; gap: 8px; height: 100%; }
.platform-head { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
.platform-head p { color: var(--aero-muted); font-size: .82rem; }
.platform-icon { width: 24px; height: 24px; flex: none; color: var(--aero-soft); }
.build { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 11px 16px; border: 1px solid var(--aero-line); border-radius: 12px; background: rgb(255 255 255 / 4%); color: inherit; font-size: .93rem; font-weight: 600; text-decoration: none; transition: background .2s, border-color .2s; }
.build:hover { border-color: var(--aero-line-strong); background: rgb(255 255 255 / 8%); }
.build span:last-child { color: var(--aero-muted); font-size: .8rem; font-weight: 500; }
.linux { scroll-margin-top: 96px; }
.command { display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 16px; border: 1px solid var(--aero-line); border-radius: 12px; background: var(--aero-well); }
.command code { flex: 1; min-width: 0; overflow-x: auto; white-space: nowrap; font-size: .9rem; }
.linux .note { margin-top: 12px; }
.dl-links { display: flex; flex-wrap: wrap; gap: 6px 20px; margin-top: 20px; color: var(--aero-muted); font-size: .82rem; }
.faq { max-width: 860px; }

.closing { padding: 140px 0 150px; text-align: center; }
.closing-copy { display: grid; justify-items: center; gap: 20px; }

@media (max-width: 1000px) {
  .hero-grid, .row, .row.flip, .account, .group { grid-template-columns: 1fr; }
  .row.flip .row-copy { order: 0; }
  .platforms { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .flyer, .moon, .closing-flyer { display: none; }
  .actions > * { width: 100%; }
  .account-list, .group dl { grid-template-columns: 1fr; }
}
</style>
