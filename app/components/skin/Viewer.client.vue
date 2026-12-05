<script setup lang="ts">
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  PARTS, SKIN_SIZE, overlayInflate, boxFaces, capeFaces, capeScale, partGeometry,
  type SkinModel, type UvRect
} from '~/utils/mc/skin'
import { PIVOTS } from '~/utils/mc/skinPose'
import { COSMETICS, wearCosmetic, type CosmeticSelection, type SkinParts, type WornCosmetic } from '~/lib/decorations/cosmeticModel'
import { cameraProgress, fitDistance, framingDistance, presentationFor, reactionWeight, shortestTurn, type Reaction } from '~/lib/decorations/presentation'
import { resolveDecorationSettings } from '~~/shared/utils/decoration-options'
import { capeAngles, previewCapeTexture } from '~/lib/decorations/cape'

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
  /** Frames the whole character and its decorations, even when it wears none. */
  fit?: boolean
  /** Shows off the worn decoration with this id each time `key` changes. */
  presentation?: { id: string, key: number } | null
}>(), { cape: null, spin: true, parts: null, animation: 'none', yaw: 0, cosmetics: () => [], outline: false, transparent: false, interactive: true, distance: 52, travel: false, fit: false, presentation: null })

const emit = defineEmits<{ previewError: [message: string] }>()
const selectionId = (selection: CosmeticSelection) => typeof selection === 'string' ? selection : selection.id
let worn: { id: string, effect: WornCosmetic }[] = []
let building = false
let framedIds: string | null = null
let fitted: { target: THREE.Vector3, radius: number, corners: [number, number, number][] } | null = null
let pendingPresentation: string | null = null
let clock = 0
let showing: {
  start: number
  camera: { from: THREE.Spherical, fromTarget: THREE.Vector3, to: THREE.Spherical, toTarget: THREE.Vector3, free?: boolean } | null
  reaction: Reaction | null
  cut: number | null
} | null = null
let cosmeticGeneration = 0
let cosmeticAnchor: THREE.Group | undefined
let inView = true
let visibility: IntersectionObserver | undefined
let reducedMotion = false
let motionQuery: MediaQueryList | undefined

function onMotionPreference(event: MediaQueryListEvent) {
  reducedMotion = event.matches
  if (reducedMotion) showing = null
}

function clearCosmetics() {
  cosmeticGeneration++
  for (const { effect } of worn) effect.remove()
  worn = []
  cosmeticAnchor?.removeFromParent()
  cosmeticAnchor = undefined
}

async function buildCosmetics() {
  clearCosmetics()
  if (!player) return
  buildCape()
  building = true
  const generation = cosmeticGeneration
  const anchor = new THREE.Group() as SkinParts
  anchor.position.y = 24
  cosmeticAnchor = anchor
  player.add(anchor)
  for (const [part, group] of Object.entries(joints)) anchor[part as keyof Pick<SkinParts, 'head' | 'body' | 'rightArm' | 'leftArm' | 'rightLeg' | 'leftLeg'>] = group
  anchor.cape = capeMesh!
  const selections = [...props.cosmetics]
  const effects = await Promise.allSettled(selections.map(id => wearCosmetic(id, anchor, props.outline)))
  effects.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      if (generation !== cosmeticGeneration) result.value.remove()
      else worn.push({ id: selectionId(selections[index]!), effect: result.value })
    } else if (generation === cosmeticGeneration) emit('previewError', 'The 3D decoration could not load. Please try again.')
  })
  if (generation !== cosmeticGeneration) {
    anchor.removeFromParent()
    return
  }
  building = false
  // A rebuild that loaded everything clears an earlier failure.
  if (effects.every(result => result.status === 'fulfilled')) emit('previewError', '')
  for (const { effect } of worn) effect.update(clock)
  const ids = selections.map(selectionId).join(',')
  if ((selections.length || props.fit) && ids !== framedIds) {
    framedIds = ids
    fitCamera()
  }
  startPresentation()
}

/** Where the camera has to be to show the whole character; moved there at once unless a presentation will take it. */
function fitCamera() {
  if (!player || !camera || !controls) return
  player.updateWorldMatrix(true, true)
  const bounds = new THREE.Box3().setFromObject(player)
  for (const { effect } of worn) for (const object of effect.objects ?? []) bounds.expandByObject(object)
  const size = bounds.getSize(new THREE.Vector3())
  const target = bounds.getCenter(new THREE.Vector3())
  // Sits the character a little above the controls laid over the bottom of the stage.
  target.y -= size.y * 0.04
  const radius = fitDistance(size, camera.fov, camera.aspect, props.distance, 0.04)
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1 ? bounds.max.x : bounds.min.x, i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z].map((value, axis) => value - target.getComponent(axis)) as [number, number, number])
  fitted = { target, radius, corners }
  controls.maxDistance = Math.max(120, radius * 2)
  camera.far = Math.max(500, radius * 3)
  camera.updateProjectionMatrix()
  if (pendingPresentation && !reducedMotion) return
  const direction = camera.position.clone().sub(controls.target).normalize()
  controls.target.copy(target)
  camera.position.copy(target).addScaledVector(direction, radius)
  controls.update()
}

function startPresentation() {
  const id = pendingPresentation
  if (!id || building || !player || !camera || !controls) return
  const entry = worn.find(item => item.id === id)
  const selection = props.cosmetics.find(item => selectionId(item) === id)
  pendingPresentation = null
  if (!entry || !selection) return fitCamera()
  const item = typeof selection === 'string' ? COSMETICS.find(cosmetic => cosmetic.id === selection)! : selection
  const options = resolveDecorationSettings(item, typeof selection === 'string' ? undefined : selection.settings)
  const side = options.side === 'right' ? -1 : options.side === 'left' ? 1 : undefined
  const plan = presentationFor(item.slot, side)
  if (!plan) return fitCamera()
  const target = fitted?.target.clone() ?? controls.target.clone()
  const to = new THREE.Spherical(
    (fitted?.radius ?? camera.position.distanceTo(controls.target)) * plan.zoom,
    (90 - plan.elevation) * Math.PI / 180,
    player.rotation.y + plan.azimuth * Math.PI / 180,
  )
  const direction = new THREE.Vector3().setFromSpherical(new THREE.Spherical(1, to.phi, to.theta))
  if (fitted) to.radius = Math.max(to.radius, framingDistance(fitted.corners, direction.toArray(), camera.fov, camera.aspect))
  if (reducedMotion) {
    showing = null
    controls.target.copy(target)
    camera.position.copy(target).add(new THREE.Vector3().setFromSpherical(to))
    controls.update()
    return
  }
  const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
  to.theta = from.theta + shortestTurn(from.theta, to.theta)
  showing = { start: clock, camera: { from, fromTarget: controls.target.clone(), to, toTarget: target }, reaction: plan.reaction, cut: null }
  if (options.caps.entrance) entry.effect.play(options.caps.entrance, clock)
}

function stepPresentation() {
  if (!showing || !camera || !controls) return
  const elapsed = clock - showing.start
  if (showing.camera) {
    const { from, fromTarget, to, toTarget, free } = showing.camera
    const t = cameraProgress(elapsed)
    const held = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    const at = new THREE.Spherical(from.radius + (to.radius - from.radius) * t, free ? held.phi : from.phi + (to.phi - from.phi) * t, free ? held.theta : from.theta + (to.theta - from.theta) * t)
    controls.target.lerpVectors(fromTarget, toTarget, t)
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(at))
    if (t >= 1) showing.camera = null
  }
  const reaction = showing.reaction
  const weight = reaction ? reactionWeight(reaction, elapsed, showing.cut) : 0
  if (reaction && weight > 0) {
    const turn = (group: THREE.Object3D | undefined, angles: [number, number, number] | undefined) => {
      if (!group || !angles) return
      group.rotation.x += angles[0] * RAD * weight
      group.rotation.y += angles[1] * RAD * weight
      group.rotation.z += angles[2] * RAD * weight
    }
    turn(joints.head, reaction.pose.head)
    turn(torso, reaction.pose.torso)
    turn(joints.rightArm, reaction.pose.rightArm)
    turn(joints.leftArm, reaction.pose.leftArm)
  }
  if (!showing.camera && (!reaction || elapsed >= reaction.duration || (showing.cut !== null && weight === 0))) showing = null
}

/** The user took the camera: leave the turning to them, still pull back far enough to show everything, and let the character settle. */
function interruptPresentation() {
  if (!showing) return
  if (showing.camera) showing.camera.free = true
  showing.cut ??= clock - showing.start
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
  void buildCosmetics()
}

function buildCape() {
  if (!player) return

  disposeGroup(capeMesh)
  capeMesh = undefined
  capeTexture?.dispose()
  capeTexture = undefined

  const pivot = new THREE.Group()
  const needsPreviewCape = props.cosmetics.some(item => typeof item !== 'string' && ['cape', 'cloak'].includes(item.slot))
  if (props.cape || needsPreviewCape) {
    let canvas = props.cape
    if (!canvas) {
      const cloth = previewCapeTexture()
      canvas = document.createElement('canvas')
      canvas.width = cloth.width; canvas.height = cloth.height
      canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(cloth.data), cloth.width, cloth.height), 0, 0)
    }
    capeTexture = pixelTexture(canvas)
    const geometry = new THREE.BoxGeometry(10, 16, 1)
    applyUv(geometry, capeFaces(capeScale(canvas.width, canvas.height)), canvas.width, canvas.height)
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: capeTexture }))
    mesh.position.set(0, -8, -0.5)
    pivot.add(mesh)
  }
  pivot.rotation.x = capeAngles(0, false)[0]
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
  controls.addEventListener('start', interruptPresentation)
  frameCamera()

  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  reducedMotion = motionQuery.matches
  motionQuery.addEventListener('change', onMotionPreference)
  buildPlayer()

  const loop = (now: number) => {
    frame = requestAnimationFrame(loop)
    if (!started) started = now
    if (!inView || document.hidden) return
    const seconds = reducedMotion ? 0 : (now - started) / 1000
    clock = seconds
    if (props.spin && player && !reducedMotion) player.rotation.y += 0.006
    animate(seconds)
    if (capeMesh) capeMesh.rotation.set(...capeAngles(seconds, props.animation === 'walk', torso?.rotation.x ?? 0))
    for (const { effect } of worn) effect.update(seconds)
    stepPresentation()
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
    if (fitted && !showing) fitCamera()

    renderer.render(scene, camera)
  })
  observer.observe(el)
  visibility = new IntersectionObserver(([entry]) => { inView = Boolean(entry?.isIntersecting) })
  visibility.observe(el)
}

watch(host, (el) => {
  if (!el || renderer) return
  try { init(el) } catch { emit('previewError', '3D preview is unavailable in this browser. Check hardware acceleration and try again.') }
}, { immediate: true, flush: 'post' })

watch(() => [props.skin, props.model, props.parts, props.yaw], buildPlayer)
watch(() => props.cape, buildCosmetics)
watch(() => [props.cosmetics, props.outline], buildCosmetics, { deep: true })
watch(() => props.presentation?.key, () => {
  pendingPresentation = props.presentation?.id ?? null
  startPresentation()
}, { immediate: true })
watch(() => props.distance, frameCamera)

onBeforeUnmount(() => {
  motionQuery?.removeEventListener('change', onMotionPreference)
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
