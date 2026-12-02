type Vec3 = [number, number, number]
export interface SphereEmitter {
  offset: Vec3
  radius: number
  surface_only?: boolean
  direction?: Vec3 | 'inwards' | 'outwards'
}

export function sphereParticleSpawn(sphere: SphereEmitter, random: Vec3) {
  const angle = random[0] * Math.PI * 2, y = random[1] * 2 - 1
  const radius = sphere.radius * (sphere.surface_only ? 1 : Math.cbrt(random[2]))
  const circle = Math.sqrt(Math.max(0, 1 - y * y)) * radius
  const relative: Vec3 = [Math.cos(angle) * circle, y * radius, Math.sin(angle) * circle]
  const direction = Array.isArray(sphere.direction) ? [...sphere.direction] as Vec3 : relative.map(value => sphere.direction === 'inwards' ? -value : value) as Vec3
  const length = Math.hypot(...direction)
  return {
    position: relative.map((value, i) => value + sphere.offset[i]!) as Vec3,
    direction: direction.map(value => length ? value / length : 0) as Vec3,
  }
}
