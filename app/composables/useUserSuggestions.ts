import { onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'

export interface SuggestedUser { id: string, username: string | null, name: string | null, image: string | null, mcUsername?: string | null }

export function useUserSuggestions(value: Ref<string>, enabled: Ref<boolean>) {
  const users = shallowRef<SuggestedUser[]>([]), loading = ref(false), failed = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined, controller: AbortController | undefined, generation = 0, last = ''
  const stop = () => { generation++; clearTimeout(timer); controller?.abort(); loading.value = false }
  watch([value, enabled], ([text, active]) => {
    stop(); failed.value = false
    const query = text.trim()
    if (query !== last) users.value = []
    last = query
    if (!active || query.length < 2 || query.length > 30) return
    const current = generation
    loading.value = true
    timer = setTimeout(async () => {
      controller = new AbortController()
      try {
        const result = await $fetch<{ users: SuggestedUser[] }>('/api/users', { query: { q: query }, signal: controller.signal, timeout: 5000 })
        if (current === generation) users.value = result.users.filter(user => Boolean(user.username))
      } catch { if (current === generation) failed.value = true }
      finally { if (current === generation) loading.value = false }
    }, 250)
  }, { immediate: true })
  onScopeDispose(stop)
  return { users, loading, failed }
}
