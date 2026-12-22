<script setup lang="ts">
import type { Component } from 'vue'

const props = defineProps<{ name: string }>()

// Registry: loader id -> the drawn mark next to this file. To add one, drop the
// svg in app/components/icon/ and add the pair here; anything unmapped falls
// back to the generic plug, so a loader nobody has drawn yet still renders.
const MARKS: Record<string, Component> = {
  fabric: resolveComponent('IconFabric'),
  quilt: resolveComponent('IconQuilt'),
  forge: resolveComponent('IconForge'),
  neoforge: resolveComponent('IconNeoforge'),
  minecraft: resolveComponent('IconVanilla'),
  vanilla: resolveComponent('IconVanilla'),
}

// The platform marks in public/platform-logos come from Modrinth's loader registry.
const LOGOS = new Set([
  'iris', 'optifine', 'canvas', 'bukkit', 'spigot', 'paper', 'purpur', 'folia', 'sponge', 'bungeecord', 'velocity', 'waterfall', 'geyser',
  'modloader', 'babric', 'rift', 'nilloader', 'ornithe', 'liteloader', 'legacy-fabric', 'java-agent',
])
const id = computed(() => props.name.toLowerCase())
const mark = computed(() => MARKS[id.value])
const logo = computed(() => LOGOS.has(id.value) ? `url(/platform-logos/${id.value}.svg)` : undefined)
</script>

<template>
  <component :is="mark" v-if="mark" class="size-3.5 shrink-0" aria-hidden="true" />
  <span v-else-if="logo" class="inline-block size-3.5 shrink-0 bg-current [mask-position:center] [mask-repeat:no-repeat] [mask-size:contain]"
    :style="{ maskImage: logo }" aria-hidden="true" />
  <UIcon v-else name="i-uil-plug" class="size-3.5 shrink-0" aria-hidden="true" />
</template>
