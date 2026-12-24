<script setup lang="ts">
import type { ModSide, ModSideHit, ModSideRow, ModSideSource } from '~~/shared/utils/mod-sides'

const props = defineProps<{ source: ModSideSource, query: string, mods: ModSideRow[], disabled?: boolean }>()
defineEmits<{ pick: [hit: ModSideHit, side: ModSide] }>()

const { t } = useI18n()

const page = ref(1)
watch(() => props.query, () => { page.value = 1 })

const { data, status } = useFetch<{ hits: ModSideHit[], total: number }>('/api/admin/mod-sides/search', {
  query: computed(() => ({ source: props.source, q: props.query, page: page.value })), lazy: true, server: false,
})

function sideOf(hit: ModSideHit) {
  const sides = new Set(props.mods
    .filter(mod => hit.ids.includes(mod.id) || (props.source === 'modrinth' && mod.modrinth === hit.project))
    .map(mod => mod.side))
  return sides.size === 1 ? [...sides][0] : undefined
}
</script>

<template>
  <div>
    <UiPanel class="overflow-hidden" :aria-busy="status === 'pending'">
      <AdminModSideRow
        v-for="hit in data?.hits"
        :key="hit.project"
        :name="hit.name"
        :icon="hit.icon"
        :side="sideOf(hit)"
        :about="t('modSides.says', { client: t(`modSides.support.${hit.client}`), server: t(`modSides.support.${hit.server}`) })"
        :disabled="disabled"
        @pick="side => $emit('pick', hit, side)"
      />
      <p v-if="!data?.hits.length" class="p-12 text-center text-sm text-dimmed">
        {{ status === 'error' ? t('modSides.failed') : status === 'success' ? t('modSides.noMatch') : '…' }}
      </p>
    </UiPanel>
    <UPagination v-if="data && data.total > 20" v-model:page="page" class="mt-6 justify-center" :total="Math.min(data.total, 10_000)" :items-per-page="20" />
  </div>
</template>
