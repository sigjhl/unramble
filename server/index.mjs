import { createServer } from 'http'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { createChatSession } from './llm.mjs'
import {
  DEFAULT_GEMINI_MODEL as CATALOG_DEFAULT_GEMINI_MODEL,
  isKnownGeminiModel,
  normalizeThinkingLevel,
  usesThinkingLevel
} from '../src/geminiModels.mjs'
import {
  applyMdtToolCalls,
  buildMdtSnapshot,
  buildMdtSystemPrompt,
  buildMdtTools,
  normalizeMdtBoard
} from './canvasEngine.mjs'
import { attachLiveTranscribeWs } from './liveTranscribe.mjs'
import { getPatientDemographics, listEhrPatients, queryFhir } from './ehr/fhirClient.mjs'
import { runClinicalAdvisor } from './advisor.mjs'

const PORT = Number(process.env.BACKEND_PORT || process.env.PORT || 8789)
const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || CATALOG_DEFAULT_GEMINI_MODEL
const BODY_LIMIT_BYTES = 32 * 1024 * 1024

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')
// Vite builds into the repo-level rsna-app/ folder with base '/rsna-app/'
// (see vite.config.web.mts), the same output Cloudflare Pages serves.
const DIST_DIR = path.resolve(ROOT_DIR, '..', '..', 'rsna-app')
const DIST_BASE = '/rsna-app'

const STATIC_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2'
}

function setCors(req, res) {
  const origin = req.headers.origin
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Credentials', 'true')
  }
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', chunk => {
      size += chunk.length
      if (size > BODY_LIMIT_BYTES) {
        reject(new Error('Request body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        reject(new Error('Invalid JSON body'))
      }
    })
    req.on('error', reject)
  })
}

async function handleCanvasUpdate(req, res) {
  try {
    const body = await readJsonBody(req)
    const prevCanvas = normalizeMdtBoard(body?.canvas)
    const audioBase64 = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : ''
    const mimeType = typeof body?.mimeType === 'string' && body.mimeType.trim() ? body.mimeType.trim() : 'audio/webm'
    const textInput = typeof body?.textInput === 'string' ? body.textInput.trim() : ''

    if (!audioBase64 && !textInput) {
      sendJson(res, 400, { error: 'Provide audioBase64 or textInput.' })
      return
    }

    const requestedModel = typeof body?.model === 'string' && body.model.trim() ? body.model.trim() : DEFAULT_GEMINI_MODEL
    if (requestedModel !== DEFAULT_GEMINI_MODEL && !isKnownGeminiModel(requestedModel)) {
      sendJson(res, 400, { error: `Unsupported model "${requestedModel.slice(0, 80)}".` })
      return
    }
    const thinkingLevel = normalizeThinkingLevel(requestedModel, body?.thinkingLevel)
    const thinkingConfig = usesThinkingLevel(requestedModel) ? { thinkingLevel } : undefined

    const chat = createChatSession({
      role: 'transcribe',
      geminiModel: requestedModel,
      systemInstruction: buildMdtSystemPrompt(prevCanvas.presetId),
      thinkingConfig,
      tools: buildMdtTools(prevCanvas.presetId)
    })

    const advisorContext = Array.isArray(body?.advisorContext)
      ? body.advisorContext
          .filter(m => m && typeof m.text === 'string' && m.text.trim())
          .slice(-6)
      : []

    const advisorBlock =
      advisorContext.length > 0
        ? [
            '',
            'Visible Clinical Advisor panel (currently open on screen — read this if the attending refers to it):',
            ...advisorContext.map(m => {
              const label = m.role === 'user' ? 'Attending' : m.role === 'clarification' ? 'Clarification' : 'Advisor'
              const pinNote = m.pinText ? `\n  [Suggested Pin: ${m.pinText}]` : ''
              return `- ${label}: ${m.text}${pinNote}`
            })
          ]
        : []

    const parts = [
      {
        text: [
          'Current MDT Whiteboard JSON:',
          '```json',
          buildMdtSnapshot(prevCanvas),
          '```',
          ...advisorBlock,
          '',
          'Apply surgical updates for the latest radiologist input below.'
        ].join('\n')
      }
    ]

    if (textInput) {
      parts.push({ text: `Radiologist input:\n${textInput}` })
    }
    if (audioBase64) {
      const cleanBase64 = audioBase64.replace(/^data:[^,]+,/, '').replace(/\s/g, '')
      parts.push({
        inlineData: {
          mimeType,
          data: cleanBase64
        }
      })
    }

    const t0 = performance.now()
    let response = await chat.sendMessage(parts)
    let calls = Array.isArray(response?.functionCalls) ? response.functionCalls : []

    const onDemandCalls = calls.filter(c => c?.name === 'listSlides' || c?.name === 'queryFhir')
    if (onDemandCalls.length > 0) {
      const toolResponses = onDemandCalls.map(c => {
        if (c.name === 'listSlides') {
          const deckSummary = Array.isArray(body?.deckSummary) ? body.deckSummary : []
          return {
            functionResponse: {
              name: 'listSlides',
              id: c.id || 'listSlides',
              response: { slides: deckSummary }
            }
          }
        }
        const a = c.args && typeof c.args === 'object' ? c.args : {}
        const fhirResult = queryFhir({
          patientId: a.patientId || prevCanvas.patientId || '',
          presetId: prevCanvas.presetId || '',
          resourceType: a.resourceType || 'all',
          query: a.query || '',
          dateFilter: a.dateFilter || ''
        })
        console.log(`[fhir] query=${JSON.stringify(a)} -> pid=${fhirResult.patientId || 'none'} obs=${fhirResult.observations?.length ?? 0}`)
        return {
          functionResponse: {
            name: 'queryFhir',
            id: c.id || 'queryFhir',
            response: fhirResult
          }
        }
      })
      const followUp = await chat.sendMessage(toolResponses)
      const followCalls = Array.isArray(followUp?.functionCalls) ? followUp.functionCalls : []
      calls = [...calls.filter(c => c?.name !== 'listSlides' && c?.name !== 'queryFhir'), ...followCalls]
      response = followUp
    }

    const elapsedMs = Math.round(performance.now() - t0)
    const applied = applyMdtToolCalls(prevCanvas, calls)
    if (applied.canvas.patientId) {
      const demo = getPatientDemographics(applied.canvas.patientId)
      if (demo?.demo) {
        applied.canvas.patientDemographics = demo.demo
      }
    }
    const summary = (response?.text || '').trim().slice(0, 120) || (calls.length ? 'Updated' : 'No change')

    console.log(
      `[canvas] model=${chat.model} thinking=${thinkingLevel} ms=${elapsedMs} preset=${applied.canvas.presetId ?? 'none'} incomplete=${Boolean(applied.incomplete)} calls=${JSON.stringify(
        calls.map(c => ({ name: c?.name, args: c?.args }))
      )}`
    )

    sendJson(res, 200, {
      canvas: applied.canvas,
      changedIds: applied.changedIds,
      incomplete: Boolean(applied.incomplete),
      heldTranscript: applied.heldTranscript || '',
      nextCase: Boolean(applied.nextCase),
      navigate: applied.navigate || null,
      showOverview: Boolean(applied.showOverview),
      advisorQuery: applied.advisorQuery || '',
      toolCalls: calls,
      summary,
      model: chat.model,
      elapsedMs
    })
  } catch (err) {
    console.error('Canvas update error:', err)
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Failed to update whiteboard.' })
  }
}

function serveStatic(res, pathname) {
  if (!fs.existsSync(DIST_DIR)) {
    res.statusCode = 404
    res.end('Not found. Build the frontend first (npm run build).')
    return
  }

  let rel
  try {
    rel = decodeURIComponent(pathname)
  } catch {
    res.statusCode = 400
    res.end('Bad request')
    return
  }
  if (rel === DIST_BASE || rel.startsWith(DIST_BASE + '/')) rel = rel.slice(DIST_BASE.length)
  if (rel === '/' || rel === '') rel = '/index.html'

  let filePath = path.normalize(path.join(DIST_DIR, rel))
  if (filePath !== DIST_DIR && !filePath.startsWith(DIST_DIR + path.sep)) {
    res.statusCode = 403
    res.end('Forbidden')
    return
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    filePath = path.join(DIST_DIR, 'index.html')
    if (!fs.existsSync(filePath)) {
      res.statusCode = 404
      res.end('Not found')
      return
    }
  }

  const ext = path.extname(filePath).toLowerCase()
  res.statusCode = 200
  res.setHeader('Content-Type', STATIC_TYPES[ext] || 'application/octet-stream')
  res.setHeader(
    'Cache-Control',
    filePath.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache'
  )
  fs.createReadStream(filePath).pipe(res)
}

const server = createServer(async (req, res) => {
  setCors(req, res)
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  const url = new URL(req.url || '/', `http://${req.headers.host}`)
  const pathname = url.pathname

  if (req.method === 'POST' && pathname === '/api/canvas/update') {
    await handleCanvasUpdate(req, res)
  } else if (req.method === 'POST' && pathname === '/api/advisor') {
    try {
      const body = await readJsonBody(req)
      const question = typeof body?.question === 'string' ? body.question.trim() : ''
      if (!question) {
        sendJson(res, 400, { error: 'Provide a question.' })
      } else {
        const result = await runClinicalAdvisor({
          question,
          canvas: normalizeMdtBoard(body?.canvas),
          history: Array.isArray(body?.history) ? body.history : []
        })
        sendJson(res, 200, result)
      }
    } catch (err) {
      console.error('Advisor error:', err)
      sendJson(res, 500, { error: err instanceof Error ? err.message : 'Advisor failed.' })
    }
  } else if (req.method === 'GET' && pathname === '/api/ehr/patients') {
    sendJson(res, 200, { patients: listEhrPatients() })
  } else if (req.method === 'GET' || req.method === 'HEAD') {
    serveStatic(res, pathname)
  } else {
    res.statusCode = 404
    res.end('Not found')
  }
})

attachLiveTranscribeWs(server)

server.listen(PORT, () => {
  console.log(`Live Canvas running on http://localhost:${PORT}`)
})
