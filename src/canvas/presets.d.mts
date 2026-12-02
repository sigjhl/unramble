import type { PresetId } from './types'

export type SlotTone = 'rose' | 'amber' | 'emerald' | 'sky' | 'violet' | 'neutral'

export interface PresetSlotDef {
  id: string
  title: string
  tone: SlotTone
  guidance: string
}

export interface MdtPreset {
  id: PresetId
  label: string
  headerHint: string
  slots: PresetSlotDef[]
}

export declare const MDT_PRESETS: Record<PresetId, MdtPreset>
export declare const PRESET_LIST: MdtPreset[]
export declare const ALL_SLOT_IDS: string[]
export declare function getPreset(id: string | null | undefined): MdtPreset | null
