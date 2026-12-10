<script setup lang="ts">
// A promotional code for the next purchase. Hidden behind a link so the price stays
// the first thing people read; the server checks the code when the checkout opens.
const code = defineModel<string>({ required: true })
const open = ref(Boolean(code.value))
</script>

<template>
  <div class="promo">
    <button v-if="!open" type="button" class="promo-toggle" @click="open = true">Have a code?</button>
    <label v-else class="promo-field">
      <span class="promo-label">Promo code</span>
      <input v-model="code" class="aero-input" type="text" maxlength="32" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Enter a code">
      <span class="promo-hint">Applied when you click Buy. A free purchase still opens the checkout, at 0 €.</span>
    </label>
  </div>
</template>

<style scoped>
.promo-toggle { padding: 0; border: 0; background: none; color: #c9bcff; font-size: .85rem; font-weight: 600; cursor: pointer; }
.promo-toggle:hover { text-decoration: underline; }
.promo-field { display: grid; gap: 6px; max-width: 320px; }
.promo-label { font-size: .8rem; font-weight: 600; color: var(--aero-muted); }
.promo-field .aero-input { min-height: 40px; text-transform: uppercase; }
.promo-hint { color: var(--aero-muted); font-size: .78rem; line-height: 1.5; }
</style>
