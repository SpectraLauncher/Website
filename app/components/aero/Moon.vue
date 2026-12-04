<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 84 })
</script>

<template>
  <span class="aero-moon" :style="{ '--size': `${size}px` }" aria-hidden="true" />
</template>

<style scoped>
.aero-moon { position: absolute; width: var(--size); height: var(--size); background: #f3f0d8; outline: calc(var(--size) / 6) solid rgb(243 240 216 / 6%); }
.aero-moon::before { content: ''; position: absolute; left: 21%; top: 26%; width: 25%; height: 25%; background: #d8d4b6; box-shadow: calc(var(--size) * .38) calc(var(--size) * .21) 0 calc(var(--size) * -.04) #d8d4b6, calc(var(--size) * .1) calc(var(--size) * .43) 0 calc(var(--size) * -.07) #dedac0; }
</style>
