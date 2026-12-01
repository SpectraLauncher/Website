<script setup lang="ts">
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  PARTS, SKIN_SIZE, overlayInflate, boxFaces, capeFaces, capeScale, partGeometry,
  type SkinModel, type UvRect
} from '~/utils/mc/skin'
import { PIVOTS } from '~/utils/mc/skinPose'
import { wearCosmetic, type CosmeticSelection, type SkinParts, type WornCosmetic } from '~/lib/decorations/cosmeticModel'

const props = withDefaults(defineProps<{
  skin: HTMLCanvasElement | null
  model: SkinModel
  cape?: HTMLCanvasElement | null
  spin?: boolean
  parts?: string[] | null
  animation?: SkinAnimation
  yaw?: number
  cosmetics?: CosmeticSelection[]
  outline?: boolean
  transparent?: boolean
  interactive?: boolean
  distance?: number
  travel?: boolean
}>(), { cape: null, spin: true, parts: null, animation: 'none', yaw: 0, cosmetics: () => [], outline: false, transparent: false, interactive: true, distance: 52, travel: false })

const emit = defineEmits<{ previewError: [message: string] }>()
let worn: WornCosmetic[] = []
let cosmeticGeneration = 0
let cosmeticAnchor: THREE.Group | undefined
let inView = true
let visibility: IntersectionObserver | undefined
let reducedMotion = false

function clearCosmetics() {
  cosmeticGeneration++
  for (const effect of worn) effect.remove()
  worn = []
  cosmeticAnchor?.removeFromParent()
  cosmeticAnchor = undefined
}

async function buildCosmetics() {
  clearCosmetics()
  if (!player) return
  const generation = cosmeticGeneration
  const anchor = new THREE.Group() as SkinParts
  anchor.position.y = 24
  cosmeticAnchor = anchor
  player.add(anchor)
  for (const [part, group] of Object.entries(joints)) anchor[part as keyof Pick<SkinParts, 'head' | 'body' | 'rightArm' | 'leftArm' | 'rightLeg' | 'leftLeg'>] = group
  const effects = await Promise.allSettled(props.cosmetics.map(id => wearCosmetic(id, anchor, props.outline)))
  for (const result of effects) {
    if (result.status === 'fulfilled') {
      if (generation !== cosmeticGeneration) result.value.remove()
      else worn.push(result.value)
    } else if (generation === cosmeticGeneration) emit('previewError', 'The 3D decoration could not load. Please try again.')
  }
  if (generation !== cosmeticGeneration) anchor.removeFromParent()
  else if (props.cosmetics.length && player && camera && controls) {
    for (const effect of worn) effect.update(0)
    player.updateWorldMatrix(true, true)
    const bounds = new THREE.Box3().setFromObject(player)
    const size = bounds.getSize(new THREE.Vector3())
    const center = bounds.getCenter(new THREE.Vector3())
    const halfFov = Math.tan(camera.fov * Math.PI / 360)
    const distance = Math.max(props.distance, size.y / (2 * halfFov), size.x / (2 * halfFov * camera.aspect)) * 1.12
    controls.target.copy(center)
    controls.maxDistance = Math.max(120, distance * 2)
    camera.position.set(center.x, center.y + 3, distance)
    camera.far = Math.max(500, distance * 3)
    camera.updateProjectionMatrix()
    controls.update()
  }
}

const host = ref<HTMLElement>()

const joints: Record<string, THREE.Group> = {}
let torso: THREE.Group | undefined
let started = 0

const PUNCH_MS = 340
let punchUntil = 0

const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()
let downOn: { x: number, y: number } | null = null

let renderer: THREE.WebGLRenderer | undefined
let scene: THREE.Scene | undefined
let camera: THREE.PerspectiveCamera | undefined
let controls: OrbitControls | undefined
let player: THREE.Group | undefined
let capeMesh: THREE.Object3D | undefined
let skinTexture: THREE.CanvasTexture | undefined
let capeTexture: THREE.CanvasTexture | undefined
let observer: ResizeObserver | undefined
let frame = 0

const pixelTexture = (source: HTMLCanvasElement) => {
  const texture = new THREE.CanvasTexture(source)
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestFilter
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

const applyUv = (geometry: THREE.BoxGeometry, faces: UvRect[], texW: number, texH: number) => {
  const uv = geometry.attributes.uv as THREE.BufferAttribute

  faces.forEach((rect, i) => {
    const u0 = rect.x / texW
    const u1 = (rect.x + rect.w) / texW
    const top = 1 - rect.y / texH
    const bottom = 1 - (rect.y + rect.h) / texH
    const v0 = rect.flipV ? bottom : top
    const v1 = rect.flipV ? top : bottom

    uv.setXY(i * 4 + 0, u0, v0)
    uv.setXY(i * 4 + 1, u1, v0)
    uv.setXY(i * 4 + 2, u0, v1)
    uv.setXY(i * 4 + 3, u1, v1)
  })

  uv.needsUpdate = true
}

const disposeGroup = (group: THREE.Object3D | undefined) => {
  if (!group) return
  group.traverse((node) => {
    const mesh = node as THREE.Mesh
    mesh.geometry?.dispose()
    const material = mesh.material as THREE.Material | undefined
    material?.dispose()
  })
  group.parent?.remove(group)
}

function buildPlayer() {
  if (!scene || !props.skin) return

  clearCosmetics()
  disposeGroup(player)
  skinTexture?.dispose()
  skinTexture = pixelTexture(props.skin)

  player = new THREE.Group()

  for (const key of Object.keys(joints)) delete joints[key]

  const HIP: [number, number, number] = [0, 12, 0]
  torso = new THREE.Group()
  torso.position.set(HIP[0], HIP[1], HIP[2])
  player.add(torso)

  const visible = props.parts ? PARTS.filter(p => props.parts!.includes(p.id)) : PARTS

  for (const part of visible) {
    const { size, position } = partGeometry(part, props.model)
    const [w, h, d] = size

    const pivot = PIVOTS[part.id] ?? [0, 0, 0]
    const onTorso = part.id !== 'rightLeg' && part.id !== 'leftLeg'
    const parent = onTorso ? torso : player

    const group = new THREE.Group()
    group.position.set(
      pivot[0] - (onTorso ? HIP[0] : 0),
      pivot[1] - (onTorso ? HIP[1] : 0),
      pivot[2] - (onTorso ? HIP[2] : 0)
    )
    parent.add(group)
    joints[part.id] = group

    const local = new THREE.Vector3(position[0] - pivot[0], position[1] - pivot[1], position[2] - pivot[2])

    const base = new THREE.BoxGeometry(w, h, d)
    applyUv(base, boxFaces(part.uv[0]!, part.uv[1]!, w, h, d), SKIN_SIZE, SKIN_SIZE)
    const mesh = new THREE.Mesh(base, new THREE.MeshBasicMaterial({ map: skinTexture }))
    mesh.position.copy(local)
    group.add(mesh)

    if (!part.overlayUv) continue

    const inflate = overlayInflate(part.id)
    const outer = new THREE.BoxGeometry(w + inflate, h + inflate, d + inflate)
    applyUv(outer, boxFaces(part.overlayUv[0]!, part.overlayUv[1]!, w, h, d), SKIN_SIZE, SKIN_SIZE)
    const outerMesh = new THREE.Mesh(outer, new THREE.MeshBasicMaterial({
      map: skinTexture,
      transparent: true,
      alphaTest: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide
    }))
    outerMesh.position.copy(local)
    outerMesh.renderOrder = 1
    group.add(outerMesh)
  }

  player.rotation.y = props.yaw * Math.PI / 180

  scene.add(player)
  buildCape()
  void buildCosmetics()
}

function buildCape() {
  if (!player) return

  disposeGroup(capeMesh)
  capeMesh = undefined
  capeTexture?.dispose()
  capeTexture = undefined

  if (!props.cape) return

  capeTexture = pixelTexture(props.cape)

  const geometry = new THREE.BoxGeometry(10, 16, 1)
  applyUv(geometry, capeFaces(capeScale(props.cape.width, props.cape.height)), props.cape.width, props.cape.height)

  const pivot = new THREE.Group()
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: capeTexture }))
  mesh.position.set(0, -8, -0.5)
  pivot.add(mesh)
  pivot.position.set(0, 24, -2)
  pivot.rotation.x = 0.18

  capeMesh = pivot
  pivot.position.set(0, 24 - 12, -2)
  ;(torso ?? player).add(pivot)
}

const RAD = Math.PI / 180

function animate(time: number) {
  if (!player || !torso) return

  const rest = () => {
    torso!.rotation.set(0, 0, 0)
    player!.position.set(0, 0, 0)
    for (const group of Object.values(joints)) group.rotation.set(0, 0, 0)
  }

  if (props.animation === 'walk') {
    rest()
    const swing = Math.sin(time * 5.2) * 0.75
    if (props.travel) player.position.x = Math.sin(time * 1.1) * 5

    if (joints.rightArm) joints.rightArm.rotation.x = swing
    if (joints.leftArm) joints.leftArm.rotation.x = -swing
    if (joints.rightLeg) joints.rightLeg.rotation.x = -swing
    if (joints.leftLeg) joints.leftLeg.rotation.x = swing
    if (joints.head) joints.head.rotation.y = Math.sin(time * 1.3) * 0.12
    return
  }

  if (props.animation === 'crouch') {
    rest()
    torso.rotation.x = 26 * RAD
    player.position.y = -2

    if (joints.head) joints.head.rotation.x = -18 * RAD
    if (joints.rightArm) joints.rightArm.rotation.x = -8 * RAD
    if (joints.leftArm) joints.leftArm.rotation.x = -8 * RAD
    if (joints.rightLeg) joints.rightLeg.rotation.x = -14 * RAD
    if (joints.leftLeg) joints.leftLeg.rotation.x = -14 * RAD
    return
  }

  rest()
  const idle = Math.sin(time * 1.6) * 0.04
  if (joints.rightArm) joints.rightArm.rotation.z = -idle
  if (joints.leftArm) joints.leftArm.rotation.z = idle
}

function applyPunch() {
  const left = punchUntil - performance.now()
  if (left <= 0) return

  const progress = 1 - left / PUNCH_MS
  const arc = Math.sin(progress * Math.PI)

  if (joints.rightArm) {
    joints.rightArm.rotation.x -= arc * 1.7
    joints.rightArm.rotation.z -= arc * 0.25
  }
  if (torso) torso.rotation.y -= arc * 0.14
}

function frameCamera() {
  if (!camera || !controls) return
  const headOnly = props.parts?.length === 1 && props.parts[0] === 'head'
  camera.position.set(0, headOnly ? 29 : 20, headOnly ? 22 : props.distance)
  controls.target.set(0, headOnly ? 28 : 16, 0)
  controls.update()
}

function init(el: HTMLElement) {
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(45, el.clientWidth / Math.max(1, el.clientHeight), 0.1, 500)

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(el.clientWidth, el.clientHeight)
  el.appendChild(renderer.domElement)

  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.enablePan = false
  controls.enabled = props.interactive
  controls.enableZoom = false
  controls.minDistance = 24
  controls.maxDistance = 120
  frameCamera()

  buildPlayer()

  const loop = (now: number) => {
    frame = requestAnimationFrame(loop)
    if (!started) started = now
    if (!inView || document.hidden) return
    const seconds = reducedMotion ? 0 : (now - started) / 1000
    if (props.spin && player && !reducedMotion) player.rotation.y += 0.006
    animate(seconds)
    for (const effect of worn) effect.update(seconds)
    applyPunch()
    controls?.update()
    if (renderer && scene && camera) renderer.render(scene, camera)
  }
  frame = requestAnimationFrame(loop)

  const canvas = renderer.domElement

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button === 0) downOn = { x: event.clientX, y: event.clientY }
  })

  canvas.addEventListener('pointerup', (event) => {
    const start = downOn
    downOn = null

    if (event.button !== 0 || !start || !camera || !player) return
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4) return

    const box = canvas.getBoundingClientRect()
    pointer.x = ((event.clientX - box.left) / box.width) * 2 - 1
    pointer.y = -((event.clientY - box.top) / box.height) * 2 + 1

    raycaster.setFromCamera(pointer, camera)
    if (raycaster.intersectObject(player, true).length) punchUntil = performance.now() + PUNCH_MS
  })

  observer = new ResizeObserver(() => {
    if (!renderer || !camera || !scene || !el.clientWidth) return

    camera.aspect = el.clientWidth / Math.max(1, el.clientHeight)
    camera.updateProjectionMatrix()
    renderer.setSize(el.clientWidth, el.clientHeight)

    renderer.render(scene, camera)
  })
  observer.observe(el)
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  visibility = new IntersectionObserver(([entry]) => { inView = Boolean(entry?.isIntersecting) })
  visibility.observe(el)
}

watch(host, (el) => {
  if (!el || renderer) return
  try { init(el) } catch { emit('previewError', '3D preview is unavailable in this browser. Check hardware acceleration and try again.') }
}, { immediate: true, flush: 'post' })

watch(() => [props.skin, props.model, props.parts, props.yaw], buildPlayer)
watch(() => props.cape, buildCape)
watch(() => [props.cosmetics, props.outline], buildCosmetics, { deep: true })
watch(() => props.distance, frameCamera)

onBeforeUnmount(() => {
  observer?.disconnect()
  visibility?.disconnect()
  clearCosmetics()
  cancelAnimationFrame(frame)
  controls?.dispose()
  disposeGroup(player)
  skinTexture?.dispose()
  capeTexture?.dispose()
  renderer?.dispose()
  renderer?.domElement.remove()
  renderer = undefined
})

defineExpose({ frameCamera })
</script>

<template>
  <div ref="host" class="h-[420px] w-full rounded-2xl" :class="[transparent ? 'bg-transparent' : 'bg-[#0b0f16]', interactive ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none']" />
</template>
