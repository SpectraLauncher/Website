import type { DecorationSlot } from './decorations'
import type { DecorationPlayer } from './decoration-player'

export interface DecorationVersionBundle {
  format: 1
  slot: DecorationSlot
  files: Record<string, any>
  allowOutline?: boolean
  previewPlayer?: DecorationPlayer
}

export interface DecorationVersionInput {
  baseSha512: string
  number: string
  changelog: string
  authorship: boolean
  files?: Record<string, unknown>
  bundle?: DecorationVersionBundle
  removeFiles?: string[]
  allowOutline?: boolean
}

export interface DecorationVersionPreview {
  sha512: string
  bundle: DecorationVersionBundle
}
