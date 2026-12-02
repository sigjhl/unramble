export interface GeminiModelOption {
  id: string
  label: string
  thinkingLevels: string[]
  defaultThinkingLevel: string
}

export const GEMINI_MODELS: GeminiModelOption[]
export const DEFAULT_GEMINI_MODEL: string
export function isKnownGeminiModel(model: string): boolean
export function getThinkingLevelsForModel(model: string): string[]
export function getDefaultThinkingLevelForModel(model: string): string
export function normalizeThinkingLevel(model: string, thinkingLevel?: string | null): string
export function usesThinkingLevel(model: string): boolean
