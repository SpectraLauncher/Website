<script setup lang="ts">
import { usePublishMenu } from '~/composables/usePublishMenu'
import { COMPACT_MENU_UI, contentMenu, launcherMenu } from '~/utils/contentMenu'
import type { DropdownMenuItem, NavigationMenuItem } from '@nuxt/ui'

const localePath = useLocalePath()

const auth = useAuthClient()
const session = useAuthSession()
const me = computed(() => session.value.data?.user as { username?: string, name?: string, image?: string, role?: string | null } | undefined)

const { t } = useI18n()
const accountName = computed(() => me.value?.username?.trim() || me.value?.name?.trim() || t('workspace.account'))

const route = useRoute()

// Through the ladder, never a literal: comparing to 'admin' hid the panel
// from the owner the moment roles gained a rung above it.
const isAdmin = computed(() => isStaff(me.value))

// While the catalog is closed it exists for the admin alone, and the server
// serves it to them — so the navigation has to reach it too, or the only way in
// is typing the address.
const catalogVisible = computed(() =>
    [true, 'true'].includes(useRuntimeConfig().public.catalogPublic) || isAdmin.value)

// Signing in is not enough: while the catalog is closed only the admin can put
// anything into it, and a button that always answers 404 is worse than none.
const canPublish = computed(() => Boolean(me.value) && catalogVisible.value)

const publishMenu = usePublishMenu()

const { unread, refresh: refreshNotifications } = useNotifications()

watch(me, (user, _, onCleanup) => {
    if (!import.meta.client || !user) return
    refreshNotifications()
    const timer = window.setInterval(() => {
        if (!document.hidden) refreshNotifications()
    }, 45_000)
    onCleanup(() => window.clearInterval(timer))
}, { immediate: true })

const items = computed<NavigationMenuItem[]>(() => [
    { label: 'nav.launcher', to: localePath('/launcher') },
    { label: 'nav.tools', to: localePath('/tools') },
    {
        label: 'nav.community',
        children: [
            { label: 'Badges', icon: 'i-uil-trophy', to: localePath('/badges'), description: 'nav.badgesDesc' },
            { label: 'GitHub', icon: 'i-simple-icons-github', target: '_blank', to: 'https://github.com/SpectraLauncher', description: 'nav.githubDesc' },
            { label: 'Discord', icon: 'i-simple-icons-discord', target: '_blank', to: DISCORD_INVITE, description: 'nav.discordDesc' },
        ]
    },
])

const tr = (list: NavigationMenuItem[]): NavigationMenuItem[] => list.map(i => ({
    ...i,
    label: i.label?.startsWith('nav.') ? t(i.label) : i.label,
    ...(i.description?.startsWith('nav.') && { description: t(i.description) }),
    ...(typeof i.badge === 'string' && i.badge.startsWith('nav.') && { badge: t(i.badge) }),
    ...(i.children && { children: tr(i.children as NavigationMenuItem[]) })
}))

// The same registry the account panel's sidebar draws, cut into the groups this
// dropdown shows. One list is what stops the two drifting apart, which they did
// twice: "My reports" reached the menu and not the panel, /library the reverse.
const accountNav = useAccountNav()

// Above the divider: yourself, and the two places you go to change something
// about yourself. Everything else is what you make here.
const ACCOUNT_FIRST = new Set(['overview', 'profile', 'notifications', 'messages', 'settings'])

const accountMenu = computed(() => {
    if (!me.value) return []

    const link = (item: SideNavItem) => ({ label: item.id === 'overview' ? t('workspace.dashboard') : item.label, icon: item.icon, to: item.to })
    const mine = accountNav.value.filter(item => ACCOUNT_FIRST.has(item.id)).map(link)
    const made = accountNav.value.filter(item => !ACCOUNT_FIRST.has(item.id)).map(link)

    const out: DropdownMenuItem[][] = [mine]
    if (made.length) out.push(made)
    if (isAdmin.value) out.push([{ label: t('nav.account.admin'), icon: 'i-uil-shield', to: localePath('/admin') }])
    out.push([{ label: t('nav.account.signOut'), icon: 'i-uil-sign-out-alt', onSelect: signOut }])
    return out
})

async function signOut() {
    await auth.signOut()
    await navigateTo(localePath('/'))
}

const localized = computed<NavigationMenuItem[]>(() => [
    catalogVisible.value
        ? { label: 'Launcher', icon: 'i-uil-home', children: launcherMenu(localePath, t), ui: COMPACT_MENU_UI }
        : { label: 'Launcher', icon: 'i-uil-home', to: localePath('/launcher') },
    ...(catalogVisible.value ? [{ label: 'Decorations', icon: 'i-uil-star', to: localePath('/decorations') }] : []),
    ...(catalogVisible.value ? [{ label: t('nav.content'), icon: 'i-uil-apps', children: contentMenu(localePath, t), ui: COMPACT_MENU_UI }] : []),
    { label: 'Tools', icon: 'i-uil-sliders-v', to: localePath('/tools') },
    { ...tr(items.value).at(-1)!, label: 'Community', icon: 'i-uil-users-alt' },
])

const menuOpen = ref(false)
watch(() => route.fullPath, () => { menuOpen.value = false })

const scrolled = ref(false)
const onScroll = () => { scrolled.value = window.scrollY > 24 }
onMounted(() => { onScroll(); window.addEventListener('scroll', onScroll, { passive: true }) })
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))

defineExpose({ items })
</script>

<template>
    <header class="spectra-navigation fixed z-100" :class="{ solid: scrolled || menuOpen, 'snow-cap': scrolled || menuOpen }">
        <div class="relative px-4 py-1 lg:px-5">

            <div class="navigation-row relative flex h-13 w-full items-center justify-between gap-3">
                <NuxtLink :to="localePath('/')" class="brand shrink-0 whitespace-nowrap">
                    <img src="/logo-transparent.png" alt="" class="size-[30px] shrink-0" />
                    Spectra
                </NuxtLink>

                <div id="nav" class="desktop-links">
                    <UNavigationMenu
                        :items="localized"
                        content-orientation="vertical"
                        :ui="{
                            viewport: 'sm:w-(--reka-navigation-menu-viewport-width) overflow-hidden',
                            content: 'min-w-72',
                            childLink: 'gap-3 p-3',
                            childLinkDescription: 'text-wrap',
                            link: 'whitespace-nowrap px-2 py-2 rounded-[10px] text-[15px] font-semibold text-(--aero-soft) before:rounded-[10px] hover:text-white hover:before:bg-white/6 data-[active]:text-white data-[active]:before:bg-white/8 xl:px-3'
                        }"
                    />
                </div>

                <div class="desktop-actions min-w-0 items-center justify-end gap-2">
                    <UButton
                        v-if="!me"
                        :to="localePath('/launcher')"
                        :label="t('nav.download')"
                        icon="i-uil-download-alt"
                        variant="ghost"
                        color="neutral"
                        class="shrink-0 rounded-xl"
                    />
                    <UDropdownMenu
                        v-if="canPublish"
                        :items="publishMenu"
                        :content="{ align: 'end' }"
                        :ui="{ content: 'w-56 rounded-2xl' }"
                    >
                        <UButton
                            color="primary"
                            variant="solid"
                            class="shrink-0 rounded-xl"
                            icon="i-uil-plus"
                            trailing-icon="i-uil-angle-down"
                            :label="t('nav.publish')"
                        />
                    </UDropdownMenu>
                    <UChip
                        v-if="me"
                        :show="unread > 0"
                        :text="unread > 99 ? '99+' : unread"
                        size="xl"
                        color="primary"
                        class="shrink-0"
                    >
                        <UButton
                            :to="localePath('/dashboard/notifications')"
                            icon="i-uil-bell"
                            variant="ghost"
                            color="neutral"
                            :aria-label="t('nav.account.notifications')"
                            class="rounded-xl cursor-pointer"
                        />
                    </UChip>
                    <UDropdownMenu
                        v-if="me"
                        :items="accountMenu"
                        :content="{ align: 'end' }"
                        :ui="{ content: 'w-56' }"
                    >
                        <UButton
                            :label="accountName"
                            :title="accountName"
                            :avatar="me.image ? { src: me.image } : undefined"
                            :icon="me.image ? undefined : 'i-uil-user-circle'"
                            trailing-icon="i-uil-angle-down"
                            variant="ghost"
                            color="neutral"
                            class="account min-w-16 max-w-52 cursor-pointer rounded-xl"
                        />
                    </UDropdownMenu>
                    <UButton
                        v-else
                        :to="localePath('/auth/login')"
                        :label="t('nav.login')"
                        variant="solid"
                        color="primary"
                        icon="i-uil-sign-in-alt"
                        class="shrink-0 cursor-pointer rounded-xl"
                    />
                </div>

                <div class="compact-nav flex items-center gap-1">
                    <UButton
                        class="rounded-xl"
                        variant="ghost"
                        color="neutral"
                        size="lg"
                        :icon="menuOpen ? 'i-uil-times' : 'i-uil-bars'"
                        :aria-label="t('nav.menu')"
                        :aria-expanded="menuOpen"
                        aria-controls="spectra-mobile-navigation"
                        @click="menuOpen = !menuOpen"
                    />
                </div>
            </div>

            <div
                id="spectra-mobile-navigation"
                :inert="!menuOpen"
                class="compact-nav relative grid overflow-hidden transition-[grid-template-rows] duration-300 ease-out"
                :class="menuOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
            >
                <div class="min-h-0">
                    <div class="mt-3 flex flex-col gap-4 border-t border-white/10 pt-4">
                        <UNavigationMenu
                            :items="localized"
                            orientation="vertical"
                            class="w-full"
                            :ui="{ childLink: 'gap-3 p-3', childLinkDescription: 'text-wrap' }"
                        />

                        <div class="flex flex-col gap-2">
                            <UButton
                                v-for="entry in (canPublish ? publishMenu : [])"
                                :key="entry.label"
                                :to="entry.to"
                                :label="entry.label"
                                :icon="entry.icon"
                                variant="soft"
                                color="primary"
                                class="w-full rounded-xl"
                                @click="entry.onSelect?.()"
                            />
                            <template v-if="me">
                                <UButton
                                    v-for="entry in accountMenu.flat()"
                                    :key="entry.label"
                                    :to="entry.to"
                                    :label="entry.label"
                                    :icon="entry.icon"
                                    variant="ghost"
                                    color="neutral"
                                    block
                                    class="justify-start rounded-xl"
                                    @click="entry.onSelect?.()"
                                />
                            </template>
                            <UButton
                                v-else
                                :to="localePath('/auth/login')"
                                :label="t('nav.login')"
                                variant="solid"
                                color="neutral"
                                icon="i-uil-sign-in-alt"
                                block
                                class="rounded-xl"
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </header>
</template>

<style scoped>
.spectra-navigation {
  top: calc(14px + var(--site-banner, 0px));
  left: max(14px, calc((100vw - 1400px) / 2));
  right: max(14px, calc((100vw - 1400px) / 2));
  border: 1px solid transparent;
  border-radius: 16px;
  color: var(--aero-text);
  font-family: var(--aero-display);
  transition: background .3s, border-color .3s, box-shadow .3s;
}
/* The blur sits on a pseudo-element: a backdrop-filter on the header itself
   makes it a backdrop root, and the submenus inside it then blur only the
   header instead of the page behind them. */
.spectra-navigation::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  pointer-events: none;
  transition: background .3s;
}
.spectra-navigation.solid {
  border-color: var(--aero-line-strong);
  box-shadow: 0 12px 40px -20px rgb(0 0 0 / 80%);
}
.spectra-navigation.solid::after {
  background: rgb(18 20 27 / 82%);
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
}
@supports not (backdrop-filter: blur(1px)) { .spectra-navigation.solid::after { background: #12141b; } }
.brand { display: flex; align-items: center; justify-self: start; gap: 10px; font-size: 1.2rem; font-weight: 800; letter-spacing: -.03em; }
.account { background: rgb(255 255 255 / 6%); box-shadow: inset 0 0 0 1px var(--aero-line-strong); }
.desktop-links, .desktop-actions { display: none; }
@media (width < 75rem) {
  .spectra-navigation { max-height: calc(100dvh - 28px - var(--site-banner, 0px)); overflow-y: auto; }
}
@media (min-width: 75rem) {
  .navigation-row { display: grid; grid-template-columns: max-content max-content minmax(0, 1fr); }
  .desktop-links { display: block; }
  .desktop-actions { display: flex; }
  .compact-nav { display: none; }
}
@media (min-width: 87.5rem) {
  .navigation-row { grid-template-columns: minmax(max-content, 1fr) max-content minmax(0, 1fr); }
}
@media (max-width: 640px) {
  .spectra-navigation { top: calc(10px + var(--site-banner, 0px)); left: 10px; right: 10px; border-radius: 15px; max-height: calc(100dvh - 20px - var(--site-banner, 0px)); overflow-y: auto; }
  /* A scrolling header would carry the pseudo-element away with its content,
     and the mobile submenus open inline, so the header blurs itself here. */
  .spectra-navigation.solid { background: rgb(18 20 27 / 82%); backdrop-filter: blur(16px) saturate(140%); -webkit-backdrop-filter: blur(16px) saturate(140%); }
  .spectra-navigation.solid::after { display: none; }
}
@media (prefers-reduced-motion: reduce) { .spectra-navigation, .spectra-navigation :deep(.transition-\[grid-template-rows\]) { transition: none; } }
</style>
