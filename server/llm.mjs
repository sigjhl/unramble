import { GoogleGenAI, FunctionCallingConfigMode } from '@google/genai'

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || ''

// Per-role LLM configuration. Each role resolves its provider and (for the
// openai provider) endpoint/model independently so that, e.g., the transcriber
// can point at a local vLLM/llama.cpp serving an audio-capable model while the
// regex/form chats use a text-only endpoint or stay on Gemini.
//
// Env resolution, per role prefix (TRANSCRIBE_, REGEX_CHAT_, FORM_CHAT_, FORM_PICKER_):
//   <PREFIX>LLM_PROVIDER   > LLM_PROVIDER   > 'gemini'
//   <PREFIX>OPENAI_BASE_URL > OPENAI_BASE_URL      (required for openai)
//   <PREFIX>OPENAI_API_KEY  > OPENAI_API_KEY       (optional; local servers often need none)
//   <PREFIX>OPENAI_MODEL    > OPENAI_MODEL         (required for openai)
const ROLE_PREFIXES = {
  transcribe: 'TRANSCRIBE_',
  regexChat: 'REGEX_CHAT_',
  formChat: 'FORM_CHAT_',
  formPicker: 'FORM_PICKER_'
}

function env(name) {
  const value = process.env[name]
  return typeof value === 'string' ? value.trim() : ''
}

export function resolveLlmConfig(role) {
  const prefix = ROLE_PREFIXES[role]
  if (!prefix) throw new Error(`Unknown LLM role: ${role}`)
  const provider = (env(`${prefix}LLM_PROVIDER`) || env('LLM_PROVIDER') || 'gemini').toLowerCase()
  if (provider !== 'gemini' && provider !== 'openai') {
    throw new Error(`Unsupported LLM provider "${provider}" for role ${role}. Use "gemini" or "openai".`)
  }
  return {
    role,
    provider,
    baseUrl: (env(`${prefix}OPENAI_BASE_URL`) || env('OPENAI_BASE_URL')).replace(/\/+$/, ''),
    apiKey: env(`${prefix}OPENAI_API_KEY`) || env('OPENAI_API_KEY'),
    model: env(`${prefix}OPENAI_MODEL`) || env('OPENAI_MODEL')
  }
}

function assertConfigUsable(cfg) {
  if (cfg.provider === 'gemini') {
    if (!GEMINI_API_KEY) throw new Error('Server Gemini API key is not configured.')
    return
  }
  if (!cfg.baseUrl) throw new Error(`OPENAI_BASE_URL is not configured for role ${cfg.role}.`)
  if (!cfg.model) throw new Error(`OPENAI_MODEL is not configured for role ${cfg.role}.`)
}

function toJsonSafe(value) {
  try {
    return JSON.parse(JSON.stringify(value ?? null))
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Normalized response shape (returned by every sendMessage / generateStructured):
//   { provider, text, functionCalls: [{ id, name, args }], raw }
// Message parts passed to sendMessage use the Gemini part vocabulary, which
// stays the app-internal lingua franca:
//   { text }                                        plain text
//   { inlineData: { mimeType, data } }              base64 audio
//   { functionResponse: { name, id, response } }    tool result
// ---------------------------------------------------------------------------

async function extractGeminiText(response) {
  if (!response) return ''
  try {
    const candidates = (response?.candidates ?? response?.response?.candidates)
    if (Array.isArray(candidates) && candidates.length > 0) {
      const stitched = candidates
        .map(c =>
          (c.content?.parts ?? [])
            .filter(p => typeof p.text === 'string')
            .map(p => p.text)
            .join('')
        )
        .join('\n')
      // Return the stitched text even when empty (pure function-call turn);
      // falling through to the SDK's `.text` getter logs a spurious
      // "there are non-text parts functionCall in the response" warning.
      return stitched
    }
    if (typeof response.outputText === 'string') return response.outputText
    if (typeof response.text === 'string') return response.text
    return ''
  } catch (err) {
    console.warn('Failed to extract text from Gemini response', err)
    return ''
  }
}

// Pull functionCall parts straight from candidates; the SDK's `.functionCalls`
// getter logs a warning whenever the response also contains text parts.
function extractGeminiFunctionCalls(response) {
  const candidates = response?.candidates ?? response?.response?.candidates
  if (Array.isArray(candidates)) {
    return candidates
      .flatMap(c => c.content?.parts ?? [])
      .filter(p => p.functionCall != null)
      .map(p => p.functionCall)
  }
  return Array.isArray(response?.functionCalls) ? response.functionCalls : []
}

async function normalizeGeminiResponse(response) {
  return {
    provider: 'gemini',
    text: await extractGeminiText(response),
    functionCalls: extractGeminiFunctionCalls(response),
    raw: response
  }
}

export async function serializeLlmResponseForLog(normalized) {
  if (!normalized) return null
  if (normalized.provider === 'gemini') {
    const response = normalized.raw
    return {
      text: normalized.text,
      functionCalls: toJsonSafe(extractGeminiFunctionCalls(response) ?? null),
      candidates: toJsonSafe(response?.candidates ?? response?.response?.candidates ?? null),
      usageMetadata: toJsonSafe(response?.usageMetadata ?? response?.response?.usageMetadata ?? null),
      raw: toJsonSafe(response)
    }
  }
  return {
    text: normalized.text,
    functionCalls: toJsonSafe(normalized.functionCalls),
    usageMetadata: toJsonSafe(normalized.raw?.usage ?? null),
    raw: toJsonSafe(normalized.raw)
  }
}

// --------------------------- OpenAI translation ----------------------------

function audioFormatForMime(mimeType) {
  const subtype = String(mimeType || '').toLowerCase().split(';')[0].split('/')[1] || ''
  if (['wav', 'x-wav', 'wave'].includes(subtype)) return 'wav'
  if (['mp3', 'mpeg'].includes(subtype)) return 'mp3'
  return subtype || 'wav'
}

function toOpenAiTools(functionDeclarations) {
  return functionDeclarations.map(fn => ({
    type: 'function',
    function: {
      name: fn.name,
      description: fn.description,
      parameters: fn.parameters
    }
  }))
}

function geminiHistoryToOpenAiMessages(history) {
  const messages = []
  for (const turn of history || []) {
    const text = (turn?.parts ?? [])
      .filter(p => typeof p?.text === 'string')
      .map(p => p.text)
      .join('')
    if (!text) continue
    messages.push({ role: turn.role === 'model' ? 'assistant' : 'user', content: text })
  }
  return messages
}

function partsToOpenAiMessages(parts, pendingToolCallIds) {
  const list = Array.isArray(parts) ? parts : [parts]
  const toolMessages = []
  const userContent = []
  for (const part of list) {
    if (!part || typeof part !== 'object') continue
    if (part.functionResponse) {
      const fr = part.functionResponse
      const payload = fr.response?.output ?? fr.response ?? {}
      toolMessages.push({
        role: 'tool',
        tool_call_id: fr.id || fr.name || 'unknown',
        content: JSON.stringify(payload)
      })
    } else if (part.inlineData) {
      userContent.push({
        type: 'input_audio',
        input_audio: {
          data: part.inlineData.data,
          format: audioFormatForMime(part.inlineData.mimeType)
        }
      })
    } else if (typeof part.text === 'string') {
      userContent.push({ type: 'text', text: part.text })
    }
  }

  // The chat/completions contract requires one tool message per outstanding
  // tool_call id; stub out any the call sites skipped (e.g. malformed args).
  const answered = new Set(toolMessages.map(m => m.tool_call_id))
  for (const id of pendingToolCallIds) {
    if (answered.has(id)) continue
    toolMessages.push({
      role: 'tool',
      tool_call_id: id,
      content: JSON.stringify({ status: 'error', error: 'No response generated for this tool call.' })
    })
  }

  const messages = [...toolMessages]
  if (userContent.length > 0) {
    messages.push({ role: 'user', content: userContent })
  }
  return messages
}

function normalizeOpenAiMessage(message) {
  let text = ''
  if (typeof message?.content === 'string') {
    text = message.content
  } else if (Array.isArray(message?.content)) {
    text = message.content
      .filter(p => p?.type === 'text' && typeof p.text === 'string')
      .map(p => p.text)
      .join('')
  }
  const functionCalls = (message?.tool_calls ?? [])
    .filter(tc => tc?.type === 'function' && tc.function?.name)
    .map(tc => {
      let args = {}
      try {
        const parsed = JSON.parse(tc.function.arguments || '{}')
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) args = parsed
      } catch {
        // leave args as {} — the call sites reject invalid arguments per-tool
      }
      return { id: tc.id, name: tc.function.name, args }
    })
  return { text, functionCalls }
}

async function openAiChatCompletion(cfg, body) {
  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {})
    },
    body: JSON.stringify(body)
  })
  const rawText = await res.text()
  let json = null
  try {
    json = JSON.parse(rawText)
  } catch {
    // handled below
  }
  if (!res.ok || !json) {
    const detail = json?.error?.message || rawText.slice(0, 500) || res.statusText
    throw new Error(`OpenAI-compatible endpoint error (${res.status}): ${detail}`)
  }
  return json
}

// ------------------------------ Chat sessions ------------------------------

export function createChatSession({ role, geminiModel, systemInstruction, thinkingConfig, tools, toolChoice, history }) {
  const cfg = resolveLlmConfig(role)
  assertConfigUsable(cfg)

  if (cfg.provider === 'gemini') {
    const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY })
    const config = {
      ...(systemInstruction ? { systemInstruction } : {}),
      ...(thinkingConfig ? { thinkingConfig } : {}),
      ...(tools
        ? {
            tools: [{ functionDeclarations: tools }],
            toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.AUTO } }
          }
        : {})
    }
    const chat = ai.chats.create({
      model: geminiModel,
      config,
      ...(history ? { history } : {})
    })
    return {
      provider: 'gemini',
      model: geminiModel,
      config,
      async sendMessage(parts) {
        const response = await chat.sendMessage({ message: parts })
        return normalizeGeminiResponse(response)
      }
    }
  }

  const messages = [
    ...(systemInstruction ? [{ role: 'system', content: systemInstruction }] : []),
    ...geminiHistoryToOpenAiMessages(history)
  ]
  const openAiTools = tools ? toOpenAiTools(tools) : null
  let pendingToolCallIds = []
  const config = {
    baseUrl: cfg.baseUrl,
    ...(systemInstruction ? { systemInstruction } : {}),
    ...(openAiTools ? { tools: openAiTools, tool_choice: toolChoice || 'auto' } : {})
  }
  return {
    provider: 'openai',
    model: cfg.model,
    config,
    async sendMessage(parts) {
      messages.push(...partsToOpenAiMessages(parts, pendingToolCallIds))
      const json = await openAiChatCompletion(cfg, {
        model: cfg.model,
        messages,
        ...(openAiTools ? { tools: openAiTools, tool_choice: toolChoice || 'auto' } : {})
      })
      const message = json.choices?.[0]?.message
      if (!message) {
        throw new Error('OpenAI-compatible endpoint returned no message.')
      }
      messages.push(message)
      const { text, functionCalls } = normalizeOpenAiMessage(message)
      pendingToolCallIds = functionCalls.map(fc => fc.id).filter(Boolean)
      return { provider: 'openai', text, functionCalls, raw: json }
    }
  }
}

// One-shot structured-output call (used by the form picker).
export async function generateStructured({ role, geminiModel, prompt, schema, schemaName }) {
  const cfg = resolveLlmConfig(role)
  assertConfigUsable(cfg)

  if (cfg.provider === 'gemini') {
    const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY })
    const config = {
      responseMimeType: 'application/json',
      responseJsonSchema: schema
    }
    const response = await ai.models.generateContent({
      model: geminiModel,
      contents: prompt,
      config
    })
    return {
      provider: 'gemini',
      model: geminiModel,
      config,
      response: await normalizeGeminiResponse(response)
    }
  }

  const responseFormat = {
    type: 'json_schema',
    json_schema: {
      name: schemaName || 'structured_output',
      schema,
      strict: true
    }
  }
  const json = await openAiChatCompletion(cfg, {
    model: cfg.model,
    messages: [{ role: 'user', content: prompt }],
    response_format: responseFormat
  })
  const message = json.choices?.[0]?.message
  const { text } = normalizeOpenAiMessage(message || {})
  return {
    provider: 'openai',
    model: cfg.model,
    config: { baseUrl: cfg.baseUrl, response_format: responseFormat },
    response: { provider: 'openai', text, functionCalls: [], raw: json }
  }
}
