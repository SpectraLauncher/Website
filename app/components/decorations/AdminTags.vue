<script setup lang="ts">
import { DECORATION_CATEGORIES, DECORATION_TAGS, type Decoration, type DecorationTag } from '~~/shared/utils/decorations'

const props = defineProps<{ decorations: Decoration[] }>()
const emit = defineEmits<{ changed: [] }>()
const search = ref('')
const saving = ref('')
const problem = ref('')
const salesOpen = [true, 'true'].includes(useRuntimeConfig().public.decorationSales as boolean | string)
const shown = computed(() => props.decorations.filter(item => item.title.toLowerCase().includes(search.value.trim().toLowerCase())))

async function setPrice(item: Decoration, value: string | number) {
  const priceMinor = Math.round(Number(value || 0) * 100)
  if (priceMinor === item.priceMinor) return
  saving.value = item.projectId!; problem.value = ''
  try { await $fetch('/api/admin/decorations/price', { method: 'POST', body: { projectId: item.projectId, priceMinor } }); emit('changed') }
  catch (error: any) { problem.value = error.data?.statusMessage || `The price of ${item.title} could not be saved.` }
  finally { saving.value = '' }
}
async function toggle(item: Decoration, tag: DecorationTag) {
  const now = item.tags ?? []
  const tags = now.includes(tag) ? now.filter(entry => entry !== tag) : [...now, tag]
  saving.value = item.projectId!; problem.value = ''
  try { await $fetch('/api/admin/decorations/tags', { method: 'POST', body: { projectId: item.projectId, tags } }); emit('changed') }
  catch (error: any) { problem.value = error.data?.statusMessage || `The tags of ${item.title} could not be saved.` }
  finally { saving.value = '' }
}
</script>

<template>
  <UiPanel class="mb-8 p-6">
    <h2 class="text-lg font-semibold">Tags and prices</h2>
    <p class="mt-2 max-w-2xl text-sm leading-relaxed text-muted">Tags show on a decoration’s card, and every tag in use gets its own shelf at the top of the catalog. A price above 0 EUR puts a decoration on sale; accounts that bought it keep it if the price changes.<template v-if="!salesOpen"> Sales are off (NUXT_PUBLIC_DECORATION_SALES), so everyone else sees every decoration as free and nothing can be bought.</template></p>
    <UInput v-model="search" type="search" icon="i-pixelarticons-search" placeholder="Find a decoration" aria-label="Find a decoration" class="mt-5 w-full max-w-sm" />
    <p v-if="problem" class="mt-4 text-sm text-red-300" role="alert">{{ problem }}</p>
    <ul class="mt-4">
      <li v-for="item in shown" :key="item.id" class="flex flex-wrap items-center justify-between gap-3 border-t border-panel-line py-3">
        <div class="min-w-0">
          <p class="truncate text-sm font-semibold">{{ item.title }}</p>
          <p class="mt-0.5 text-xs text-muted">{{ DECORATION_CATEGORIES.find(category => category.id === item.slot)?.label }}</p>
        </div>
        <UInput
          type="number" min="0" max="100" step="0.01" size="xs" class="w-24"
          :model-value="item.priceMinor / 100" :disabled="saving === item.projectId" :aria-label="`Price of ${item.title} in EUR`"
          @change="setPrice(item, ($event.target as HTMLInputElement).value)"
        ><template #trailing><span class="text-xs text-muted">EUR</span></template></UInput>
        <div class="flex flex-wrap gap-1.5" role="group" :aria-label="`Tags of ${item.title}`">
          <UButton
            v-for="tag in DECORATION_TAGS"
            :key="tag.id"
            size="xs"
            :color="item.tags?.includes(tag.id) ? 'primary' : 'neutral'"
            :variant="item.tags?.includes(tag.id) ? 'soft' : 'outline'"
            :aria-pressed="item.tags?.includes(tag.id) ?? false"
            :disabled="saving === item.projectId"
            :label="tag.label"
            @click="toggle(item, tag.id)"
          />
        </div>
      </li>
    </ul>
    <p v-if="!shown.length" class="mt-4 text-sm text-muted">No published decorations match.</p>
  </UiPanel>
</template>
