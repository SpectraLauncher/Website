<script setup lang="ts">
const props = defineProps<{ name: string }>()

// Registry: category id -> icon, one entry per value in CATEGORIES
// (shared/utils/catalog-types.ts). Adding a category there means adding a line
// here; an unmapped one falls back to the tag, so nothing renders blank.
const ICONS: Record<string, string> = {
  'head': 'i-uil-award',
  'back': 'i-uil-cloud',
  'tail': 'i-uil-bolt',
  'companion': 'i-uil-heart',
  'particles': 'i-uil-star',
  'animation': 'i-uil-play',
  // mod
  'adventure': 'i-uil-compass',
  'cursed': 'i-uil-robot',
  'decoration': 'i-uil-swatchbook',
  'economy': 'i-uil-coins',
  'equipment': 'i-uil-shield',
  'food': 'i-uil-utensils',
  'game-mechanics': 'i-uil-dice-five',
  'library': 'i-uil-book-open',
  'magic': 'i-uil-flask-potion',
  'management': 'i-uil-sliders-v',
  'minigame': 'i-uil-trophy',
  'mobs': 'i-uil-bug',
  'optimization': 'i-uil-tachometer-fast',
  'social': 'i-uil-users-alt',
  'storage': 'i-uil-archive',
  'technology': 'i-uil-processor',
  'transportation': 'i-uil-bus',
  'utility': 'i-uil-wrench',

  // modpack
  'challenging': 'i-uil-bullseye',
  'combat': 'i-uil-crosshair',
  'kitchen-sink': 'i-uil-layers',
  'lightweight': 'i-uil-wind',
  'multiplayer': 'i-uil-users-alt',
  'quests': 'i-uil-clipboard-notes',

  // resourcepack
  'audio': 'i-uil-volume-up',
  'blocks': 'i-uil-cube',
  'entities': 'i-uil-user',
  'environment': 'i-uil-globe',
  'fonts': 'i-uil-font',
  'gui': 'i-uil-web-grid',
  'items': 'i-uil-box',
  'locale': 'i-uil-language',
  'models': 'i-uil-polygon',
  'realistic': 'i-uil-camera',
  'simplistic': 'i-uil-circle',
  'themed': 'i-uil-paint-tool',
  'tweaks': 'i-uil-slider-h',
  'vanilla-like': 'i-uil-flower',

  '8x-': 'i-uil-image-resize-square',
  '16x': 'i-uil-image-resize-square',
  '32x': 'i-uil-image-resize-square',
  '48x': 'i-uil-image-resize-square',
  '64x': 'i-uil-image-resize-square',
  '128x': 'i-uil-image-resize-square',
  '256x': 'i-uil-image-resize-square',
  '512x+': 'i-uil-image-resize-square',

  // shader
  'atmosphere': 'i-uil-cloud',
  'bloom': 'i-uil-brightness',
  'cartoon': 'i-uil-brush-alt',
  'colored-lighting': 'i-uil-lightbulb-alt',
  'fantasy': 'i-uil-archway',
  'foliage': 'i-uil-trees',
  'path-tracing': 'i-uil-bolt',
  'pbr': 'i-uil-tear',
  'performance': 'i-uil-tachometer-fast',
  'potato': 'i-uil-battery-empty',
  'low': 'i-uil-signal',
  'medium': 'i-uil-signal-alt',
  'high': 'i-uil-signal-alt-3',
  'screenshot': 'i-uil-camera',
  'reflections': 'i-uil-image',
  'semi-realistic': 'i-uil-camera',
  'shadows': 'i-uil-moon',

  // addon
  'appearance': 'i-uil-paint-tool',
  'instances': 'i-uil-folder',
  'integrations': 'i-uil-plug',
  'theme': 'i-uil-adjust-half',

  // schematic
  'base': 'i-uil-map-pin',
  'farm': 'i-uil-trees',
  'house': 'i-uil-home',
  'interior': 'i-uil-bed',
  'landscape': 'i-uil-map',
  'medieval': 'i-uil-archway',
  'modern': 'i-uil-building',
  'redstone': 'i-uil-circuit',
  'ship': 'i-uil-anchor',
  'statue': 'i-uil-user',
  'tower': 'i-uil-university',
  'transport': 'i-uil-bus',

  // plugin
  'admin-tools': 'i-uil-constructor',
  'anti-grief': 'i-uil-lock',
  'chat': 'i-uil-chat',
  'moderation': 'i-uil-eye',
  'permissions': 'i-uil-key-skeleton',
  'protection': 'i-uil-shield',
  'teleportation': 'i-uil-exchange',
  'world-management': 'i-uil-globe',
  'worldgen': 'i-uil-map',
}

const icon = computed(() => ICONS[props.name] ?? 'i-uil-label')
</script>

<template>
  <UIcon :name="icon" class="size-3.5 shrink-0" />
</template>
