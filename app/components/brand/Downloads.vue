<script setup lang="ts">
defineProps<{
  label: string
  files: readonly { label: string, href: string }[]
}>()
const { t } = useI18n()
</script>

<template>
  <ul class="brand-downloads">
    <li v-for="file in files" :key="file.href">
      <a :href="file.href" download :aria-label="t('brand.downloadFile', { name: label, size: file.label })">
        <UIcon name="i-uil-download-alt" aria-hidden="true" />
        {{ file.label }}
      </a>
    </li>
  </ul>
</template>

<style scoped>
.brand-downloads { display: flex; flex-wrap: wrap; gap: 7px; }
.brand-downloads a {
  display: inline-flex; min-height: 38px; align-items: center; gap: 6px; padding: 5px 9px;
  border: 1px solid var(--aero-line-strong); border-radius: var(--aero-r-sm);
  color: var(--aero-soft); font-size: .79rem; font-weight: 580; font-variant-numeric: tabular-nums;
  text-decoration: none; white-space: nowrap;
}
.brand-downloads svg, .brand-downloads .iconify { flex: none; width: 15px; height: 15px; }
.brand-downloads a:hover { background: var(--aero-panel-2); color: var(--aero-text); border-color: var(--aero-muted); }
@media (pointer: coarse) { .brand-downloads a { min-height: 44px; } }
</style>
