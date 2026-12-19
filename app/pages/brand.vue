<script setup lang="ts">
const { t } = useI18n()
const toast = useToast()
const site = new URL(useRuntimeConfig().public.siteUrl)

useSeoMeta({
  title: () => t('brand.title'),
  description: () => t('brand.description'),
  ogTitle: () => t('brand.title'),
  ogDescription: () => t('brand.description')
})

defineOgImage('Spectra', {
  title: () => t('brand.title'),
  description: () => t('brand.description')
})

const sections = ['logos', 'colors', 'type', 'badges', 'backgrounds'] as const
const zip = '/brand/spectra-brand-kit.zip'
const appBackground = '#0F0F13'

function pngs(prefix: string, sizes: readonly (readonly [number, number])[]) {
  return sizes.map(([width, height]) => ({
    label: `${width} × ${height}`,
    href: `/brand/${prefix}-${width}x${height}.png`
  }))
}

const logos = [
  {
    key: 'wordmark',
    image: '/brand/logos/spectra-wordmark-640x179.png',
    width: 640,
    height: 179,
    files: pngs('logos/spectra-wordmark', [[320, 90], [640, 179], [977, 274]])
  },
  {
    key: 'symbol',
    image: '/brand/logos/spectra-symbol-512x533.png',
    width: 512,
    height: 533,
    files: [
      ...pngs('logos/spectra-symbol', [[128, 133], [256, 267], [512, 533], [1024, 1067], [1763, 1837]]),
      { label: 'SVG', href: '/brand/logos/spectra-outline.svg' }
    ]
  },
  {
    key: 'desktop',
    image: '/brand/logos/spectra-desktop-256x256.png',
    width: 256,
    height: 256,
    files: pngs('logos/spectra-desktop', [[32, 32], [64, 64], [128, 128], [256, 256], [512, 512], [1024, 1024]])
  }
] as const

const stops = [
  { percent: 0, hex: '#E3FF3F' },
  { percent: 25, hex: '#7EFF3F' },
  { percent: 50, hex: '#64A1D4' },
  { percent: 82, hex: '#4C4CC7' },
  { percent: 100, hex: '#5B00DF' }
] as const
const solids = [
  { key: 'cube', hex: '#FEFEFE' },
  { key: 'shadow', hex: '#B1B1B1' },
  { key: 'appBackground', hex: appBackground }
] as const
// Illustrator measures the angle counter-clockwise from the right.
const gradient = `linear-gradient(57.7deg, ${stops.map(color => `${color.hex} ${color.percent}%`).join(', ')})`

const badgeFiles = pngs('badges/available-on-spectra', [[164, 56], [328, 112], [492, 168], [820, 280]])
const badgeSizes = badgeFiles.map(file => ({ label: file.label, value: file.href }))
const wide = pngs('backgrounds/spectra-social', [[960, 540], [1280, 720], [1920, 1080]])
const social = pngs('backgrounds/spectra-social', [[1080, 1080], [1080, 1350]])

const badgeFile = ref('/brand/badges/available-on-spectra-164x56.png')
const projectUrl = ref('')
const badgeTarget = computed(() => {
  const value = projectUrl.value.trim()
  if (!value) return site.origin
  try {
    const url = value.startsWith('/') ? new URL(value, site) : new URL(value)
    if (url.origin === site.origin && url.protocol === site.protocol && !url.username && !url.password) {
      return url.href.replaceAll('(', '%28').replaceAll(')', '%29')
    }
  } catch {
    return null
  }
  return null
})
const badgeCode = computed(() => badgeTarget.value
  ? `[![Available on Spectra](${new URL(badgeFile.value, site).href})](${badgeTarget.value})`
  : '')

async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    toast.add({ title: t('brand.copied'), icon: 'i-uil-check', color: 'success' })
  } catch {
    toast.add({ title: t('brand.copyError'), color: 'error' })
  }
}
</script>

<template>
  <SiteNavbar />

  <main class="aero-page brand-page">
    <header class="brand-hero">
      <div class="aero-wrap hero-inner">
        <div class="hero-copy">
          <h1 class="aero-display">{{ t('brand.title') }}</h1>
          <p class="aero-lede">{{ t('brand.description') }}</p>
          <AeroButton :href="zip" download variant="primary" icon="i-uil-download-alt">
            {{ t('brand.downloadKit') }}
          </AeroButton>
        </div>
        <img
          class="hero-logo"
          src="/brand/logos/spectra-wordmark-640x179.png"
          srcset="/brand/logos/spectra-wordmark-320x90.png 320w, /brand/logos/spectra-wordmark-640x179.png 640w, /brand/logos/spectra-wordmark-977x274.png 977w"
          sizes="(max-width: 700px) 74vw, 40vw"
          width="640"
          height="179"
          alt="Spectra"
          fetchpriority="high"
        >
      </div>
    </header>

    <nav class="section-nav" :aria-label="t('brand.contents')">
      <ul class="aero-wrap">
        <li v-for="section in sections" :key="section">
          <a :href="`#${section}`">{{ t(`brand.sections.${section}`) }}</a>
        </li>
      </ul>
    </nav>

    <div class="aero-wrap">
      <section id="logos" class="brand-section" aria-labelledby="brand-logos">
        <div class="section-head">
          <h2 id="brand-logos" class="aero-headline">{{ t('brand.sections.logos') }}</h2>
          <p>{{ t('brand.logosIntro') }}</p>
        </div>

        <div class="logo-grid">
          <article v-for="logo in logos" :key="logo.key" class="logo-entry" :class="logo.key">
            <div class="logo-plate">
              <img :src="logo.image" :width="logo.width" :height="logo.height" alt="" loading="lazy" decoding="async">
            </div>
            <h3>{{ t(`brand.logos.${logo.key}`) }}</h3>
            <p v-if="logo.key === 'symbol'" class="asset-hint">{{ t('brand.outlineHint') }}</p>
            <BrandDownloads :label="t(`brand.logos.${logo.key}`)" :files="logo.files" />
          </article>
        </div>
      </section>

      <section id="colors" class="brand-section" aria-labelledby="brand-colors">
        <div class="section-head">
          <h2 id="brand-colors" class="aero-headline">{{ t('brand.sections.colors') }}</h2>
          <p>{{ t('brand.colorsIntro') }}</p>
        </div>

        <div class="gradient-head">
          <h3>{{ t('brand.outlineGradient') }}</h3>
          <span class="angle">{{ t('brand.angle') }}</span>
        </div>
        <div class="gradient-strip" :style="{ backgroundImage: gradient }" aria-hidden="true" />

        <ul class="stop-list">
          <li v-for="stop in stops" :key="stop.percent">
            <button type="button" class="color-copy" :aria-label="t('brand.copyColor', { hex: stop.hex })" :aria-describedby="`brand-stop-${stop.percent}`" @click="copy(stop.hex)">
              <span class="swatch" :style="{ backgroundColor: stop.hex }" />
              <span class="color-label"><code>{{ stop.hex }}</code><small :id="`brand-stop-${stop.percent}`">{{ stop.percent }}%</small></span>
              <UIcon name="i-uil-copy" aria-hidden="true" />
            </button>
          </li>
        </ul>

        <ul class="solid-list">
          <li v-for="color in solids" :key="color.key">
            <button type="button" class="color-copy" :aria-label="t('brand.copyColor', { hex: color.hex })" :aria-describedby="`brand-solid-${color.key}`" @click="copy(color.hex)">
              <span class="swatch" :style="{ backgroundColor: color.hex }" />
              <span class="color-label"><span :id="`brand-solid-${color.key}`">{{ t(`brand.solids.${color.key}`) }}</span><code>{{ color.hex }}</code></span>
              <UIcon name="i-uil-copy" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </section>

      <section id="type" class="brand-section type-section" aria-labelledby="brand-type">
        <div class="section-head">
          <h2 id="brand-type" class="aero-headline">{{ t('brand.sections.type') }}</h2>
          <p>{{ t('brand.typeIntro') }}</p>
        </div>
        <figure class="type-specimen">
          <div class="type-word" aria-hidden="true">Spectra</div>
          <figcaption><strong>Inter ExtraBold</strong><span>800</span></figcaption>
        </figure>
      </section>

      <section id="badges" class="brand-section" aria-labelledby="brand-badges">
        <div class="section-head">
          <h2 id="brand-badges" class="aero-headline">Available on Spectra</h2>
          <p>{{ t('brand.badgeIntro') }}</p>
        </div>

        <div class="badge-grid">
          <div>
            <div class="badge-plate">
              <img src="/brand/badges/available-on-spectra-492x168.png" width="492" height="168" alt="Available on Spectra" loading="lazy" decoding="async">
            </div>
            <BrandDownloads label="Available on Spectra" :files="badgeFiles" />
          </div>
          <div class="badge-embed">
            <h3>{{ t('brand.markdownTitle') }}</h3>
            <div class="badge-fields">
              <UFormField :label="t('brand.projectUrl')" :error="badgeTarget === null ? t('brand.projectUrlError') : undefined">
                <UInput v-model="projectUrl" type="url" autocomplete="off" class="w-full" :placeholder="site.origin" />
              </UFormField>
              <UFormField :label="t('brand.badgeSize')">
                <USelect v-model="badgeFile" :items="badgeSizes" class="w-full" />
              </UFormField>
            </div>
            <label class="sr-only" for="spectra-badge-code">{{ t('brand.markdownCode') }}</label>
            <textarea id="spectra-badge-code" class="badge-code" :value="badgeCode" readonly rows="3" spellcheck="false" />
            <AeroButton size="sm" icon="i-uil-copy" :disabled="!badgeCode" @click="copy(badgeCode)">
              {{ t('brand.copyMarkdown') }}
            </AeroButton>
          </div>
        </div>
      </section>

      <section id="backgrounds" class="brand-section" aria-labelledby="brand-backgrounds">
        <div class="section-head">
          <h2 id="brand-backgrounds" class="aero-headline">{{ t('brand.sections.backgrounds') }}</h2>
          <p>{{ t('brand.backgroundsIntro') }}</p>
        </div>

        <div class="background-grid">
          <div class="background-wide">
            <img src="/brand/backgrounds/spectra-social-1280x720.png" width="1280" height="720" :alt="t('brand.backgroundAlt')" loading="lazy" decoding="async">
            <h3>{{ t('brand.wide') }} <span>16:9</span></h3>
            <BrandDownloads :label="t('brand.wide')" :files="wide" />
          </div>
          <div class="background-social">
            <div class="background-crop">
              <img src="/brand/backgrounds/spectra-social-1080x1080.png" width="1080" height="1080" :alt="t('brand.square')" loading="lazy" decoding="async">
              <h3>{{ t('brand.square') }} <span>1:1</span></h3>
              <BrandDownloads :label="t('brand.square')" :files="social.slice(0, 1)" />
            </div>
            <div class="background-crop">
              <img src="/brand/backgrounds/spectra-social-1080x1350.png" width="1080" height="1350" :alt="t('brand.portrait')" loading="lazy" decoding="async">
              <h3>{{ t('brand.portrait') }} <span>4:5</span></h3>
              <BrandDownloads :label="t('brand.portrait')" :files="social.slice(1)" />
            </div>
          </div>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.brand-page { padding-bottom: clamp(58px, 8vw, 110px); }
.brand-hero {
  padding-top: 89px;
  background: linear-gradient(90deg, #090b18 0%, #090b18e8 27%, #090b1838 80%), url('/brand/backgrounds/spectra-social-1280x720.png') center 53% / cover no-repeat, #101722;
  border-bottom: 1px solid var(--aero-line-strong);
}
.hero-inner {
  min-height: clamp(350px, 38vw, 490px); display: grid; grid-template-columns: minmax(0, .95fr) minmax(0, 1.05fr);
  gap: clamp(26px, 5vw, 80px); align-items: center; padding-block: clamp(54px, 8vw, 100px);
}
.hero-copy h1 { font-size: clamp(2.7rem, 5.3vw, 5rem); max-width: 12ch; text-wrap: initial; }
.hero-copy .aero-lede { margin: 18px 0 28px; max-width: 42ch; }
.hero-logo { width: min(91%, 535px); height: auto; justify-self: center; }
.section-nav { background: var(--aero-night); border-bottom: 1px solid var(--aero-line-strong); }
.section-nav ul { display: flex; flex-wrap: wrap; gap: 0 30px; padding-block: 5px; }
.section-nav a { display: block; padding-block: 11px; color: var(--aero-soft); font-weight: 625; font-size: .92rem; }
.section-nav a:hover { color: var(--aero-accent-hover); text-decoration: underline; }
.brand-section { padding-top: clamp(45px, 6vw, 78px); scroll-margin-top: 64px; }
.brand-section + .brand-section { margin-top: clamp(42px, 6vw, 76px); border-top: 1px solid var(--aero-line-strong); }
.section-head { margin-bottom: 28px; }
.section-head p { max-width: 64ch; margin-top: 9px; color: var(--aero-soft); }
.brand-section h3 { font-size: 1.05rem; font-weight: 730; line-height: 1.3; letter-spacing: -.012em; }
.logo-grid { display: grid; grid-template-columns: minmax(0, 1.38fr) repeat(2, minmax(0, 1fr)); gap: clamp(14px, 2vw, 24px); }
.logo-plate, .badge-plate {
  display: grid; place-items: center; min-height: 188px; padding: 20px; margin-bottom: 15px;
  background: #111827; border: 1px solid var(--aero-line-strong); border-radius: var(--aero-r);
}
.logo-plate img { width: 100%; max-height: 132px; object-fit: contain; }
.wordmark .logo-plate img { max-width: 345px; height: auto; }
.symbol .logo-plate { background: #1b2532; }
.desktop .logo-plate { background: #171922; }
.logo-entry :deep(.brand-downloads) { margin-top: 11px; }
.asset-hint { color: var(--aero-muted); font-size: .86rem; margin-top: 4px; }
.gradient-head { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px 18px; margin-bottom: 12px; }
.angle { color: var(--aero-muted); font-size: .9rem; font-variant-numeric: tabular-nums; }
.gradient-strip { height: clamp(50px, 7vw, 88px); border-radius: var(--aero-r); }
.stop-list, .solid-list { display: grid; gap: 8px; margin-top: 10px; }
.stop-list { grid-template-columns: repeat(5, minmax(0, 1fr)); }
.solid-list { grid-template-columns: repeat(3, minmax(0, 1fr)); margin-top: 22px; }
.color-copy {
  width: 100%; min-height: 68px; display: flex; align-items: center; gap: 10px;
  border-radius: var(--aero-r-sm); border: 1px solid var(--aero-line);
  background: var(--aero-well); color: var(--aero-text); padding: 9px 11px;
  text-align: left; cursor: pointer;
}
.color-copy:hover { background: var(--aero-panel-2); border-color: var(--aero-line-strong); }
.swatch { display: block; width: 26px; height: 34px; flex: none; border: 1px solid var(--aero-line-strong); border-radius: 5px; }
.color-label { min-width: 0; display: grid; align-content: center; flex: 1; line-height: 1.38; gap: 2px; font-size: .85rem; }
.color-label code { font-size: .83rem; font-variant-numeric: tabular-nums; }
.color-label small { color: var(--aero-muted); font-size: .76rem; }
.color-copy .iconify { flex: none; width: 15px; height: 15px; color: var(--aero-muted); }
.type-section { display: grid; align-items: center; gap: 20px 50px; grid-template-columns: .8fr 1.2fr; }
.type-section .section-head { margin: 0; }
.type-specimen { padding: clamp(18px, 4vw, 46px); border-block: 1px solid var(--aero-line-strong); background: #101523; }
.type-word { font: 800 clamp(3rem, 8vw, 6rem)/1.07 var(--aero-display); letter-spacing: -.04em; }
.type-specimen figcaption { display: flex; flex-wrap: wrap; gap: 12px; color: var(--aero-soft); margin-top: 13px; font-size: .9rem; }
.type-specimen figcaption span { font-variant-numeric: tabular-nums; color: var(--aero-muted); }
.badge-grid { display: grid; gap: 26px clamp(20px, 4vw, 52px); grid-template-columns: minmax(0, .95fr) minmax(0, 1.05fr); }
.badge-plate { min-height: 202px; background: #101523; }
.badge-plate img { width: min(100%, 410px); height: auto; }
.badge-embed { min-width: 0; border-top: 1px solid var(--aero-line-strong); padding-top: 14px; }
.badge-fields { display: grid; grid-template-columns: minmax(0, 1fr) minmax(108px, 145px); gap: 8px 12px; margin-top: 12px; }
.badge-code {
  display: block; width: 100%; margin: 12px 0; resize: vertical; padding: 10px 12px;
  border: 1px solid var(--aero-line-strong); border-radius: var(--aero-r-sm); background: var(--aero-well);
  color: var(--aero-soft); font: .78rem/1.5 ui-monospace, monospace; overflow-wrap: anywhere;
}
.background-grid { display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(0, 1fr); gap: 24px; align-items: start; }
.background-grid img { display: block; width: 100%; height: auto; border: 1px solid var(--aero-line-strong); border-radius: var(--aero-r); }
.background-grid h3 { margin: 12px 0 8px; }
.background-grid h3 span { margin-left: 4px; color: var(--aero-muted); font-size: .79rem; font-variant-numeric: tabular-nums; }
.background-social { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }

@media (max-width: 950px) {
  .logo-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .logo-entry.wordmark { grid-column: 1 / -1; }
  .background-grid { grid-template-columns: 1fr; }
  .background-social { max-width: 600px; }
}

@media (max-width: 820px) {
  .stop-list { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

@media (max-width: 760px) {
  .aero-wrap { width: min(var(--aero-wrap), calc(100% - 32px)); }
  .hero-inner { grid-template-columns: 1fr; gap: 37px; min-height: 0; padding-block: 46px; }
  .hero-copy h1 { max-width: none; }
  .hero-logo { justify-self: start; width: min(82%, 350px); }
  .brand-hero { background-position: center; }
  .section-nav ul { gap: 0 20px; }
  .solid-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .type-section, .badge-grid { grid-template-columns: 1fr; }
}

@media (max-width: 480px) {
  .stop-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 420px) {
  .logo-grid, .solid-list { grid-template-columns: 1fr; }
  .logo-entry.wordmark { grid-column: auto; }
  .logo-plate { min-height: 148px; }
  .logo-plate img { max-height: 112px; }
  .badge-fields { grid-template-columns: 1fr; }
  .background-social { gap: 9px; }
}
</style>
