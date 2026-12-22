<script setup lang="ts">
const props = defineProps<{ at: number }>()
const { locale } = useI18n()
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => { now.value = Date.now() }, 60_000) })
onBeforeUnmount(() => clearInterval(timer))

const exact = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'long', timeStyle: 'medium' }).format(props.at))
const relative = computed(() => {
  const format = new Intl.RelativeTimeFormat(locale.value, { numeric: 'auto' })
  const day = (ms: number) => {
    const date = new Date(ms)
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000
  }
  const days = day(props.at) - day(now.value)
  const absolute = Math.abs(days)
  if (absolute >= 365) return format.format(Math.trunc(days / 365), 'year')
  if (absolute >= 30) return format.format(Math.trunc(days / 30), 'month')
  if (absolute >= 7) return format.format(Math.trunc(days / 7), 'week')
  return format.format(days, 'day')
})
</script>

<template>
  <UTooltip :text="exact">
    <time tabindex="0" :datetime="new Date(at).toISOString()" class="underline decoration-dotted decoration-muted underline-offset-4 focus-visible:outline-primary">{{ relative }}</time>
  </UTooltip>
</template>
