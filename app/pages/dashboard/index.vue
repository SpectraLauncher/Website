<script setup lang="ts">
import { useWardrobeSkin } from '~/composables/useWardrobeSkin'
import { DECORATION_CATEGORIES, type Decoration } from '~~/shared/utils/decorations'
import { DEFAULT_DECORATION_PLAYER } from '~~/shared/utils/decoration-player'

definePageMeta({ middleware: 'decorations', layout: 'account' })

const { t } = useI18n()
const localePath = useLocalePath()
const session = useAuthSession()
const me = computed(() => session.value.data?.user)
const name = computed(() => me.value?.name || me.value?.username || t('workspace.account'))
const route = useRoute()
useSeoMeta({ title: () => t('workspace.dashboard'), robots: 'noindex, nofollow' })

const { data: wardrobe, error: wardrobeError, refresh: refreshWardrobe } = await useFetch('/api/catalog/decorations/wardrobe', { key: 'account-wardrobe' })
if (wardrobeError.value?.statusCode === 401) {
  await navigateTo({ path: localePath('/auth/login'), query: { next: route.fullPath } })
}
const { data: catalog, error: catalogError, refresh: refreshCatalog } = await useFetch('/api/catalog/decorations')
const { skinUrl, skinModel, capeUrl } = useWardrobeSkin(() => wardrobe.value?.mcUsername)
const items = computed<Decoration[]>(() => catalog.value?.items ?? [])
const equipped = computed(() => items.value
  .filter(item => wardrobe.value?.wear.includes(item.id))
  .map(item => ({ ...item, settings: wardrobe.value?.settings?.[item.id] })))
const slotLabel = (slot: string) => DECORATION_CATEGORIES.find(category => category.id === slot)?.label ?? slot
</script>

<template>
  <div class="grid min-w-0 gap-4 sm:gap-5">
    <div class="player">
      <UAvatar :src="me?.image || undefined" :alt="name" class="size-14 rounded-2xl sm:size-16" />
      <div class="min-w-0 flex-1">
        <h1 class="text-highlighted">{{ name }}</h1>
        <p v-if="me?.username" class="mt-1 truncate text-sm text-dimmed">@{{ me.username }}</p>
      </div>
      <div class="player-actions">
        <NuxtLink v-if="me?.username" :to="localePath(`/u/${me.username}`)" class="player-action">
          <UIcon name="i-pixelarticons-external-link" />{{ t('workspace.profile') }}
        </NuxtLink>
        <NuxtLink :to="localePath('/dashboard/settings?tab=profile')" class="player-action">
          <UIcon name="i-pixelarticons-edit" />{{ t('workspace.edit') }}
        </NuxtLink>
      </div>
    </div>

    <section v-if="catalogError || wardrobeError" class="workspace-panel workspace-row" role="alert">
      <h2>{{ t('workspace.wardrobeTitle') }}</h2>
      <span class="text-sm text-muted">{{ t('workspace.loadError') }}</span>
      <UButton :label="t('workspace.retry')" @click="refreshWardrobe(); refreshCatalog()" />
    </section>
    <section v-else class="workspace-panel outfit">
      <div class="outfit-player">
        <ClientOnly>
          <DecorationsPreview
            :cosmetics="equipped"
            :skin-url="skinUrl"
            :player-name="wardrobe?.mcUsername || DEFAULT_DECORATION_PLAYER.name"
            :cape-url="capeUrl"
            :model="skinModel"
            fit
          />
        </ClientOnly>
      </div>
      <div class="outfit-body">
        <div class="workspace-row">
          <div>
            <h2>{{ t('workspace.wardrobeTitle') }}</h2>
            <p class="mt-1 text-sm text-dimmed">{{ equipped.length ? t('workspace.equipped', { n: equipped.length }) : t('workspace.none') }}</p>
          </div>
          <NuxtLink :to="localePath('/dashboard/decorations')" class="player-action change">
            <UIcon name="i-pixelarticons-shirt" />{{ t('workspace.outfit') }}
          </NuxtLink>
        </div>
        <div v-if="equipped.length" class="outfit-slots">
          <NuxtLink v-for="item in equipped" :key="item.id" :to="localePath(`/dashboard/decorations?slot=${item.slot}`)">
            <span class="outfit-image"><DecorationsRender :item="item" :size="256" decorative /></span>
            <span class="min-w-0">
              <span class="mb-1 block text-sm text-dimmed">{{ slotLabel(item.slot) }}</span>
              <span class="block wrap-anywhere font-semibold">{{ item.title }}</span>
            </span>
          </NuxtLink>
        </div>
      </div>
    </section>
    <AccountNotifications compact />
  </div>
</template>

<style scoped>
.player, .player-actions, .player-action, .outfit-slots a { display: flex; align-items: center; gap: 12px; }
.player { min-height: 74px; gap: 18px; margin-bottom: 4px; }
.player-action { justify-content: center; border-radius: 9px; gap: 9px; padding: 9px 15px; min-height: 40px; background: var(--ui-bg-accented); font-size: .875rem; font-weight: 600; }
.player-action:hover { background: #3d4653; }
.player-action > span { font-size: 18px; }
.player-action.change { color: #082831; background: var(--ui-primary); }
.player-action.change:hover { background: var(--workspace-link); }
.outfit { display: grid; grid-template-columns: 27% minmax(0, 1fr); align-items: center; gap: 26px; padding: 0 26px 0 13px; min-height: 228px; }
.outfit-player { height: 222px; min-width: 0; }
.outfit-body { padding-block: 24px; }
.outfit-slots { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(185px, 100%), 1fr)); gap: 16px; margin-top: 20px; padding-top: 21px; border-top: 1px solid var(--ui-border); }
.outfit-slots a { font-size: .9375rem; }
.outfit-slots a:hover { color: var(--workspace-link); }
.outfit-image { flex: none; display: block; width: 60px; height: 62px; background: var(--color-raised); border-radius: 9px; }
@media (max-width: 1130px) {
  .outfit { gap: 16px; padding-right: 20px; }
  .outfit-slots { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .outfit-image { width: 48px; height: 52px; }
}
@media (max-width: 710px) {
  .player { flex-wrap: wrap; gap: 12px; margin-bottom: 0; }
  .player-actions { width: 100%; gap: 8px; }
  .player-action { flex: auto; gap: 6px; min-height: 42px; padding: 9px 6px; font-size: .8125rem; }
  .outfit { grid-template-columns: 36% minmax(0, 1fr); gap: 12px; padding: 16px; min-height: 0; }
  .outfit-body { display: contents; }
  .outfit-player { height: 140px; }
  .outfit-slots { grid-column: 1 / -1; margin: 0; gap: 10px; padding-top: 14px; }
  .outfit-slots a { gap: 7px; font-size: .8125rem; }
  .outfit-image { width: 36px; height: 42px; }
  .outfit-slots .text-sm { font-size: .75rem; }
}
@media (max-width: 374px) { .player-action > span { display: none; } }
</style>
