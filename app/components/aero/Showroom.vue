<script setup lang="ts">
const props = defineProps<{ tint?: string, nametag?: string }>()
const tint = computed(() => aeroTint(props.tint))
</script>

<template>
  <AeroSky tone="night" :stars="50" class="aero-showroom">
    <div class="aero-wrap grid">
      <figure class="stage" :style="{ '--tint': tint }">
        <AeroNametag v-if="nametag" class="tag">{{ nametag }}</AeroNametag>
        <div class="view"><slot name="stage" /></div>
        <figcaption v-if="$slots.caption" class="caption"><slot name="caption" /></figcaption>
      </figure>
      <AeroPanel tag="article" glass pad="lg" class="panel"><slot /></AeroPanel>
    </div>
  </AeroSky>
</template>

<style scoped>
.aero-showroom { padding: 108px 0 56px; }
.grid { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(340px, 420px); gap: 48px; align-items: center; }
.stage { position: relative; display: grid; justify-items: center; margin: 0; padding: 20px 0 40px; }
.stage::before { content: ''; position: absolute; left: 50%; top: 50%; width: min(560px, 90%); aspect-ratio: 1; translate: -50% -50%; border-radius: 50%; background: radial-gradient(closest-side, color-mix(in oklab, var(--tint) 40%, transparent), transparent); transition: background .6s; }
.stage::after { content: ''; position: absolute; left: 50%; bottom: 28px; width: min(380px, 60%); height: 46px; translate: -50% 0; border-radius: 50%; background: radial-gradient(closest-side, rgb(0 0 0 / 55%), transparent); }
.tag { position: absolute; top: 4%; z-index: 2; }
.view { position: relative; z-index: 1; display: flex; align-items: flex-end; justify-content: center; width: 100%; height: clamp(460px, calc(100vh - 220px), 660px); }
.view > :deep(img) { width: auto; max-width: 100%; height: 88%; object-fit: contain; }
.view > :deep(*) { max-width: 100%; }
.caption { position: relative; z-index: 2; display: flex; align-items: center; gap: 8px; padding: 6px 12px; border-radius: 999px; background: rgb(0 0 0 / 30%); color: var(--aero-soft); font-size: .85rem; font-weight: 500; }
.panel { display: grid; gap: 18px; }
@media (max-width: 980px) {
  .grid { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .view { height: 440px; }
}
</style>
