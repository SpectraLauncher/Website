<script setup lang="ts">
import { changeStaffRole, roleChoicesFor, type RoleTarget } from '~/utils/staffRole'

const props = defineProps<{ user: RoleTarget, viewer: string | null }>()
const emit = defineEmits<{ changed: [], failed: [message: string] }>()
const { ask } = useConfirm()
const busy = ref(false)

async function pick(choice: unknown) {
  busy.value = true
  try {
    const changed = await changeStaffRole(props.user, String(choice), {
      ask,
      send: (path, body) => $fetch(path, { method: 'PATCH', body }),
    })
    if (changed) emit('changed')
  }
  catch (e: any) { emit('failed', e?.data?.statusMessage || 'Could not change the role.') }
  finally { busy.value = false }
}
</script>

<template>
  <USelect
    v-if="!isOwner(user) && mayChangeRole({ role: viewer }, user.role, null)"
    :model-value="user.role ?? 'none'"
    :items="roleChoicesFor(viewer)"
    size="xs"
    class="w-32"
    :loading="busy"
    :aria-label="`Role of ${user.username || user.email}`"
    @update:model-value="pick"
  />
  <UIcon v-else-if="isOwner(user)" name="i-uil-award" class="size-4 text-amber-400" title="owner" />
  <UBadge v-else-if="user.role" size="sm" variant="subtle" :color="isAdmin(user) ? 'primary' : 'neutral'" :label="user.role" />
  <span v-else class="text-xs text-dimmed">—</span>
</template>
