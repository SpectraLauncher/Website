<script setup lang="ts">
import { ANALYTICS_PERIODS, analyticsBuckets, analyticsDay, type AnalyticsBucket, type AnalyticsPeriod } from '~~/shared/utils/org-analytics-range'

interface Point { day: string, views: number, downloads: number }
interface Row {
  id: string
  title: string
  path: string
  icon: string | null
  views: number
  downloads: number
  series: Point[]
}
interface Report {
  start: string
  end: string
  bucket: AnalyticsBucket
  projects: Row[]
  totals: { views: number, downloads: number }
}
type Metric = 'views' | 'downloads'
type Chart = 'line' | 'area' | 'bar'

/** One organization's projects, or everything the signed-in person publishes. */
const { org = '' } = defineProps<{ org?: string }>()
const { t, locale } = useI18n()
const localePath = useLocalePath()
const today = analyticsDay(Date.now())
const period = ref<AnalyticsPeriod>('30')
const from = ref(analyticsDay(Date.now() - 29 * 86_400_000))
const to = ref(today)
const applied = ref({ from: from.value, to: to.value })
const customValid = computed(() => Boolean(from.value && to.value && from.value <= to.value && to.value <= today))
const query = computed(() => ({
  ...(org ? { org } : {}),
  period: period.value,
  ...(period.value === 'custom' ? applied.value : {}),
}))
const { data, status, refresh } = await useFetch<Report>('/api/catalog/me/analytics', { query })
const options = computed(() => ANALYTICS_PERIODS.map(value => ({ value, label: t('catalog.analytics.periods.' + value) })))

const metric = ref<Metric>('views')
const chart = ref<Chart>('line')
const metrics: { key: Metric, icon: string, label: string }[] = [
  { key: 'views', icon: 'i-uil-eye', label: 'account.views' },
  { key: 'downloads', icon: 'i-uil-download-alt', label: 'catalog.org.downloads' },
]
const charts: { key: Chart, icon: string }[] = [
  { key: 'line', icon: 'i-uil-chart-line' }, { key: 'area', icon: 'i-uil-chart' }, { key: 'bar', icon: 'i-uil-chart-bar' },
]
const palette = ['#25c8ec', '#f4b65f', '#a990f8', '#65d7a2', '#f697b2', '#8caefb', '#c4ce70', '#e69c73']
const hidden = ref<string[]>([])
const visible = (id: string) => !hidden.value.includes(id)
function toggle(id: string) {
  hidden.value = visible(id) ? [...hidden.value, id] : hidden.value.filter(value => value !== id)
}

const dates = computed(() => data.value ? analyticsBuckets(data.value.start, data.value.end, data.value.bucket) : [])
const series = computed(() => (data.value?.projects ?? []).map((project, index) => {
  const values = new Map(project.series.map(point => [point.day, point[metric.value]]))
  return { ...project, color: palette[index % palette.length]!, values: dates.value.map(day => values.get(day) ?? 0) }
}))
const drawn = computed(() => series.value.filter(project => visible(project.id)))
const categories = computed(() => drawn.value.map(project => ({ key: project.id, label: project.title, color: project.color })))
const hasTraffic = computed(() => drawn.value.some(project => project.values.some(value => value > 0)))
const chartData = computed<Array<Record<string, number | string>>>(() => dates.value.map((day, index) => ({
  ...Object.fromEntries(drawn.value.map(project => [project.id, project.values[index] ?? 0])),
  day: date(day, day.slice(0, 4) !== data.value?.end.slice(0, 4)),
})))
const allSelected = computed(() => drawn.value.length === series.value.length ? true : drawn.value.length ? 'indeterminate' : false)
function selectAll(value: boolean | 'indeterminate') {
  hidden.value = value === true ? [] : series.value.map(project => project.id)
}
const number = (value: number) => Intl.NumberFormat(locale.value).format(value)
const date = (value: string, detailed = false) => Intl.DateTimeFormat(locale.value, {
  timeZone: 'UTC', day: 'numeric', month: 'short', ...(detailed ? { year: 'numeric' } : {}),
}).format(new Date(value + 'T00:00:00Z'))
</script>

<template>
  <div class="min-w-0 space-y-4">
    <UiPanel class="p-5 sm:p-6">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <slot />
        <div class="ml-auto flex flex-wrap items-end gap-2">
          <UFormField :label="t('catalog.analytics.period')">
            <USelect v-model="period" :items="options" icon="i-uil-calendar-alt" class="min-w-44" />
          </UFormField>
          <UButton variant="outline" color="neutral" icon="i-uil-sync" :aria-label="t('catalog.analytics.refresh')"
            :loading="status === 'pending'" @click="refresh()" />
        </div>
      </div>
      <form v-if="period === 'custom'" class="mt-4 flex flex-wrap items-end gap-2" @submit.prevent="applied = { from, to }">
        <UFormField :label="t('catalog.analytics.from')"><UInput v-model="from" type="date" :max="to || today" required /></UFormField>
        <UFormField :label="t('catalog.analytics.to')"><UInput v-model="to" type="date" :min="from" :max="today" required /></UFormField>
        <UButton type="submit" :disabled="!customValid" :label="t('catalog.analytics.apply')" />
      </form>
      <div class="mt-5 grid grid-cols-2 gap-3">
        <button v-for="item in metrics" :key="item.key" type="button" :aria-pressed="metric === item.key"
          class="rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-primary sm:p-4"
          :class="metric === item.key ? 'border-primary/60 bg-primary/10' : 'border-raised-line bg-raised hover:border-primary/40'"
          @click="metric = item.key">
          <span class="flex items-center justify-between gap-2 text-sm text-muted">
            {{ t(item.label) }} <UIcon :name="item.icon" class="size-4 shrink-0" />
          </span>
          <span class="mt-2 block text-2xl font-semibold tabular-nums text-highlighted">{{ data ? number(data.totals[item.key]) : '…' }}</span>
        </button>
      </div>
    </UiPanel>

    <UAlert v-if="status === 'error'" variant="subtle" color="error" icon="i-uil-exclamation-triangle" :description="t('auth.genericError')" />
    <UiPanel class="p-4 sm:p-5" :aria-busy="status === 'pending'">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="font-semibold text-highlighted">{{ t(metric === 'views' ? 'catalog.analytics.viewsOverTime' : 'catalog.analytics.downloadsOverTime') }}</h3>
          <p v-if="data" class="mt-1 text-xs text-muted">{{ date(data.start, true) }} – {{ date(data.end, true) }} · {{ t('catalog.analytics.buckets.' + data.bucket) }}</p>
        </div>
        <div class="flex gap-1" role="group" :aria-label="t('catalog.analytics.chartType')">
          <UButton v-for="item in charts" :key="item.key" size="sm" :icon="item.icon"
            :variant="chart === item.key ? 'subtle' : 'ghost'" :color="chart === item.key ? 'primary' : 'neutral'"
            :aria-pressed="chart === item.key" :label="t('catalog.analytics.charts.' + item.key)" @click="chart = item.key" />
        </div>
      </div>

      <p v-if="!data && status === 'pending'" role="status" class="my-12 text-center text-sm text-muted">{{ t('catalog.insights.loading') }}</p>
      <p v-else-if="!series.length" class="my-12 text-center text-sm text-muted">{{ t(org ? 'catalog.org.noProjects' : 'account.noProjects') }}</p>
      <UChart v-else-if="hasTraffic" :type="chart" :data="chartData" index="day" :categories="categories"
        :stacked="chart === 'bar'" curve="monotone" points tooltip :legend="true" :height="300" :format="number"
        :aria-label="t(metric === 'views' ? 'catalog.analytics.viewsOverTime' : 'catalog.analytics.downloadsOverTime')"
        class="mt-5 min-w-0" />
      <p v-else class="grid min-h-56 place-items-center text-center text-sm text-muted">
        {{ t(drawn.length ? 'catalog.analytics.noTraffic' : 'catalog.analytics.noSelected') }}
      </p>
    </UiPanel>

    <UiPanel v-if="series.length" class="overflow-hidden">
      <h3 class="px-5 py-4 font-semibold text-highlighted">{{ t('catalog.analytics.breakdown') }}</h3>
      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-sm">
          <thead class="border-y border-raised-line bg-raised text-muted">
            <tr>
              <th scope="col" class="p-3 pl-5 text-left font-medium">
                <div class="flex items-center gap-3">
                  <UCheckbox :model-value="allSelected" :aria-label="t('catalog.analytics.selectAll')" @update:model-value="selectAll" />
                  {{ t('catalog.analytics.project') }}
                </div>
              </th>
              <th scope="col" class="p-3 text-right font-medium">{{ t('account.views') }}</th>
              <th scope="col" class="p-3 pr-5 text-right font-medium">{{ t('catalog.org.downloads') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="project in series" :key="project.id" class="border-b border-raised-line last:border-0">
              <th scope="row" class="p-3 pl-5 text-left font-medium">
                <div class="flex items-center gap-3">
                  <UCheckbox :model-value="visible(project.id)"
                    :aria-label="t('catalog.analytics.includeProject', { name: project.title })"
                    @update:model-value="toggle(project.id)" />
                  <span class="size-2.5 shrink-0 rounded-full" :style="{ backgroundColor: project.color }" aria-hidden="true" />
                  <CatalogThumb :src="project.icon" fallback="i-uil-package" class="size-7 shrink-0" />
                  <NuxtLink :to="localePath(project.path)" class="hover:text-primary hover:underline">{{ project.title }}</NuxtLink>
                </div>
              </th>
              <td class="p-3 text-right tabular-nums">{{ number(project.views) }}</td>
              <td class="p-3 pr-5 text-right tabular-nums">{{ number(project.downloads) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </UiPanel>
  </div>
</template>
