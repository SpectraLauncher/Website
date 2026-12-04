<script setup lang="ts">
const props = withDefaults(defineProps<{
  to?: string | Record<string, unknown>
  href?: string
  variant?: 'primary' | 'violet' | 'ghost' | 'plain'
  size?: 'sm' | 'md' | 'lg'
  icon?: string
  sub?: string
  block?: boolean
  pressed?: boolean
  disabled?: boolean
  type?: 'button' | 'submit'
}>(), { variant: 'plain', size: 'md', type: 'button' })

const tag = computed(() => props.to ? resolveComponent('NuxtLink') : props.href ? 'a' : 'button')
const attrs = computed(() => props.to ? { to: props.to } : props.href ? { href: props.href } : { type: props.type, disabled: props.disabled })
</script>

<template>
  <component
    :is="tag"
    v-bind="attrs"
    class="aero-btn"
    :class="[variant, size, { block, stacked: sub }]"
    :aria-pressed="pressed === undefined ? undefined : pressed"
    :aria-disabled="disabled && tag !== 'button' ? true : undefined"
  >
    <UIcon v-if="icon" :name="icon" class="aero-btn-icon" aria-hidden="true" />
    <span v-if="sub" class="aero-btn-text"><slot /><span class="aero-btn-sub">{{ sub }}</span></span>
    <slot v-else />
  </component>
</template>

<style scoped>
.aero-btn { --bg: var(--aero-raised); --fg: var(--aero-text); --bd: var(--aero-line-strong); display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 46px; padding: 0 20px; border: 1px solid var(--bd); border-radius: 12px; background: var(--bg); color: var(--fg); font: 650 1rem/1.1 var(--aero-display); letter-spacing: -.01em; text-decoration: none; white-space: nowrap; cursor: pointer; transition: background .2s, border-color .2s, transform .2s var(--aero-ease); }
.aero-btn:hover { --bg: #2f3440; }
.aero-btn:active { transform: translateY(1px) scale(.99); }
.primary { --bg: var(--aero-accent); --fg: var(--aero-accent-ink); --bd: transparent; box-shadow: 0 10px 24px -12px rgb(0 0 0 / 70%), inset 0 1px 0 rgb(255 255 255 / 35%); }
.primary:hover { --bg: var(--aero-accent-hover); }
.violet { --bg: var(--aero-violet-deep); --fg: #fff; --bd: rgb(255 255 255 / 12%); box-shadow: 0 10px 24px -12px rgb(0 0 0 / 70%), inset 0 1px 0 rgb(255 255 255 / 20%); }
.violet:hover { --bg: #6a55e8; }
.ghost { --bg: rgb(255 255 255 / 4%); }
.ghost:hover { --bg: rgb(255 255 255 / 9%); }
.lg { min-height: 56px; padding: 0 28px; font-size: 1.06rem; border-radius: 14px; }
.sm { min-height: 38px; padding: 0 14px; font-size: .92rem; border-radius: 10px; }
.block { width: 100%; }
.stacked { text-align: left; }
.aero-btn[aria-pressed=true] { --bg: rgb(69 221 142 / 14%); --fg: #8ff0bd; --bd: rgb(69 221 142 / 35%); box-shadow: none; }
.aero-btn:disabled, .aero-btn[aria-disabled=true] { opacity: .55; cursor: not-allowed; transform: none; }
.aero-btn-icon { width: 20px; height: 20px; flex: none; }
.aero-btn-sub { display: block; margin-top: 4px; font: 500 .78rem/1 var(--aero-display); opacity: .72; }
@media (pointer: coarse) { .sm { min-height: 44px; } }
</style>
