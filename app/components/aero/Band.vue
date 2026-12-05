<template>
  <div class="aero-band" aria-hidden="true"><AeroStars :count="28" :seed="3" /></div>
</template>

<style scoped>
.aero-band { position: absolute; inset: 0 0 auto; z-index: -1; height: 300px; background: var(--aero-sky-night); opacity: .75; mask-image: linear-gradient(#000 25%, transparent); pointer-events: none; }
</style>
