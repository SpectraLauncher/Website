<script setup lang="ts">
import { useUserSuggestions, type SuggestedUser } from '~/composables/useUserSuggestions'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{ disabled?: boolean, placeholder?: string, size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' }>(), { disabled: false, size: 'md' })
const value = defineModel<string>({ default: '' })
const emit = defineEmits<{ submit: [] }>()
const { t } = useI18n()
const session = useAuthSession()
const open = ref(false), selected = shallowRef<SuggestedUser | null>(null)
const enabled = computed(() => open.value && !props.disabled)
const { users, loading, failed } = useUserSuggestions(value, enabled)
const suggestions = computed(() => {
  const query = value.value.trim().toLowerCase()
  if (query.length < 2) return []
  const me = session.value?.data?.user as SuggestedUser | undefined
  const own = me?.username && (me.username.toLowerCase().startsWith(query) || me.mcUsername?.toLowerCase().startsWith(query)) ? [me] : []
  return [...own, ...users.value]
    .filter((user, index, all) => user.username && all.findIndex(other => other.id === user.id) === index)
    .sort((a, b) => Number(b.username!.toLowerCase() === query) - Number(a.username!.toLowerCase() === query))
    .slice(0, 8)
    .map(user => ({ ...user, label: user.username!, description: user.name && user.name !== user.username ? user.name : undefined, avatar: { src: user.image || undefined, alt: user.username!, size: '2xs' as const } }))
})
function update(name: unknown) {
  const username = typeof name === 'string' ? name : ''
  selected.value = suggestions.value.find(user => user.username === username) ?? null
  value.value = username
}
watch(value, name => { if (selected.value?.username !== name) selected.value = null })
function enter(event: KeyboardEvent) {
  if (event.defaultPrevented || (event.target as HTMLElement)?.getAttribute('aria-activedescendant')) { event.preventDefault(); return }
  emit('submit')
}
</script>

<template>
  <UInputMenu
    v-bind="$attrs" :model-value="value" v-model:open="open" mode="autocomplete" :items="suggestions"
    value-key="username" label-key="label" ignore-filter :disabled="disabled" :size="size" :loading="loading"
    :placeholder="placeholder || t('userLookup.placeholder')" :reset-search-term-on-blur="false" :reset-search-term-on-select="false"
    :open-on-focus="true" :open-on-click="true" autocomplete="off" :spellcheck="false" maxlength="30"
    @update:model-value="update" @keydown.enter="enter"
  >
    <template #leading><UAvatar v-if="selected" :src="selected.image || undefined" :alt="selected.username || ''" size="2xs" /><UIcon v-else name="i-lucide-user-round" class="size-4 text-muted" /></template>
    <template #item-label="{ item }"><span class="font-medium">{{ item.username }}</span></template>
    <template #empty><span role="status">{{ value.trim().length < 2 ? t('userLookup.minimum') : loading ? t('userLookup.loading') : failed ? t('userLookup.failed') : t('userLookup.empty') }}</span></template>
  </UInputMenu>
</template>
