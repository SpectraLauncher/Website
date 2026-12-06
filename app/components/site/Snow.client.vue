<script setup lang="ts">
// Seasonal falling snow over the whole site. app.vue mounts it only in the
// snow season; it draws nothing for visitors who ask for reduced motion.
const canvas = ref<HTMLCanvasElement>()
let stop = () => {}

onMounted(async () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  // A .client component's template ref is not set yet when hydration calls onMounted.
  await nextTick()
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (!el || !ctx) return
  let w = 0
  let h = 0
  let flakes: { x: number, y: number, r: number, speed: number, sway: number, a: number }[] = []

  const flake = (y = Math.random() * h) => {
    const r = 0.6 + Math.random() * 1.9
    return { x: Math.random() * w, y, r, speed: 0.25 + r * 0.32, sway: Math.random() * Math.PI * 2, a: 0.25 + r * 0.18 }
  }

  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2)
    w = innerWidth
    h = innerHeight
    el.width = w * dpr
    el.height = h * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    flakes = Array.from({ length: Math.min(140, Math.round(w / 14)) }, () => flake())
  }

  let last = performance.now()
  let raf = 0
  const tick = (now: number) => {
    const dt = Math.min((now - last) / 16.7, 3)
    last = now
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = '#fff'
    for (const f of flakes) {
      f.sway += 0.012 * dt
      f.y += f.speed * dt
      f.x += Math.sin(f.sway) * 0.35 * dt
      if (f.y > h + 4) Object.assign(f, flake(-4))
      ctx.globalAlpha = f.a
      ctx.beginPath()
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
      ctx.fill()
    }
    raf = requestAnimationFrame(tick)
  }

  size()
  addEventListener('resize', size)
  raf = requestAnimationFrame(tick)
  stop = () => {
    cancelAnimationFrame(raf)
    removeEventListener('resize', size)
  }
})

onBeforeUnmount(() => stop())
</script>

<template>
  <canvas ref="canvas" class="site-snow" aria-hidden="true" />
</template>

<style>
.site-snow { position: fixed; inset: 0; z-index: 40; width: 100%; height: 100%; pointer-events: none; }
</style>
