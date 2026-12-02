import { GoogleGenAI } from '@google/genai'
import { buildMdtSnapshot } from './canvasEngine.mjs'

const ADVISOR_MODEL = process.env.GEMINI_ADVISOR_MODEL || 'gemini-3.5-flash'

export async function runClinicalAdvisor({ question, canvas, history = [] }) {
  const apiKey =
    process.env.GEMINI_API_KEY ||
    process.env.VITE_GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ''
  if (!apiKey) {
    throw new Error('Server Gemini API key is not configured.')
  }

  const ai = new GoogleGenAI({ apiKey })
  const snapshot = buildMdtSnapshot(canvas)

  const systemInstruction = [
    'You are a concise, evidence-based radiology MDT consultant. Always respond in crisp English (even if the question includes Korean).',
    'Use Google Search grounding to verify differential diagnoses, staging/resectability criteria (NCCN, KSAR, AJCC, Pituitary Society, LI-RADS), and management guidelines.',
    'Format EVERY response into two ultra-compact blocks separated by a blank line (no headings, no intro filler, no disclaimers):',
    '1) UPPER BLOCK — Scannable list (3–4 lines max):',
    '   - For differentials: numbered list of 3–4 items, each ONLY `1. **Diagnosis**` (optional 2–4 word parenthetical tag, NO full sentences).',
    '   - For guidelines/management: 3–4 short bullets, each `• **Key point** — <=7 words`.',
    '2) LOWER BLOCK — Narrative rationale:',
    '   - One compact paragraph (2–3 sentences, <=55 words total) explaining the key imaging/lab discriminators and recommended next step.',
    'End with a final line starting with `PIN:` giving a <=12-word takeaway suitable for pinning onto the MDT Impression box.'
  ].join('\n')

  const priorBlock =
    Array.isArray(history) && history.length > 0
      ? [
          'Prior Advisor conversation:',
          ...history.slice(-6).map(m => `${m.role === 'user' ? 'Attending' : 'Advisor'}: ${m.text}`),
          ''
        ].join('\n')
      : ''

  const prompt = [
    'Current MDT Whiteboard state:',
    '```json',
    snapshot,
    '```',
    '',
    priorBlock,
    `Attending question: ${question}`
  ].join('\n')

  const t0 = performance.now()
  const response = await ai.models.generateContent({
    model: ADVISOR_MODEL,
    contents: prompt,
    config: {
      systemInstruction,
      tools: [{ googleSearch: {} }]
    }
  })
  const elapsedMs = Math.round(performance.now() - t0)

  const candidates = response?.candidates || []
  const rawText = candidates
    .flatMap(c => c.content?.parts || [])
    .filter(p => typeof p.text === 'string')
    .map(p => p.text)
    .join('')
    .trim()

  // Extract optional PIN: line
  let text = rawText
  let pinText = ''
  const pinMatch = rawText.match(/\n?PIN:\s*(.+)$/i)
  if (pinMatch) {
    pinText = pinMatch[1].trim()
    text = rawText.slice(0, pinMatch.index).trim()
  }

  // Extract unique Google Search grounding citations
  const seenUrls = new Set()
  const sources = []
  const chunks = candidates[0]?.groundingMetadata?.groundingChunks || []
  for (const ch of chunks) {
    const uri = ch?.web?.uri
    const title = ch?.web?.title
    if (uri && !seenUrls.has(uri)) {
      seenUrls.add(uri)
      sources.push({ title: title || uri, uri })
      if (sources.length >= 5) break
    }
  }

  console.log(`[advisor] model=${ADVISOR_MODEL} ms=${elapsedMs} sources=${sources.length} q="${question.slice(0, 60)}"`)

  return {
    text: text || 'No grounded response returned.',
    pinText,
    sources,
    model: ADVISOR_MODEL,
    elapsedMs
  }
}
