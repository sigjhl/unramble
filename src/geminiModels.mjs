// Gemini models offered in the RSNA Live Canvas worktree.
export const GEMINI_MODELS = [
  { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash', thinkingLevels: ['minimal', 'low', 'medium', 'high'], defaultThinkingLevel: 'minimal' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', thinkingLevels: ['low', 'medium', 'high', 'xhigh'], defaultThinkingLevel: 'low' }
]

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash'

const FALLBACK_THINKING_LEVELS = ['low', 'high']

function findModel(model) {
  const id = String(model || '').trim()
  return GEMINI_MODELS.find(m => m.id === id)
}

// Server routes only run models from this catalog, so a caller cannot point the
// server's API key at an arbitrary (and possibly far more expensive) model.
export function isKnownGeminiModel(model) {
  return Boolean(findModel(model))
}

export function getThinkingLevelsForModel(model) {
  return findModel(model)?.thinkingLevels ?? FALLBACK_THINKING_LEVELS
}

export function getDefaultThinkingLevelForModel(model) {
  return findModel(model)?.defaultThinkingLevel ?? FALLBACK_THINKING_LEVELS[0]
}

export function normalizeThinkingLevel(model, thinkingLevel) {
  const normalized = typeof thinkingLevel === 'string' ? thinkingLevel.trim().toLowerCase() : ''
  if (normalized && getThinkingLevelsForModel(model).includes(normalized)) return normalized
  return getDefaultThinkingLevelForModel(model)
}

export function usesThinkingLevel(model) {
  const match = /^gemini-(\d+)/.exec(String(model || '').trim())
  return Boolean(match && Number(match[1]) >= 3)
}
