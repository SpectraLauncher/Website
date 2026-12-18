import { DEFAULT_DECORATION_PLAYER } from '~~/shared/utils/decoration-player'

export function useWardrobeSkin(username: () => string | null | undefined) {
  const skinUrl = ref(DEFAULT_DECORATION_PLAYER.skin)
  const capeUrl = ref<string | null>()
  const skinModel = ref<'classic' | 'slim'>(DEFAULT_DECORATION_PLAYER.model)
  watch(username, async (name, _, onCleanup) => {
    let stale = false
    onCleanup(() => { stale = true })
    skinUrl.value = DEFAULT_DECORATION_PLAYER.skin
    skinModel.value = DEFAULT_DECORATION_PLAYER.model
    capeUrl.value = null
    if (import.meta.server || !name) return
    try {
      const skin = await $fetch<{ skin: string | null, cape: string | null, model: 'classic' | 'slim' }, '/api/mc-skin'>('/api/mc-skin', { query: { q: name } })
      if (!stale && skin.skin) { skinUrl.value = skin.skin; skinModel.value = skin.model; capeUrl.value = skin.cape }
    } catch {}
  }, { immediate: true })
  return { skinUrl, skinModel, capeUrl }
}
