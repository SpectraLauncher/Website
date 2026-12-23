<script setup lang="ts">
import type { Tool } from '~/utils/tools'
useHead({ titleTemplate: '%s' })
const { t } = useI18n()
const localePath = useLocalePath()
const catalogOpen = useCatalogOpen()
const { data: release } = useLauncherVersion()
const { inline: soon } = useLauncherSoon()
const os = useOs()
const OS_ICON = { Windows: 'i-simple-icons-windows', macOS: 'i-simple-icons-apple', Linux: 'i-simple-icons-linux' } as const
const downloadHref = computed(() => {
  const dl = release.value?.downloads
  if (!dl) return release.value?.releasesUrl || GITHUB_REPO
  return os.value === 'macOS' ? dl.macArm : os.value === 'Linux' ? dl.linuxAppImage : dl.winInstaller
})
const TOUR = [
  { id: 'home', shot: 'MainMenu' },
  { id: 'instances', shot: 'InstanceScreen' },
  { id: 'mods', shot: 'ModalAddModsToInstanceModrinth' },
  { id: 'friends', shot: 'Chat' },
  { id: 'skins', shot: 'SkinsScreen' },
] as const
const tab = ref<typeof TOUR[number]['id']>('home')
const autoplay = ref(false)
onMounted(() => { autoplay.value = !matchMedia('(prefers-reduced-motion: reduce)').matches })
function stepTab(step: number) {
  const index = TOUR.findIndex(entry => entry.id === tab.value)
  tab.value = TOUR[(index + step + TOUR.length) % TOUR.length]!.id
}
function moveTab(step: number) {
  autoplay.value = false
  stepTab(step)
  nextTick(() => document.getElementById(`tour-${tab.value}`)?.focus())
}
function pickTab(id: typeof tab.value) {
  autoplay.value = false
  tab.value = id
}
const LOADERS = ['Fabric', 'Forge', 'NeoForge', 'Quilt', 'Vanilla']
const tools = FEATURED_TOOLS.slice(0, 8)
const toolPath = (tool: Tool) => tool.page ? localePath(`/tools/${tool.id}`) : `${localePath('/tools')}#${tool.id}`
</script>

<template>
  <AeroPage>
    <AeroSky tag="section" tone="dusk" :stars="90" class="hero" aria-labelledby="hero-title">
      <template #scenery>
        <AeroMoon class="moon" />
        <AeroCloud class="cloud c1" :width="340" :height="30" :alpha="0.1" :seconds="140" />
        <AeroCloud class="cloud c2" :width="420" :height="34" :alpha="0.13" :seconds="110" />
        <AeroCloud class="cloud c3" :width="260" :height="28" :alpha="0.16" :seconds="90" />
        <div class="flock">
          <AeroFlyer src="/img/aero/fly-far.webp" x="87%" y="33%" width="min(130px, 11vw)" :depth="0.3" :delay="3" class="f-far" />
          <AeroFlyer src="/img/aero/fly-lead.webp" x="68%" y="9%" width="min(470px, 32vw)" :delay="0" class="f-lead" />
          <AeroFlyer src="/img/aero/fly-left.webp" x="1%" y="37%" width="min(400px, 28vw)" :depth="0.7" :delay="1" class="f-left" />
          <AeroFlyer src="/img/aero/fly-right.webp" x="72%" y="50%" width="min(400px, 27vw)" :depth="0.85" :delay="2" class="f-right" />
        </div>
      </template>

      <div class="aero-wrap hero-copy">
        <i18n-t keypath="aero.home.title" tag="h1" scope="global" class="aero-display" id="hero-title">
          <template #hl><span class="aero-hl">{{ t('aero.home.titleHl') }}</span></template>
        </i18n-t>
        <p class="aero-lede lede">{{ t(catalogOpen ? 'aero.home.lede' : 'aero.home.ledeClosed') }}</p>
        <div class="hero-actions">
          <AeroButton :href="downloadHref" variant="primary" size="lg" :icon="OS_ICON[os]">{{ t('hero.downloadFor', { os }) }}</AeroButton>
          <AeroButton :to="localePath('/launcher')" variant="ghost" size="lg">{{ t('aero.home.seeLauncher') }}</AeroButton>
        </div>
        <ul class="trust">
          <li><UIcon name="i-uil-check" aria-hidden="true" />{{ t('aero.home.trustFree') }}</li>
          <li><UIcon name="i-uil-laptop" aria-hidden="true" />{{ t('aero.home.trustPlatforms') }}</li>
          <li><UIcon name="i-simple-icons-github" aria-hidden="true" />{{ t('aero.home.trustOpen') }}</li>
        </ul>
      </div>

      <AeroWindow class="hero-shot" title="Spectra Launcher" :src="screenshot('MainMenu')" :alt="t('aero.home.shotAlt')" :width="1472" :height="862" />
    </AeroSky>

    <main>
      <section class="aero-section launcher" aria-labelledby="launcher-title">
        <div class="aero-wrap">
          <AeroSectionHead v-reveal>
            <i18n-t keypath="aero.home.launcherTitle" scope="global" tag="span" id="launcher-title">
              <template #hl><span class="aero-hl">{{ t('aero.home.launcherHl') }}</span></template>
            </i18n-t>
            <template #lede>{{ t('aero.home.launcherLede', { soon }) }}</template>
          </AeroSectionHead>
          <div v-reveal="{ delay: 0.1 }" class="tour">
            <div class="tour-tabs" role="tablist" :aria-label="t('aero.home.tourLabel')" @keydown.down.prevent="moveTab(1)" @keydown.right.prevent="moveTab(1)" @keydown.up.prevent="moveTab(-1)" @keydown.left.prevent="moveTab(-1)">
              <button v-for="entry in TOUR" :id="`tour-${entry.id}`" :key="entry.id" type="button" role="tab" :aria-selected="tab === entry.id" :tabindex="tab === entry.id ? 0 : -1" aria-controls="tour-panel" @click="pickTab(entry.id)">
                <b>{{ t(`aero.home.tour.${entry.id}.title`) }}</b><span>{{ t(`aero.home.tour.${entry.id}.text`, { soon }) }}</span>
                <i v-if="autoplay && tab === entry.id" class="tour-progress" aria-hidden="true" @animationend="stepTab(1)" />
              </button>
            </div>
            <p class="tour-note" aria-hidden="true">{{ t(`aero.home.tour.${tab}.text`, { soon }) }}</p>
            <AeroWindow id="tour-panel" role="tabpanel" :aria-labelledby="`tour-${tab}`" title="Spectra Launcher">
              <div class="tour-stage">
                <img v-for="entry in TOUR" :key="entry.id" class="tour-shot" :class="{ on: tab === entry.id }" :src="screenshot(entry.shot)" :alt="tab === entry.id ? t(`aero.home.tour.${entry.id}.title`) : ''" width="1472" height="862" loading="lazy">
              </div>
            </AeroWindow>
          </div>
          <NuxtLink :to="`${localePath('/launcher')}#features`" class="more tour-more">{{ t('aero.home.allFeatures') }}<UIcon name="i-uil-angle-right" aria-hidden="true" /></NuxtLink>
          <ul v-reveal class="loaders" :aria-label="t('aero.home.loadersLabel')">
            <li v-for="loader in LOADERS" :key="loader">{{ loader }}</li>
            <li class="sep" aria-hidden="true" />
            <li><UIcon name="i-simple-icons-modrinth" aria-hidden="true" />Modrinth</li>
            <li><UIcon name="i-simple-icons-curseforge" aria-hidden="true" />CurseForge</li>
          </ul>
        </div>
      </section>

      <section v-if="catalogOpen" class="aero-section decos" aria-labelledby="decos-title">
        <div class="aero-wrap decos-grid">
          <div v-reveal class="decos-copy">
            <i18n-t keypath="aero.home.decosTitle" tag="h2" scope="global" class="aero-headline" id="decos-title">
              <template #hl><span class="aero-hl-violet">{{ t('aero.home.decosHl') }}</span></template>
            </i18n-t>
            <p class="aero-lede">{{ t('aero.home.decosLede') }}</p>
            <ol class="how">
              <li><b>{{ t('aero.home.howPick') }}</b><span>{{ t('aero.home.howPickText') }}</span></li>
              <li><b>{{ t('aero.home.howTint') }}</b><span>{{ t('aero.home.howTintText') }}</span></li>
              <li><b>{{ t('aero.home.howPlay') }}</b><span>{{ t('aero.home.howPlayText') }}</span></li>
            </ol>
            <AeroButton :to="localePath('/decorations')" variant="violet" size="lg" icon="i-uil-star">{{ t('aero.home.openDecorations') }}</AeroButton>
          </div>
          <div class="lineup" role="img" :aria-label="t('aero.home.lineupLabel')">
            <figure v-reveal="{ delay: 0.15 }"><img src="/img/aero/lineup-krzyhu.webp" :alt="t('aero.home.lineupKrzyhu')" width="537" height="548" loading="lazy"></figure>
            <figure v-reveal><img src="/img/aero/lineup-mako.webp" :alt="t('aero.home.lineupMako')" width="537" height="548" loading="lazy"></figure>
            <figure v-reveal="{ delay: 0.3 }"><img src="/img/aero/lineup-bvnny.webp" :alt="t('aero.home.lineupBvnny')" width="537" height="548" loading="lazy"></figure>
          </div>
        </div>
      </section>

      <section class="aero-section" aria-labelledby="tools-title">
        <div class="aero-wrap tools-grid">
          <div>
            <AeroSectionHead v-reveal>
              <i18n-t keypath="aero.home.toolsTitle" scope="global" tag="span" id="tools-title">
                <template #count>{{ TOOLS.length }}</template>
                <template #hl><span class="aero-hl">{{ t('aero.home.toolsHl') }}</span></template>
              </i18n-t>
              <template #lede>{{ t('aero.home.toolsLede') }}</template>
            </AeroSectionHead>
            <ul v-reveal="{ delay: 0.1 }" class="tool-list">
              <li v-for="tool in tools" :key="tool.id">
                <NuxtLink :to="toolPath(tool)">
                  <span class="tool-icon"><UIcon :name="tool.icon" aria-hidden="true" /></span>
                  <span><b>{{ tool.name }}</b><span>{{ t(`tools.${tool.id}`) }}</span></span>
                </NuxtLink>
              </li>
            </ul>
            <NuxtLink :to="localePath('/tools')" class="more">{{ t('aero.home.toolsAll', { count: TOOLS.length }) }}<UIcon name="i-uil-angle-right" aria-hidden="true" /></NuxtLink>
          </div>
          <aside v-reveal="{ delay: 0.2 }" class="discord" aria-labelledby="discord-title">
            <UIcon name="i-simple-icons-discord" class="discord-mark" aria-hidden="true" />
            <h2 id="discord-title" class="aero-headline">{{ t('aero.home.discordTitle') }}</h2>
            <p>{{ t('aero.home.discordText') }}</p>
            <AeroButton :href="DISCORD_INVITE" size="lg" class="discord-btn">{{ t('aero.home.discordCta') }}</AeroButton>
          </aside>
        </div>
      </section>

      <section v-if="catalogOpen" class="aero-wrap py-8" aria-labelledby="creators-home-title">
        <AeroPanel tag="div" pad="lg" class="flex flex-wrap items-center justify-between gap-5">
          <div class="space-y-2">
            <h2 id="creators-home-title" class="aero-title">{{ t('creators.homeTitle') }}</h2>
            <p class="aero-muted">{{ t('creators.homeDescription') }}</p>
          </div>
          <AeroButton :to="localePath('/creators')" variant="violet" icon="i-uil-arrow-right">{{ t('creators.nav') }}</AeroButton>
        </AeroPanel>
      </section>

      <HomeNewsSection />
      <HomeNewsletterSection />

      <AeroSky tag="section" tone="dusk" :stars="40" :seed="11" class="closing" aria-labelledby="closing-title">
        <template #scenery>
          <AeroCloud class="cloud c4" :width="300" :height="28" :alpha="0.12" :seconds="120" />
          <AeroCloud class="cloud c5" :width="380" :height="32" :alpha="0.16" :seconds="100" />
          <AeroFlyer src="/img/aero/fly-right.webp" x="4%" y="10%" width="min(300px, 26vw)" class="closing-flyer" />
        </template>
        <div v-reveal class="aero-wrap closing-copy">
          <h2 id="closing-title" class="aero-display">{{ t('aero.home.closingTitle') }}</h2>
          <p class="aero-lede lede">{{ t('aero.home.closingLede') }}</p>
          <AeroButton :href="downloadHref" variant="primary" size="lg" :icon="OS_ICON[os]">{{ t('hero.downloadFor', { os }) }}</AeroButton>
        </div>
      </AeroSky>
    </main>
  </AeroPage>
</template>

<style scoped>
.hero { display: grid; justify-items: center; align-content: start; min-height: max(760px, 100svh); padding-top: calc(72px + 9vh); background: linear-gradient(180deg, #070918 0%, #101543 28%, #2a2470 50%, #5b3a8c 63%, #b0678a 73%, #3d2a63 86%, var(--aero-night) 100%); }
.moon { position: absolute; top: 17%; left: 9%; }
.cloud { position: absolute; }
.c1 { top: 58%; left: -4%; }
.c2 { top: 66%; left: 58%; }
.c3 { top: 74%; left: 22%; }
.c4 { top: 70%; left: 8%; }
.c5 { top: 80%; left: 60%; }
.flock { position: absolute; inset: 0; }
.hero-copy { display: grid; justify-items: center; gap: 22px; text-align: center; }
.hero-copy h1 { text-shadow: 0 4px 40px rgb(9 11 24 / 55%); }
.lede { max-width: 52ch; color: #d6daf0; }
.hero-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; margin-top: 8px; }
.trust { display: flex; flex-wrap: wrap; justify-content: center; gap: 22px; margin: 4px 0 0; padding: 0; list-style: none; color: #c9cee6; font-size: .92rem; font-weight: 500; }
.trust li { display: flex; align-items: center; gap: 8px; }
.trust li > :first-child { width: 16px; height: 16px; color: var(--aero-accent); }
.hero-shot { width: min(1080px, calc(100% - 48px)); margin-top: 72px; margin-bottom: -120px; mask-image: linear-gradient(#000 55%, transparent 96%); }
.hero-copy > * { animation: aero-rise .9s var(--aero-ease) both; }
.hero-copy > :nth-child(2) { animation-delay: .1s; }
.hero-copy > :nth-child(3) { animation-delay: .2s; }
.hero-copy > :nth-child(4) { animation-delay: .3s; }
.hero-shot { animation: aero-rise 1.2s .35s var(--aero-ease) both; }
.flock { animation: aero-glide-in 1.8s .1s var(--aero-ease) both; }
.moon { animation: aero-fade 1.6s var(--aero-ease) both; }

.launcher { padding-top: clamp(140px, 14vw, 200px); }
.tour { display: grid; grid-template-columns: 340px minmax(0, 1fr); gap: 40px; align-items: start; }
.tour-tabs { display: grid; gap: 6px; }
.tour-tabs button { position: relative; display: grid; gap: 4px; overflow: hidden; padding: 16px 18px; border: 1px solid transparent; border-radius: var(--aero-r); background: none; color: var(--aero-muted); font: inherit; text-align: left; cursor: pointer; transition: background .25s, border-color .25s, color .25s; }
.tour-tabs button b { color: var(--aero-soft); font-size: 1.05rem; font-weight: 650; }
.tour-tabs button span { font-size: .93rem; line-height: 1.45; }
.tour-tabs button:hover { background: rgb(255 255 255 / 4%); }
.tour-tabs button[aria-selected=true] { border-color: var(--aero-line-strong); background: var(--aero-panel); color: var(--aero-soft); }
.tour-tabs button[aria-selected=true] b { color: #fff; }
.tour-note { display: none; }
.tour-more { margin-top: 28px; }
.tour-progress { position: absolute; left: 0; bottom: 0; width: 100%; height: 2px; background: var(--aero-accent); transform-origin: left; animation: tour-progress 6s linear both; }
.tour:hover .tour-progress, .tour:focus-within .tour-progress { animation-play-state: paused; }
@keyframes tour-progress { from { transform: scaleX(0); } }
.tour-stage { display: grid; }
.tour-shot { grid-area: 1 / 1; display: block; width: 100%; height: auto; opacity: 0; transform: scale(1.03); filter: blur(4px); transition: opacity .6s var(--aero-ease), transform .9s var(--aero-ease), filter .6s var(--aero-ease); }
.tour-shot.on { opacity: 1; transform: none; filter: none; }
.loaders { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 28px; margin: 56px 0 0; padding: 26px 0 0; border-top: 1px solid var(--aero-line); color: var(--aero-muted); font-weight: 600; list-style: none; }
.loaders li { display: flex; align-items: center; gap: 8px; }
.loaders .sep { width: 1px; height: 18px; background: var(--aero-line-strong); }

.decos { overflow: hidden; background: linear-gradient(180deg, var(--aero-night) 0%, #120f2e 45%, var(--aero-night) 100%); }
.decos-grid { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); gap: 56px; align-items: center; }
.decos-copy { display: grid; justify-items: start; gap: 22px; }
.how { display: grid; gap: 2px; width: 100%; margin: 8px 0; padding: 0; list-style: none; counter-reset: how; }
.how li { display: grid; grid-template-columns: 36px 1fr; column-gap: 14px; padding: 14px 0; border-top: 1px solid var(--aero-line); counter-increment: how; }
.how li::before { content: counter(how); display: grid; place-items: center; grid-row: span 2; width: 32px; height: 32px; border-radius: 9px; background: rgb(155 132 255 / 14%); color: var(--aero-violet); font-size: .9rem; font-weight: 700; }
.how b { color: #fff; font-weight: 650; }
.how span { color: var(--aero-muted); font-size: .95rem; }
.lineup { position: relative; display: flex; justify-content: center; align-items: end; }
.lineup::before { content: ''; position: absolute; left: 4%; right: 4%; bottom: 0; height: 34%; border-radius: 50%; background: radial-gradient(closest-side, rgb(155 132 255 / 28%), transparent); filter: blur(10px); }
.lineup figure { position: relative; display: grid; justify-items: center; flex: none; width: 52%; margin: 0 -11%; }
.lineup figure:nth-child(2) { z-index: 1; }
.lineup img { width: 100%; height: auto; filter: drop-shadow(0 24px 24px rgb(0 0 0 / 50%)); }

.tools-grid { display: grid; grid-template-columns: minmax(0, 1fr) 380px; gap: 56px; align-items: start; }
.tool-list { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 20px; margin: 0 0 26px; padding: 0; list-style: none; }
.tool-list a { display: flex; align-items: center; gap: 14px; margin: 0 -12px; padding: 14px 12px; border-radius: var(--aero-r); color: inherit; text-decoration: none; transition: background .2s; }
.tool-list a:hover { background: rgb(255 255 255 / 4%); }
.tool-list b { display: block; font-weight: 650; }
.tool-list a > span:last-child > span { color: var(--aero-muted); font-size: .92rem; }
.tool-icon { display: grid; place-items: center; flex: none; width: 42px; height: 42px; border: 1px solid rgb(0 188 255 / 18%); border-radius: 11px; background: rgb(0 188 255 / 10%); color: var(--aero-accent); }
.more { display: inline-flex; align-items: center; gap: 6px; color: var(--aero-accent); font-weight: 650; text-decoration: none; }
.discord { display: grid; justify-items: start; gap: 16px; padding: 34px; overflow: hidden; border-radius: var(--aero-r-xl); background: radial-gradient(120% 80% at 100% 0%, #5865f2 0%, #4650d4 45%, #353fb8 100%); box-shadow: 0 40px 80px -40px rgb(0 0 0 / 80%); }
.discord p { color: #e6e8ff; }
.discord-mark { width: 52px; height: 52px; color: #fff; }
.discord-btn { --bg: #fff; --fg: #2b2f8f; --bd: transparent; }
.discord-btn:hover { --bg: #eef0ff; }

.closing { padding: 150px 0 170px; text-align: center; }
.closing-copy { display: grid; justify-items: center; gap: 20px; }

@media (max-width: 1100px) {
  .tour { grid-template-columns: 1fr; gap: 16px; }
  .tour-tabs { display: flex; flex-wrap: wrap; gap: 8px; }
  .tour-tabs button { padding: 9px 16px; border-color: var(--aero-line); border-radius: 999px; }
  .tour-tabs button b { font-size: .95rem; }
  .tour-tabs button span { display: none; }
  .tour-note { display: block; color: var(--aero-soft); }
  .tools-grid { grid-template-columns: 1fr; }
}
@media (max-width: 860px) {
  .decos-grid { grid-template-columns: 1fr; }
  .hero-shot { margin-bottom: -60px; }
}
@media (max-width: 640px) {
  .hero { min-height: auto; padding-top: 120px; }
  .flock { top: 64px; bottom: auto; height: 230px; }
  .f-far, .f-right, .moon, .c1, .c2, .c3 { display: none; }
  .f-lead { --x: 34% !important; --y: 2% !important; --w: 64vw !important; }
  .f-left { --x: -10% !important; --y: 46% !important; --w: 42vw !important; }
  .hero-copy { padding-top: 210px; }
  .hero-actions > * { width: 100%; }
  .hero-shot { margin-top: 140px; margin-bottom: -30px; }
  .tool-list { grid-template-columns: 1fr; }
  .closing { padding-top: 200px; }
  .closing-flyer { --x: 26% !important; --y: 4% !important; --w: 52vw !important; }
}
</style>
