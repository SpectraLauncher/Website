<script setup lang="ts">
import { LAUNCHER_REPO_URL } from '~~/shared/utils/launcher-links'

const localePath = useLocalePath()
const switchLocalePath = useSwitchLocalePath()
const { t, locale, locales } = useI18n()
const catalogOpen = useCatalogOpen()
const roadmap = useRuntimeConfig().public.roadmapUrl

const COLUMNS = computed(() => [
  {
    title: t('footer.product'),
    links: [
      { label: t('nav.launcher'), to: '/launcher' },
      { label: t('changelog.title'), to: '/launcher/changelog' },
      ...(roadmap ? [{ label: t('roadmap.title'), to: '/roadmap' }] : []),
      ...(catalogOpen ? [{ label: t('nav.decorations'), to: '/decorations' }] : []),
      { label: t('nav.tools'), to: '/tools' },
    ],
  },
  {
    title: t('footer.resources'),
    links: [
      { label: t('docs.title'), to: '/docs' },
      { label: t('news.title'), to: '/news' },
      { label: t('creators.nav'), to: '/creators' },
      { label: t('badges.title'), to: '/badges' },
      { label: t('brand.title'), to: '/brand' },
    ],
  },
  {
    title: t('footer.legal'),
    links: [
      { label: t('terms.title'), to: '/terms' },
      { label: t('privacy.title'), to: '/privacy' },
      { label: t('legal.title'), to: '/legal' },
    ],
  },
])
</script>

<template>
  <footer class="site-footer">
    <div class="wrap">
      <div class="grid">
        <div class="brand-col">
          <NuxtLink :to="localePath('/')" class="brand">
            <img src="/logo-transparent.png" width="30" height="30" alt="">
            Spectra
          </NuxtLink>
          <p>{{ t('footer.tagline') }}</p>
          <div class="socials">
            <a :href="DISCORD_INVITE" target="_blank" rel="noopener" aria-label="Discord"><UIcon name="i-simple-icons-discord" /></a>
            <a :href="LAUNCHER_REPO_URL" target="_blank" rel="noopener" aria-label="GitHub"><UIcon name="i-simple-icons-github" /></a>
          </div>
        </div>

        <nav v-for="column in COLUMNS" :key="column.title" :aria-label="column.title">
          <h2>{{ column.title }}</h2>
          <ul>
            <li v-for="link in column.links" :key="link.to">
              <NuxtLink :to="localePath(link.to)">{{ link.label }}</NuxtLink>
            </li>
          </ul>
        </nav>
      </div>

      <div class="bottom">
        <p>{{ t('footer.disclaimer') }}</p>
        <nav class="langs" :aria-label="t('footer.language')">
          <UIcon name="i-uil-language" aria-hidden="true" />
          <NuxtLink v-for="item in locales" :key="item.code" :to="switchLocalePath(item.code)" :lang="item.code" :aria-current="item.code === locale ? 'true' : undefined">{{ item.name }}</NuxtLink>
        </nav>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.site-footer { padding: 64px 0 36px; background: #070815; border-top: 1px solid var(--aero-line); font-family: var(--aero-display); }
.wrap { width: min(1240px, calc(100% - 32px)); margin: 0 auto; }
.grid { display: grid; grid-template-columns: 1.4fr repeat(3, 1fr); gap: 40px; }
.brand { display: inline-flex; align-items: center; gap: 10px; font-size: 1.2rem; font-weight: 800; letter-spacing: -.03em; color: var(--aero-text); }
.brand-col p { max-width: 34ch; margin-top: 14px; color: var(--aero-muted); font-size: .95rem; }
.socials { display: flex; gap: 8px; margin-top: 18px; }
.socials a { display: grid; place-items: center; width: 38px; height: 38px; border: 1px solid var(--aero-line-strong); border-radius: 10px; color: var(--aero-soft); font-size: 18px; transition: color .2s, background .2s; }
.socials a:hover { color: #fff; background: rgb(255 255 255 / 6%); }
h2 { margin-bottom: 14px; color: var(--aero-muted); font-size: .9rem; font-weight: 600; }
ul { display: grid; gap: 10px; }
nav a { color: var(--aero-soft); font-size: .95rem; transition: color .2s; }
nav a:hover { color: #fff; }
.bottom { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px 40px; margin-top: 52px; padding-top: 22px; border-top: 1px solid var(--aero-line); color: var(--aero-muted); font-size: .85rem; line-height: 1.6; }
.bottom p { max-width: 70ch; }
.langs { display: flex; align-items: center; gap: 4px; }
.langs > :first-child { width: 18px; height: 18px; margin-right: 6px; color: var(--aero-muted); }
.langs a { padding: 4px 10px; border-radius: 8px; font-size: .88rem; }
.langs a[aria-current] { background: rgb(255 255 255 / 8%); color: #fff; }
@media (max-width: 860px) {
  .grid { grid-template-columns: 1fr 1fr; }
  .brand-col { grid-column: 1 / -1; }
}
</style>
