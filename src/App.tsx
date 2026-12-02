import { useCallback, useEffect, useRef, useState } from 'react'
import { DEFAULT_GEMINI_MODEL, GEMINI_MODELS, getDefaultThinkingLevelForModel } from './geminiModels.mjs'
import { GearIcon, LoaderIcon, MicIcon, MoonIcon, PauseIcon, SparklesIcon, SunIcon, TrashIcon, UndoIcon } from './components/icons'
import { blobToBase64, consultAdvisorApi, updateCanvas } from './canvas/api'
import AdvisorPane from './canvas/AdvisorPane'
import BenchmarkView, { BENCH_TARGETS, type BenchModelRun } from './canvas/BenchmarkView'
import { applyMdtToolCalls } from './canvas/boardReducer.mjs'
import EhdBoard from './canvas/EhdBoard'
import JudgeWelcome, { type GuidedDemoCase, type GuidedDemoClause, type GuidedDemoTurn } from './canvas/JudgeWelcome'
import KneeBoard from './canvas/KneeBoard'
import { MOCK_CASES } from './canvas/mockCases'
import PdacBoard from './canvas/PdacBoard'
import PituitaryBoard from './canvas/PituitaryBoard'
import ShoulderBoard from './canvas/ShoulderBoard'
import { PRESET_LIST, getPreset } from './canvas/presets.mjs'
import TypewriterText from './canvas/TypewriterText'
import {
  createEmptyBoard,
  type AdvisorMessage,
  type ItemTrend,
  type MdtBoardState,
  type NavigateAction,
  type PresetId,
  type SlideSummary
} from './canvas/types'
import { useMedAsrStream } from './canvas/useMedAsrStream'
import { encodeAudioBuffers } from './canvas/useVadRecorder'

const DECK_STORAGE_KEY = 'agentype-mdt-deck-v1'
const THEME_KEY = 'agentype-rsna-theme'
const DEFAULT_BENCH_KEYS = ['gemini-3.5-flash@minimal', 'gemini-3.5-flash@low']

interface QueuedTurn {
  audioBase64?: string
  mimeType?: string
  audioBuffers?: AudioBuffer[]
  textInput?: string
}

interface DeckStore {
  cases: MdtBoardState[]
  activeIdx: number
}

const TREND_SYMBOL: Record<ItemTrend, string> = {
  up: '↑',
  down: '↓',
  new: '+',
  stable: '=',
  clear: '✓',
  question: '?',
  neutral: '·'
}

function getMockPresetFromUrl(): PresetId | null {
  try {
    const p = new URLSearchParams(window.location.search).get('mock') as PresetId | null
    return p && p in MOCK_CASES ? p : null
  } catch {
    return null
  }
}

function loadDeck(): DeckStore {
  const mockPreset = getMockPresetFromUrl()
  if (mockPreset) {
    return { cases: [MOCK_CASES[mockPreset]], activeIdx: 0 }
  }
  try {
    const raw = localStorage.getItem(DECK_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && Array.isArray(parsed.cases) && parsed.cases.length > 0) {
        const idx = Math.max(0, Math.min(parsed.cases.length - 1, Number(parsed.activeIdx) || 0))
        return { cases: parsed.cases as MdtBoardState[], activeIdx: idx }
      }
    }
  } catch {
    // ignore
  }
  return { cases: [createEmptyBoard(null, 'Case 1')], activeIdx: 0 }
}

function makeInitialBenchRuns(): Record<string, BenchModelRun> {
  const out: Record<string, BenchModelRun> = {}
  for (const t of BENCH_TARGETS) {
    out[t.key] = {
      key: t.key,
      board: createEmptyBoard(null, 'Bench'),
      inFlight: false,
      startedAt: null,
      lastMs: null,
      serverMs: null,
      latencies: [],
      incomplete: false,
      error: null
    }
  }
  return out
}

export default function App() {
  const [deck, setDeck] = useState<DeckStore>(loadDeck)
  const [changedIds, setChangedIds] = useState<Set<string>>(new Set())
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const urlTheme = new URLSearchParams(window.location.search).get('theme')
      if (urlTheme === 'light' || urlTheme === 'dark') return urlTheme
      return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark'
    } catch {
      return 'dark'
    }
  })
  const [model, setModel] = useState<string>(DEFAULT_GEMINI_MODEL)
  const [autoPushMs, setAutoPushMs] = useState<number>(350)
  const [inFlightCount, setInFlightCount] = useState(0)
  const [liveTrace, setLiveTrace] = useState<{
    phase: 'running' | 'done'
    startedAt: number
    model: string
    elapsedMs?: number
    preview?: string
  } | null>(null)
  const [traceTick, setTraceTick] = useState(0)
  const [holdingPartial, setHoldingPartial] = useState(false)
  const [pendingPush, setPendingPush] = useState(false)
  const [status, setStatus] = useState('')
  const [draft, setDraft] = useState('')
  const [undoStack, setUndoStack] = useState<MdtBoardState[]>([])

  // Temporary Benchmark Mode + Slide Overview + Dock Settings Popover state
  const [benchMode, setBenchMode] = useState(false)
  const [showOverview, setShowOverview] = useState(false)
  const [showDemos, setShowDemos] = useState(false)
  const [liveSlate, setLiveSlate] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showTranscript, setShowTranscript] = useState(false)
  const [copiedTranscript, setCopiedTranscript] = useState(false)
  const [ehrPatients, setEhrPatients] = useState<{ patientId: string; demo?: string; label: string; template: string }[]>([])
  const [advisorOpen, setAdvisorOpen] = useState(false)
  const [advisorUnread, setAdvisorUnread] = useState(false)
  const [advisorBusy, setAdvisorBusy] = useState(false)
  const [advisorThreads, setAdvisorThreads] = useState<Record<number, AdvisorMessage[]>>({})
  const [replayInfo, setReplayInfo] = useState<{ title: string; step: number; total: number } | null>(null)
  const [replayLevel, setReplayLevel] = useState(0)
  const replayAbortRef = useRef(false)
  const replayAudioRef = useRef<HTMLAudioElement | null>(null)
  const replayBlobUrlRef = useRef<string | null>(null)
  const replayRafRef = useRef<number | null>(null)
  const replayAudioCtxRef = useRef<AudioContext | null>(null)
  const advisorOpenRef = useRef(advisorOpen)
  advisorOpenRef.current = advisorOpen
  const advisorBusyRef = useRef(advisorBusy)
  advisorBusyRef.current = advisorBusy
  const inFlightRef = useRef(inFlightCount)
  inFlightRef.current = inFlightCount
  const advisorThreadsRef = useRef(advisorThreads)
  advisorThreadsRef.current = advisorThreads
  const lastClarifyRef = useRef('')
  const settingsWrapRef = useRef<HTMLDivElement | null>(null)
  const [benchModels, setBenchModels] = useState<string[]>(DEFAULT_BENCH_KEYS)
  const [benchRuns, setBenchRuns] = useState<Record<string, BenchModelRun>>(makeInitialBenchRuns)
  const [nowMs, setNowMs] = useState(() => performance.now())

  const [demoBoard, setDemoBoard] = useState<MdtBoardState | null>(null)
  const demoBoardRef = useRef<MdtBoardState | null>(null)

  const board = demoBoard ?? deck.cases[deck.activeIdx] ?? createEmptyBoard(null, `Case ${deck.activeIdx + 1}`)
  const deckRef = useRef(deck)
  deckRef.current = deck
  const modelRef = useRef(model)
  modelRef.current = model
  const benchModeRef = useRef(benchMode)
  benchModeRef.current = benchMode
  const benchModelsRef = useRef(benchModels)
  benchModelsRef.current = benchModels
  const benchRunsRef = useRef(benchRuns)
  benchRunsRef.current = benchRuns
  const generationRef = useRef(0)

  const heldBuffersRef = useRef<AudioBuffer[]>([])
  const heldTextRef = useRef<string[]>([])
  const benchHeldBuffersRef = useRef<Record<string, AudioBuffer[]>>({})
  const benchHeldTextRef = useRef<Record<string, string[]>>({})
  // Per-model promise chain so each model sees its own latest board + held audio,
  // while different benchmark models still execute 100% in parallel.
  const singleChainRef = useRef<Promise<void>>(Promise.resolve())
  const benchChainsRef = useRef<Record<string, Promise<void>>>({})
  const inputRef = useRef<HTMLInputElement | null>(null)
  const lastSentDraftRef = useRef('')
  const debounceTimerRef = useRef<number | null>(null)
  const isComposingRef = useRef(false)
  const pendingTextRef = useRef<string[]>([])
  const textDrainingRef = useRef(false)
  const asrBaseDraftRef = useRef('')
  const asrSentPartialRef = useRef('')

  const anyBenchInFlight = Object.values(benchRuns).some(r => r.inFlight)
  useEffect(() => {
    if (!benchMode || !anyBenchInFlight) return
    const id = window.setInterval(() => setNowMs(performance.now()), 50)
    return () => window.clearInterval(id)
  }, [benchMode, anyBenchInFlight])

  useEffect(() => {
    if (liveTrace?.phase !== 'running') return
    const id = window.setInterval(() => setTraceTick(t => t + 1), 100)
    return () => window.clearInterval(id)
  }, [liveTrace?.phase])

  const setActiveBoard = useCallback((nextBoard: MdtBoardState) => {
    if (demoBoardRef.current !== null) {
      demoBoardRef.current = nextBoard
      setDemoBoard(nextBoard)
      return
    }
    const nextCasesSync = [...deckRef.current.cases]
    nextCasesSync[deckRef.current.activeIdx] = nextBoard
    deckRef.current = { ...deckRef.current, cases: nextCasesSync }
    setDeck(prev => {
      const nextCases = [...prev.cases]
      nextCases[prev.activeIdx] = nextBoard
      return { ...prev, cases: nextCases }
    })
  }, [])

  const launchAdvisor = useCallback(async (question: string) => {
    const clean = question.trim()
    if (!clean) return
    const slideIdx = demoBoardRef.current !== null ? -1 : deckRef.current.activeIdx
    const snapshot = demoBoardRef.current ?? deckRef.current.cases[deckRef.current.activeIdx]
    const userMsgId = `u-${Date.now()}`
    const pendingId = `a-${Date.now() + 1}`

    setAdvisorOpen(true)
    setAdvisorUnread(false)
    setAdvisorBusy(true)

    let priorHistory: { role: string; text: string }[] = []
    setAdvisorThreads(prev => {
      const list = prev[slideIdx] || []
      priorHistory = list.filter(m => !m.loading).map(m => ({ role: m.role, text: m.text }))
      return {
        ...prev,
        [slideIdx]: [
          ...list,
          { id: userMsgId, role: 'user', text: clean },
          { id: pendingId, role: 'advisor', text: '', loading: true }
        ]
      }
    })

    try {
      const res = await consultAdvisorApi({
        question: clean,
        canvas: snapshot,
        history: priorHistory
      })
      setAdvisorThreads(prev => ({
        ...prev,
        [slideIdx]: (prev[slideIdx] || []).map(m =>
          m.id === pendingId
            ? {
                ...m,
                loading: false,
                text: res.text,
                pinText: res.pinText,
                sources: res.sources,
                elapsedMs: res.elapsedMs
              }
            : m
        )
      }))
      setAdvisorUnread(true)
    } catch (err) {
      setAdvisorThreads(prev => ({
        ...prev,
        [slideIdx]: (prev[slideIdx] || []).map(m =>
          m.id === pendingId
            ? {
                ...m,
                loading: false,
                text: `Advisor error: ${err instanceof Error ? err.message : 'failed'}`
              }
            : m
        )
      }))
    } finally {
      setAdvisorBusy(false)
    }
  }, [])

  const handlePinAdvisorText = useCallback(
    (text: string) => {
      const clean = text.trim()
      if (!clean) return
      const cur = demoBoardRef.current ?? deckRef.current.cases[deckRef.current.activeIdx]
      if (!cur) return
      setUndoStack(s => [...s.slice(-14), cur])
      if (cur.presetId === 'pdac' && cur.pdac) {
        setActiveBoard({ ...cur, pdac: { ...cur.pdac, plan: cur.pdac.plan ? `${cur.pdac.plan} · ${clean}` : clean } })
      } else if (cur.presetId === 'ehd' && cur.ehd) {
        setActiveBoard({
          ...cur,
          ehd: { ...cur.ehd, resectability: cur.ehd.resectability ? `${cur.ehd.resectability} · ${clean}` : clean }
        })
      } else if (cur.presetId === 'knee' && cur.knee) {
        setActiveBoard({ ...cur, knee: { ...cur.knee, plan: cur.knee.plan ? `${cur.knee.plan} · ${clean}` : clean } })
      } else if (cur.presetId === 'pituitary' && cur.pituitary) {
        setActiveBoard({
          ...cur,
          pituitary: { ...cur.pituitary, plan: cur.pituitary.plan ? `${cur.pituitary.plan} · ${clean}` : clean }
        })
      } else if (cur.presetId === 'shoulder' && cur.shoulder) {
        setActiveBoard({
          ...cur,
          shoulder: { ...cur.shoulder, plan: cur.shoulder.plan ? `${cur.shoulder.plan} · ${clean}` : clean }
        })
      } else {
        const presetId = cur.presetId || 'general'
        const prevImp = cur.slots?.impression || []
        setActiveBoard({
          ...cur,
          presetId,
          slots: {
            ...cur.slots,
            impression: [...prevImp, { id: `adv-${Date.now()}`, trend: 'question', text: clean }]
          }
        })
      }
      setAdvisorOpen(false)
    },
    [setActiveBoard]
  )

  const advanceToNextCase = useCallback(() => {
    generationRef.current += 1
    heldBuffersRef.current = []
    heldTextRef.current = []
    pendingTextRef.current = []
    lastSentDraftRef.current = ''
    asrBaseDraftRef.current = ''
    setDraft('')
    setPendingPush(false)
    setHoldingPartial(false)
    setUndoStack([])
    setChangedIds(new Set())
    setStatus('')
    setDeck(prev => {
      if (prev.activeIdx < prev.cases.length - 1) {
        return { ...prev, activeIdx: prev.activeIdx + 1 }
      }
      const nextNum = prev.cases.length + 1
      return {
        cases: [...prev.cases, createEmptyBoard(null, `Case ${nextNum}`)],
        activeIdx: prev.cases.length
      }
    })
  }, [])

  const buildDeckSummary = useCallback((): SlideSummary[] => {
    return deckRef.current.cases.map((c, idx) => {
      const highlights: string[] = []
      if (c.presetId === 'pdac' && c.pdac) {
        if (c.pdac.location || c.pdac.size) highlights.push(`${c.pdac.location} ${c.pdac.size}`.trim())
        if (c.pdac.resectability?.overall) {
          highlights.push(
            `Overall: ${c.pdac.resectability.overall}${c.pdac.resectability.reason ? ` (${c.pdac.resectability.reason})` : ''}`
          )
        }
        for (const [k, v] of Object.entries(c.pdac.vessels || {})) {
          if (v?.status) highlights.push(`${k.toUpperCase()}: ${v.status}${v.tag ? ` [${v.tag}]` : ''}`)
        }
      } else {
        for (const items of Object.values(c.slots || {})) {
          for (const it of items || []) {
            highlights.push(it.metric ? `${it.text} (${it.metric})` : it.text)
            if (highlights.length >= 6) break
          }
          if (highlights.length >= 6) break
        }
      }
      return {
        slideNumber: idx + 1,
        caseId: c.caseId || `Case ${idx + 1}`,
        presetId: c.presetId,
        hx: c.hx,
        treatments: c.treatments,
        modalities: c.modalities,
        highlights: highlights.slice(0, 6)
      }
    })
  }, [])

  const goToCase = useCallback((idx: number) => {
    generationRef.current += 1
    heldBuffersRef.current = []
    heldTextRef.current = []
    pendingTextRef.current = []
    lastSentDraftRef.current = ''
    asrBaseDraftRef.current = ''
    setDraft('')
    setPendingPush(false)
    setHoldingPartial(false)
    setUndoStack([])
    setChangedIds(new Set())
    setStatus('')
    setDeck(prev => ({
      ...prev,
      activeIdx: Math.max(0, Math.min(prev.cases.length - 1, idx))
    }))
  }, [])

  const applyNavigate = useCallback(
    (nav: NavigateAction | null | undefined) => {
      if (!nav) return
      setShowOverview(false)
      const cur = deckRef.current
      if (nav.direction === 'new') {
        generationRef.current += 1
        heldBuffersRef.current = []
        heldTextRef.current = []
        pendingTextRef.current = []
        lastSentDraftRef.current = ''
        setDraft('')
        setPendingPush(false)
        setHoldingPartial(false)
        setUndoStack([])
        setChangedIds(new Set())
        setStatus('')
        setDeck(prev => ({
          cases: [...prev.cases, createEmptyBoard(null, `Case ${prev.cases.length + 1}`)],
          activeIdx: prev.cases.length
        }))
        return
      }
      if (nav.direction === 'next') {
        advanceToNextCase()
        return
      }
      if (nav.direction === 'prev') {
        if (cur.activeIdx > 0) goToCase(cur.activeIdx - 1)
        return
      }
      if (typeof nav.slideNumber === 'number' && Number.isFinite(nav.slideNumber)) {
        const targetIdx = Math.max(0, Math.min(cur.cases.length - 1, nav.slideNumber - 1))
        goToCase(targetIdx)
        return
      }
      if (nav.caseId) {
        const needle = nav.caseId.toLowerCase().replace(/\s+/g, '')
        const matchIdx = cur.cases.findIndex(
          (c, i) =>
            (c.caseId || `Case ${i + 1}`).toLowerCase().replace(/\s+/g, '') === needle ||
            (c.caseId || '').toLowerCase().includes(nav.caseId!.toLowerCase())
        )
        if (matchIdx >= 0) goToCase(matchIdx)
      }
    },
    [advanceToNextCase, goToCase]
  )

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // ignore
    }
  }, [theme])

  // Keep dock text input scrolled to the latest spoken word AFTER React commits `draft` to the DOM
  useEffect(() => {
    const el = inputRef.current
    if (el && document.activeElement !== el) {
      el.scrollLeft = el.scrollWidth
    }
  }, [draft])

  useEffect(() => {
    if (getMockPresetFromUrl()) return
    try {
      localStorage.setItem(DECK_STORAGE_KEY, JSON.stringify(deck))
    } catch {
      // ignore
    }
  }, [deck])

  useEffect(() => {
    const q = (board.clarification || '').trim()
    if (!q || q === lastClarifyRef.current) return
    lastClarifyRef.current = q
    const idx = deck.activeIdx
    setAdvisorThreads(prev => ({
      ...prev,
      [idx]: [...(prev[idx] || []), { id: `clr-${Date.now()}`, role: 'clarification', text: q }]
    }))
    setAdvisorUnread(true)
  }, [board.clarification, deck.activeIdx])

  useEffect(() => {
    if (changedIds.size === 0) return
    const id = window.setTimeout(() => setChangedIds(new Set()), 900)
    return () => window.clearTimeout(id)
  }, [changedIds])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || benchModeRef.current) return
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        if (deckRef.current.activeIdx > 0) goToCase(deckRef.current.activeIdx - 1)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        advanceToNextCase()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [advanceToNextCase, goToCase])

  const dispatchBenchmark = useCallback((turn: QueuedTurn) => {
    const targets = benchModelsRef.current
    if (targets.length === 0) return

    for (const m of targets) {
      const prevChain = benchChainsRef.current[m] || Promise.resolve()
      benchChainsRef.current[m] = prevChain.then(async () => {
        const priorBufs = benchHeldBuffersRef.current[m] || []
        const priorTxt = (benchHeldTextRef.current[m] || []).join(' ').trim()
        benchHeldBuffersRef.current[m] = []
        benchHeldTextRef.current[m] = []

        let audioBase64 = turn.audioBase64
        let mimeType = turn.mimeType
        let usedBuffers = turn.audioBuffers
        let textInput = turn.textInput

        if (priorBufs.length > 0 && turn.audioBuffers && turn.audioBuffers.length > 0) {
          const allBufs = [...priorBufs, ...turn.audioBuffers]
          const reencoded = await encodeAudioBuffers(allBufs)
          if (reencoded) {
            audioBase64 = await blobToBase64(reencoded.blob)
            mimeType = reencoded.mimeType
            usedBuffers = allBufs
          }
        }
        if (priorTxt) {
          textInput = textInput ? `${priorTxt} ${textInput}` : priorTxt
        }

        const tStart = performance.now()
        setNowMs(tStart)
        setBenchRuns(prev => ({
          ...prev,
          [m]: { ...prev[m], inFlight: true, startedAt: tStart, error: null, incomplete: false }
        }))

        const target = BENCH_TARGETS.find(t => t.key === m)
        const snapshot = benchRunsRef.current[m]?.board ?? createEmptyBoard(null, 'Bench')
        try {
          const res = await updateCanvas({
            canvas: snapshot,
            audioBase64,
            mimeType,
            textInput,
            model: target?.modelId ?? m,
            thinkingLevel: target?.thinkingLevel ?? getDefaultThinkingLevelForModel(m)
          })
          const elapsed = Math.round(performance.now() - tStart)

          if (res.incomplete) {
            if (usedBuffers && usedBuffers.length > 0) {
              benchHeldBuffersRef.current[m] = usedBuffers.slice(-4)
            } else if (textInput) {
              benchHeldTextRef.current[m] = [textInput]
            } else if (res.heldTranscript) {
              benchHeldTextRef.current[m] = [res.heldTranscript]
            }
          }

          setBenchRuns(prev => {
            const cur = prev[m]
            let nextBoard = cur.board
            if (!res.incomplete) {
              if (Array.isArray(res.toolCalls) && res.toolCalls.length > 0) {
                nextBoard = applyMdtToolCalls(cur.board, res.toolCalls).canvas
              } else if (res.canvas) {
                nextBoard = res.canvas
              }
            }
            return {
              ...prev,
              [m]: {
                ...cur,
                board: nextBoard,
                inFlight: false,
                startedAt: null,
                lastMs: elapsed,
                serverMs: res.elapsedMs ?? null,
                latencies: [...cur.latencies, elapsed],
                incomplete: Boolean(res.incomplete),
                error: null
              }
            }
          })
        } catch (err) {
          const elapsed = Math.round(performance.now() - tStart)
          setBenchRuns(prev => ({
            ...prev,
            [m]: {
              ...prev[m],
              inFlight: false,
              startedAt: null,
              lastMs: elapsed,
              error: err instanceof Error ? err.message : 'error'
            }
          }))
        }
      })
    }
  }, [])

  const _unusedChain = singleChainRef
  void _unusedChain

  // Wire the Mic button to Gemini Live Transcribe (gemini-3.5-transcribe-live via /api/asr/live).
  // Keep recognized text visible & editable inside the dock input box, AND speculatively dispatch
  // completed clauses mid-speech so the whiteboard never waits for long end-of-speech silence!
  const speech = useMedAsrStream({
    silenceMs: autoPushMs,
    onPartial: text => {
      const base = asrBaseDraftRef.current
      const combined = base ? `${base} ${text}` : text
      setDraft(combined)
      if (inputRef.current) {
        inputRef.current.scrollLeft = inputRef.current.scrollWidth
      }

      // Incremental mid-speech clause streaming: if a complete sentence (or long comma-delimited clause)
      // has already stabilized in the live interim transcript, send it right away!
      const clean = text.trim()
      const alreadySent = asrSentPartialRef.current
      const unsent = alreadySent && clean.startsWith(alreadySent) ? clean.slice(alreadySent.length).trim() : clean
      const sentMatch = unsent.match(/^(.+?[.?!])\s+\S/)
      const commaWords = unsent.includes(',') ? unsent.split(/\s+/).length : 0
      const commaMatch = !sentMatch && commaWords >= 10 ? unsent.match(/^(.+?,)\s+\S/) : null
      const readyClause = (sentMatch?.[1] || commaMatch?.[1] || '').trim()
      if (readyClause && readyClause.length >= 12 && !isNoiseText(readyClause)) {
        const nextSent = alreadySent ? `${alreadySent} ${readyClause}` : readyClause
        asrSentPartialRef.current = nextSent
        enqueueCoalescedText(readyClause)
      }
    },
    onFinal: text => {
      const clean = text.trim()
      if (!clean) return
      const alreadySent = asrSentPartialRef.current
      asrSentPartialRef.current = ''
      const base = asrBaseDraftRef.current
      const combined = base ? `${base} ${clean}` : clean
      asrBaseDraftRef.current = combined
      lastSentDraftRef.current = combined
      setDraft(combined)
      if (inputRef.current) {
        inputRef.current.scrollLeft = inputRef.current.scrollWidth
      }
      const tail = alreadySent ? extractTextDelta(clean, alreadySent) : clean
      if (tail && !isNoiseText(tail)) {
        enqueueCoalescedText(tail)
      }
    }
  })

  const isNoiseText = (text: string): boolean => {
    const clean = text.replace(/[\s.,!?~…·\-'"()]+/g, ' ').trim()
    if (!clean) return true
    // Drop stray non-Latin/non-Korean/non-digit single-token noise (e.g., Devanagari hallucinations)
    if (!/[a-zA-Z0-9\uAC00-\uD7A3]/.test(clean)) return true
    if (
      /^(네|어|음|응|아|그|저|뭐|그리고|이제|uh|um|ah|eh|oh|hm|hmm|ok|okay|and|so|yeah|yes|yep|well|like|right|actually|basically|yeah so|and um|so um|and uh|so uh)$/i.test(
        clean
      )
    ) {
      return true
    }
    return false
  }

  const extractTextDelta = (current: string, prevSent: string): string => {
    const trimmed = current.trim()
    if (!trimmed) return ''
    if (!prevSent) return isNoiseText(trimmed) ? '' : trimmed
    if (current.startsWith(prevSent)) {
      const tail = current.slice(prevSent.length).trim()
      return isNoiseText(tail) ? '' : tail
    }

    // Word-level comparison + tail-anchor search so retroactive macOS Dictation edits
    // earlier in a long paragraph never re-send the whole box from word 1.
    const norm = (w: string) => w.toLowerCase().replace(/[.,!?]+$/g, '')
    const prevWords = prevSent.trim().split(/\s+/).filter(Boolean)
    const curWords = trimmed.split(/\s+/).filter(Boolean)

    // 1. Try matching the last 3 words of prevSent inside curWords
    if (prevWords.length >= 3) {
      const a0 = norm(prevWords[prevWords.length - 3])
      const a1 = norm(prevWords[prevWords.length - 2])
      const a2 = norm(prevWords[prevWords.length - 1])
      for (let j = curWords.length - 3; j >= 0; j--) {
        if (norm(curWords[j]) === a0 && norm(curWords[j + 1]) === a1 && norm(curWords[j + 2]) === a2) {
          const tail = curWords.slice(j + 3).join(' ').trim()
          return isNoiseText(tail) ? '' : tail
        }
      }
    }

    // 2. Fall back to prefix comparison
    let common = 0
    const minLen = Math.min(prevWords.length, curWords.length)
    while (common < minLen && norm(prevWords[common]) === norm(curWords[common])) {
      common++
    }
    if (common >= Math.max(1, prevWords.length - 2)) {
      const tail = curWords.slice(common).join(' ').trim()
      return isNoiseText(tail) ? '' : tail
    }
    return isNoiseText(trimmed) ? '' : trimmed
  }

  // Coalescing text loop: while one request is in flight, any number of 600ms pauses
  // merge into ONE single next request instead of stacking a 20-second backlog.
  const drainPendingText = useCallback(async () => {
    if (textDrainingRef.current) return
    textDrainingRef.current = true
    try {
      while (pendingTextRef.current.length > 0) {
        const gen = generationRef.current
        const batch = pendingTextRef.current.splice(0).join(' ').trim()
        if (!batch) continue

        if (benchModeRef.current) {
          dispatchBenchmark({ textInput: batch })
          continue
        }

        const priorText = heldTextRef.current.join(' ').trim()
        heldTextRef.current = []
        setHoldingPartial(false)
        const combined = priorText ? `${priorText} ${batch}` : batch

        const m = modelRef.current
        const activeIdx = deckRef.current.activeIdx
        const snapshot = demoBoardRef.current ?? deckRef.current.cases[activeIdx]
        const threadKey = demoBoardRef.current !== null ? -1 : activeIdx
        const visibleAdvisorContext = advisorOpenRef.current
          ? (advisorThreadsRef.current[threadKey] || [])
              .filter(msg => !msg.loading && msg.text.trim())
              .slice(-6)
              .map(msg => ({
                role: msg.role,
                text: msg.text,
                ...(msg.pinText ? { pinText: msg.pinText } : {})
              }))
          : undefined

        setInFlightCount(c => c + 1)
        const shortModel = m.replace(/^gemini-/, '')
        const callStartedAt = performance.now()
        const wantsFhirPreview = /\b(bilirubin|ca\s*19[- ]?9|cea|afp|prolactin|prl|lab|labs|chart|fhir|ehr)\b/i.test(combined)
        setLiveTrace({
          phase: 'running',
          startedAt: callStartedAt,
          model: shortModel,
          preview: wantsFhirPreview ? 'Querying HL7 FHIR R4 + generating tool calls…' : 'Generating structured tool calls…'
        })
        setStatus('')
        try {
          const res = await updateCanvas({
            canvas: snapshot,
            deckSummary: buildDeckSummary(),
            ...(visibleAdvisorContext && visibleAdvisorContext.length > 0 ? { advisorContext: visibleAdvisorContext } : {}),
            textInput: combined,
            model: m,
            thinkingLevel: getDefaultThinkingLevelForModel(m)
          })
          if (gen !== generationRef.current) break

          const formatToolCall = (c: { name: string; args?: Record<string, unknown> }) => {
            const args = c.args && typeof c.args === 'object' ? c.args : {}
            const keys = Object.keys(args).slice(0, 3)
            if (keys.length === 0) return `${c.name}()`
            const pairs = keys.map(k => {
              const v = args[k]
              if (typeof v === 'string') return `${k}: "${v.length > 22 ? `${v.slice(0, 22)}…` : v}"`
              if (typeof v === 'number' || typeof v === 'boolean') return `${k}: ${v}`
              if (v && typeof v === 'object') return `${k}: {${Object.keys(v as Record<string, unknown>).slice(0, 2).join(', ')}}`
              return k
            })
            return `${c.name}(${pairs.join(', ')})`
          }
          const callList = Array.isArray(res.toolCalls) ? res.toolCalls.filter(c => c?.name) : []
          const preview =
            callList.length > 0
              ? callList.slice(0, 2).map(formatToolCall).join(' · ')
              : res.incomplete
                ? 'Holding partial phrase…'
                : 'No board delta'
          setLiveTrace({
            phase: 'done',
            startedAt: callStartedAt,
            model: (res.model || m).replace(/^gemini-/, ''),
            elapsedMs: res.elapsedMs ?? Math.round(performance.now() - callStartedAt),
            preview
          })

          if (res.showOverview) setShowOverview(true)
          if (res.advisorQuery) {
            void launchAdvisor(res.advisorQuery)
          }
          if (res.navigate || res.nextCase) {
            applyNavigate(res.navigate || { direction: 'next' })
            break
          }

          if (res.incomplete) {
            heldTextRef.current = [combined]
            setHoldingPartial(true)
            continue
          }

          const current = demoBoardRef.current ?? deckRef.current.cases[deckRef.current.activeIdx]
          setUndoStack(s => [...s.slice(-14), current])

          if (Array.isArray(res.toolCalls) && res.toolCalls.length > 0) {
            const merged = applyMdtToolCalls(current, res.toolCalls)
            if (res.canvas?.patientDemographics) {
              merged.canvas.patientDemographics = res.canvas.patientDemographics
            }
            setActiveBoard(merged.canvas)
            setChangedIds(new Set(merged.changedIds))
            if (visibleAdvisorContext && visibleAdvisorContext.length > 0 && !res.advisorQuery) {
              setAdvisorOpen(false)
            }
          } else if (res.canvas) {
            setActiveBoard(res.canvas)
            setChangedIds(new Set(res.changedIds || []))
          }
        } catch (err) {
          if (gen === generationRef.current) {
            setStatus(err instanceof Error ? err.message : 'error')
          }
        } finally {
          setInFlightCount(c => Math.max(0, c - 1))
        }
      }
    } finally {
      textDrainingRef.current = false
    }
  }, [advanceToNextCase, dispatchBenchmark, setActiveBoard])

  const enqueueCoalescedText = useCallback(
    (delta: string) => {
      const clean = delta.trim()
      if (!clean) return
      setShowDemos(false)
      const last = pendingTextRef.current[pendingTextRef.current.length - 1]
      if (last === clean) return
      pendingTextRef.current.push(clean)
      void drainPendingText()
    },
    [drainPendingText]
  )

  const cleanupReplayAudio = useCallback(() => {
    if (replayRafRef.current !== null) {
      window.cancelAnimationFrame(replayRafRef.current)
      replayRafRef.current = null
    }
    if (replayAudioRef.current) {
      try {
        replayAudioRef.current.pause()
        replayAudioRef.current.src = ''
      } catch {
        // ignore
      }
      replayAudioRef.current = null
    }
    if (replayBlobUrlRef.current) {
      try {
        URL.revokeObjectURL(replayBlobUrlRef.current)
      } catch {
        // ignore
      }
      replayBlobUrlRef.current = null
    }
    if (replayAudioCtxRef.current) {
      try {
        void replayAudioCtxRef.current.close()
      } catch {
        // ignore
      }
      replayAudioCtxRef.current = null
    }
    setReplayLevel(0)
  }, [])

  const handleStopReplay = useCallback(() => {
    replayAbortRef.current = true
    cleanupReplayAudio()
    setReplayInfo(null)
  }, [cleanupReplayAudio])

  const playVoicedTurn = useCallback(
    (
      turn: GuidedDemoTurn,
      prefix: string,
      gen: number,
      onClauseReady: (clauseText: string) => void,
      unlockedAudio?: HTMLAudioElement
    ): Promise<void> => {
      return new Promise(resolve => {
        const audio = unlockedAudio || new Audio()
        audio.preload = 'auto'
        audio.setAttribute('playsinline', '')
        replayAudioRef.current = audio

        // Build clause schedule: either explicit [startSec, endSec] timestamps or auto sentence-split
        const buildClauses = (durSec: number): GuidedDemoClause[] => {
          if (turn.clauses && turn.clauses.length > 0) return turn.clauses
          const parts = turn.text
            .split(/(?<=[.?!])\s+/)
            .map(s => s.trim())
            .filter(Boolean)
          if (parts.length <= 1) {
            return [{ startSec: 0, endSec: Math.max(1.5, durSec), text: turn.text, dispatch: true }]
          }
          const totalChars = parts.reduce((a, p) => a + p.length, 0) || 1
          let cursor = 0
          return parts.map(p => {
            const share = (p.length / totalChars) * durSec
            const c = { startSec: cursor, endSec: cursor + share, text: p, dispatch: true }
            cursor += share
            return c
          })
        }

        let clauses: GuidedDemoClause[] | null = turn.clauses && turn.clauses.length > 0 ? turn.clauses : null
        let dispatchedIdx = -1
        let heldForDispatch = ''
        let lastDraftShown = ''

        const flushDispatchesUpTo = (nowSec: number, forceAll = false) => {
          if (!clauses) return
          for (let i = dispatchedIdx + 1; i < clauses.length; i++) {
            const c = clauses[i]
            if (!forceAll && nowSec < c.endSec) break
            dispatchedIdx = i
            heldForDispatch = heldForDispatch ? `${heldForDispatch} ${c.text}` : c.text
            if (c.dispatch !== false || forceAll || i === clauses.length - 1) {
              const payload = heldForDispatch.trim()
              heldForDispatch = ''
              if (payload) onClauseReady(payload)
            }
          }
        }

        const revealTextAt = (nowSec: number, forceAll = false) => {
          if (!clauses) return
          const revealedParts: string[] = []
          for (let i = 0; i < clauses.length; i++) {
            const c = clauses[i]
            if (forceAll || nowSec >= c.endSec) {
              revealedParts.push(c.text)
            } else if (nowSec >= c.startSec - 0.05) {
              const words = c.text.split(/\s+/).filter(Boolean)
              const weights = words.map(w => Math.max(2, w.length + 1))
              const totalW = weights.reduce((a, b) => a + b, 0) || 1
              const span = Math.max(0.25, c.endSec - c.startSec)
              const ratio = Math.max(0, Math.min(1, (nowSec - c.startSec + 0.06) / span))
              const targetW = ratio * totalW
              let acc = 0
              let count = 1
              for (let k = 0; k < weights.length; k++) {
                // Reveal each word right as the speaker starts pronouncing it (not after it finishes!)
                const onset = acc + weights[k] * 0.15
                acc += weights[k]
                if (targetW >= onset) count = k + 1
                else break
              }
              revealedParts.push(words.slice(0, count).join(' '))
              break
            } else {
              break
            }
          }
          const spoken = revealedParts.join(' ').trim()
          const combined = prefix ? (spoken ? `${prefix} ${spoken}` : prefix) : spoken
          if (combined !== lastDraftShown) {
            lastDraftShown = combined
            setDraft(combined)
          }
        }

        // Skip Web Audio createMediaElementSource on iOS/iPadOS — routing <audio> through
        // AudioContext on iOS WebKit silently mutes playback when the silent switch is on or
        // after an async fetch. Keep native <audio> playback on iOS and use AnalyserNode on desktop.
        const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || '')
        let analyser: AnalyserNode | null = null
        let timeBuf: Uint8Array<ArrayBuffer> | null = null
        if (!isIOS) {
          try {
            const Ctx =
              window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
            if (Ctx) {
              const ctx = new Ctx()
              replayAudioCtxRef.current = ctx
              const src = ctx.createMediaElementSource(audio)
              analyser = ctx.createAnalyser()
              analyser.fftSize = 256
              timeBuf = new Uint8Array(new ArrayBuffer(analyser.fftSize))
              src.connect(analyser)
              analyser.connect(ctx.destination)
              if (ctx.state === 'suspended') {
                void ctx.resume().catch(() => {})
              }
            }
          } catch {
            analyser = null
          }
        }

        let settled = false
        const done = () => {
          if (settled) return
          settled = true
          if (replayRafRef.current !== null) {
            window.cancelAnimationFrame(replayRafRef.current)
            replayRafRef.current = null
          }
          if (!replayAbortRef.current && gen === generationRef.current) {
            if (!clauses) clauses = buildClauses(audio.duration || 5)
            revealTextAt(999, true)
            flushDispatchesUpTo(999, true)
          }
          // Keep unlockedAudio alive if reused by the next turn; only revoke this turn's blobUrl
          if (!unlockedAudio) {
            cleanupReplayAudio()
          } else {
            try {
              audio.pause()
            } catch {
              // ignore
            }
            if (replayBlobUrlRef.current) {
              try {
                URL.revokeObjectURL(replayBlobUrlRef.current)
              } catch {
                // ignore
              }
              replayBlobUrlRef.current = null
            }
            setReplayLevel(0)
          }
          resolve()
        }

        const tick = () => {
          if (settled) return
          if (replayAbortRef.current || gen !== generationRef.current) {
            done()
            return
          }
          if (audio.paused || audio.ended) {
            replayRafRef.current = window.requestAnimationFrame(tick)
            return
          }
          const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 8
          if (!clauses) clauses = buildClauses(dur)

          // Realistic live-pipeline ordering:
          //   Audio (0 ms) -> Live ASR transcript (+80 ms) -> Gemini board dispatch (+250 ms + real inference)
          const nowSec = audio.currentTime
          const textSec = Math.max(0, nowSec - 0.08)
          const dispatchSec = Math.max(0, nowSec - 0.25)
          revealTextAt(textSec, false)
          flushDispatchesUpTo(dispatchSec, false)

          if (analyser && timeBuf) {
            analyser.getByteTimeDomainData(timeBuf)
            let sum = 0
            for (let i = 0; i < timeBuf.length; i++) {
              const v = (timeBuf[i] - 128) / 128
              sum += v * v
            }
            const rms = Math.sqrt(sum / timeBuf.length)
            setReplayLevel(Math.min(1, rms * 3.8))
          } else {
            setReplayLevel(0.28 + Math.random() * 0.35)
          }

          replayRafRef.current = window.requestAnimationFrame(tick)
        }

        const startFallbackTimer = () => {
          if (settled) return
          if (!clauses) clauses = buildClauses(4)
          let idx = 0
          const timer = window.setInterval(() => {
            if (replayAbortRef.current || gen !== generationRef.current || !clauses || idx >= clauses.length) {
              window.clearInterval(timer)
              done()
              return
            }
            const c = clauses[idx++]
            revealTextAt(c.endSec, false)
            flushDispatchesUpTo(c.endSec, false)
          }, 1200)
        }

        const startPlaybackOnSrc = (srcUrl: string) => {
          // Stop the tiny gesture-unlock silent WAV BEFORE attaching real ended/error listeners!
          try {
            audio.pause()
          } catch {
            // ignore
          }
          audio.src = srcUrl
          audio.currentTime = 0
          audio.addEventListener('ended', done, { once: true })
          audio.addEventListener('error', startFallbackTimer, { once: true })
          return audio.play().then(() => {
            replayRafRef.current = window.requestAnimationFrame(tick)
          })
        }

        // Fetch MP3 into a local Blob URL first so iOS Safari/Chrome never fails on
        // Cloudflare Pages missing 206 Partial Content Range headers!
        fetch(turn.audioUrl, { credentials: 'same-origin' })
          .then(res => {
            if (!res.ok) throw new Error(`Audio HTTP ${res.status}`)
            return res.blob()
          })
          .then(blob => {
            if (settled || replayAbortRef.current || gen !== generationRef.current) {
              done()
              return
            }
            const blobUrl = URL.createObjectURL(blob)
            replayBlobUrlRef.current = blobUrl
            return startPlaybackOnSrc(blobUrl)
          })
          .catch(() => {
            if (settled || replayAbortRef.current || gen !== generationRef.current) {
              done()
              return
            }
            startPlaybackOnSrc(turn.audioUrl).catch(startFallbackTimer)
          })
      })
    },
    [cleanupReplayAudio]
  )

  const exitDemoMode = useCallback(
    (openDemosList = false) => {
      replayAbortRef.current = true
      cleanupReplayAudio()
      generationRef.current += 1
      pendingTextRef.current = []
      heldTextRef.current = []
      demoBoardRef.current = null
      setDemoBoard(null)
      setReplayInfo(null)
      setDraft('')
      lastSentDraftRef.current = ''
      asrBaseDraftRef.current = ''
      asrSentPartialRef.current = ''
      setChangedIds(new Set())
      setStatus('')
      setLiveTrace(null)
      setAdvisorOpen(false)
      setAdvisorUnread(false)
      if (openDemosList) setShowDemos(true)
    },
    [cleanupReplayAudio]
  )

  const handleStartGuidedDemo = useCallback(
    async (demo: GuidedDemoCase) => {
      if (speech.isListening) speech.stopListening()
      cleanupReplayAudio()

      // Synchronously unlock an HTMLAudioElement inside the user tap gesture so iOS Safari/Chrome
      // allows playback even after the async MP3 blob fetch completes!
      const unlockedAudio = new Audio()
      unlockedAudio.setAttribute('playsinline', '')
      unlockedAudio.src =
        'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA'
      void unlockedAudio.play().catch(() => {})

      replayAbortRef.current = false
      const gen = ++generationRef.current
      pendingTextRef.current = []
      heldTextRef.current = []
      setShowDemos(false)
      setShowOverview(false)
      setAdvisorOpen(false)
      setAdvisorUnread(false)
      setAdvisorThreads(prev => ({ ...prev, [-1]: [] }))
      setStatus('')

      // Always run demos in an ephemeral scratch board — NEVER pollute saved slides or localStorage!
      const ephemeral = createEmptyBoard(null, 'Demo')
      demoBoardRef.current = ephemeral
      setDemoBoard(ephemeral)
      setChangedIds(new Set())
      setDraft('')
      lastSentDraftRef.current = ''
      asrBaseDraftRef.current = ''
      asrSentPartialRef.current = ''

      let transcriptSoFar = ''

      for (let i = 0; i < demo.turns.length; i++) {
        if (replayAbortRef.current || gen !== generationRef.current) break
        const turn = demo.turns[i]
        setReplayInfo({ title: demo.title, step: i + 1, total: demo.turns.length })

        // Play real radiologist TTS audio while streaming words AND firing clauses live to Gemini!
        // Reuse the same gesture-unlocked HTMLAudioElement across ALL turns so iOS Safari/Chrome
        // plays Turn 2+ (e.g. post-Advisor follow-ups) with full audio!
        await playVoicedTurn(
          turn,
          transcriptSoFar,
          gen,
          clauseText => {
            if (replayAbortRef.current || gen !== generationRef.current) return
            enqueueCoalescedText(clauseText)
          },
          unlockedAudio
        )
        if (replayAbortRef.current || gen !== generationRef.current) break

        transcriptSoFar = transcriptSoFar ? `${transcriptSoFar} ${turn.text}` : turn.text
        setDraft(transcriptSoFar)
        lastSentDraftRef.current = transcriptSoFar
        asrBaseDraftRef.current = transcriptSoFar

        // If this turn asked the Clinical Advisor a question, wait for the live grounded Advisor
        // response to finish rendering before playing the next turn ("put the top two into impression").
        if (turn.waitForAdvisor && i < demo.turns.length - 1 && !replayAbortRef.current) {
          const waitStart = performance.now()
          // Wait up to 4s for the board call to trigger advisorBusy, then wait until advisorBusy finishes
          let sawAdvisorStart = false
          while (!replayAbortRef.current && gen === generationRef.current && performance.now() - waitStart < 25000) {
            if (advisorBusyRef.current) sawAdvisorStart = true
            const boardIdle = inFlightRef.current === 0 && pendingTextRef.current.length === 0
            if (boardIdle && !advisorBusyRef.current && (sawAdvisorStart || performance.now() - waitStart > 4000)) {
              break
            }
            await new Promise(r => window.setTimeout(r, 150))
          }
          if (!replayAbortRef.current && gen === generationRef.current) {
            // Natural 4.5s reading pause so the radiologist & judge can read the grounded differential
            await new Promise(r => window.setTimeout(r, 4500))
          }
        } else if (i < demo.turns.length - 1 && !replayAbortRef.current) {
          await new Promise(r => window.setTimeout(r, 350))
        }
      }

      if (gen === generationRef.current) {
        cleanupReplayAudio()
        setReplayInfo(null)
      }
    },
    [cleanupReplayAudio, enqueueCoalescedText, playVoicedTurn, setActiveBoard, speech]
  )

  const handleTrySamplePrompt = useCallback(
    (text: string) => {
      setShowDemos(false)
      setDraft(text)
      lastSentDraftRef.current = text
      asrBaseDraftRef.current = text
      enqueueCoalescedText(text)
    },
    [enqueueCoalescedText]
  )

  const flushDraft = useCallback(
    (clearAfter = false) => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
        debounceTimerRef.current = null
      }
      setPendingPush(false)

      const current = inputRef.current?.value ?? draft
      const delta = extractTextDelta(current, lastSentDraftRef.current)
      if (!delta) {
        if (clearAfter) {
          setDraft('')
          lastSentDraftRef.current = ''
        }
        return
      }

      if (clearAfter) {
        setDraft('')
        lastSentDraftRef.current = ''
      } else {
        lastSentDraftRef.current = current
      }

      enqueueCoalescedText(delta)
    },
    [draft, enqueueCoalescedText]
  )

  const scheduleAutoPush = useCallback(
    (nextValue: string) => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
        debounceTimerRef.current = null
      }

      if (!nextValue.trim()) {
        lastSentDraftRef.current = ''
        setPendingPush(false)
        return
      }

      if (nextValue === lastSentDraftRef.current) {
        setPendingPush(false)
        return
      }

      if (isComposingRef.current) return

      setPendingPush(true)
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null
        setPendingPush(false)
        const current = inputRef.current?.value ?? nextValue
        const delta = extractTextDelta(current, lastSentDraftRef.current)
        if (!delta) return
        lastSentDraftRef.current = current
        enqueueCoalescedText(delta)
      }, autoPushMs)
    },
    [autoPushMs, enqueueCoalescedText]
  )

  useEffect(() => {
    inputRef.current?.focus()
    fetch('/api/ehr/patients')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (data && Array.isArray(data.patients)) setEhrPatients(data.patients)
      })
      .catch(() => {})
    return () => {
      if (debounceTimerRef.current !== null) window.clearTimeout(debounceTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!showSettings) return
    const onDown = (e: MouseEvent) => {
      if (settingsWrapRef.current && !settingsWrapRef.current.contains(e.target as Node)) {
        setShowSettings(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowSettings(false)
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [showSettings])

  const handleToggleBenchModel = (modelId: string) => {
    setBenchModels(prev => {
      if (prev.includes(modelId)) {
        if (prev.length <= 1) return prev
        return prev.filter(id => id !== modelId)
      }
      if (prev.length >= 4) return [...prev.slice(1), modelId]
      return [...prev, modelId]
    })
  }

  const handleResetBench = () => {
    benchHeldBuffersRef.current = {}
    benchHeldTextRef.current = {}
    setBenchRuns(makeInitialBenchRuns())
  }

  const handlePresetSelect = (value: string) => {
    const nextPreset = (value === 'auto' ? null : value) as PresetId | null
    if (nextPreset === board.presetId) return
    generationRef.current += 1
    heldBuffersRef.current = []
    heldTextRef.current = []
    setHoldingPartial(false)
    setUndoStack(s => [...s.slice(-14), board])
    setActiveBoard(createEmptyBoard(nextPreset, board.caseId))
    setChangedIds(new Set())
    setStatus('')
  }

  const handleCaseIdChange = (value: string) => {
    setActiveBoard({ ...board, caseId: value })
  }

  const handleUndo = () => {
    setUndoStack(prev => {
      if (prev.length === 0) return prev
      const last = prev[prev.length - 1]
      setActiveBoard(last)
      setChangedIds(new Set())
      return prev.slice(0, -1)
    })
  }

  const handleClear = () => {
    if (demoBoardRef.current !== null) {
      exitDemoMode(true)
      return
    }
    replayAbortRef.current = true
    cleanupReplayAudio()
    setReplayInfo(null)
    setShowDemos(false)
    generationRef.current += 1
    heldBuffersRef.current = []
    heldTextRef.current = []
    pendingTextRef.current = []
    lastSentDraftRef.current = ''
    asrBaseDraftRef.current = ''
    asrSentPartialRef.current = ''
    setDraft('')
    setPendingPush(false)
    setHoldingPartial(false)
    setChangedIds(new Set())
    setStatus('')

    const slideHasContent =
      Boolean(getPreset(board.presetId)) ||
      Boolean(board.hx) ||
      board.treatments.length > 0

    // If the slide is already empty and there are other slides, delete this slide from the deck.
    if (!slideHasContent && deckRef.current.cases.length > 1) {
      setUndoStack([])
      setDeck(prev => {
        if (prev.cases.length <= 1) return prev
        const cases = prev.cases.filter((_, i) => i !== prev.activeIdx)
        const activeIdx = Math.max(0, Math.min(prev.activeIdx, cases.length - 1))
        return { cases, activeIdx }
      })
      return
    }

    setUndoStack(s => [...s.slice(-14), board])
    setActiveBoard(createEmptyBoard(null, `Case ${deck.activeIdx + 1}`))
  }

  const preset = getPreset(board.presetId)
  const hasContent =
    Boolean(preset) ||
    Boolean(board.hx) ||
    board.treatments.length > 0

  return (
    <div className="wb-shell">
      {benchMode ? (
        <BenchmarkView
          selectedKeys={benchModels}
          onToggleKey={handleToggleBenchModel}
          runs={benchRuns}
          nowMs={nowMs}
          onResetAll={handleResetBench}
          onExit={() => setBenchMode(false)}
        />
      ) : showDemos || (!preset && !hasContent) ? (
        (replayInfo || liveSlate || speech.isListening) && !showDemos ? (
          <div className="jw-listening">
            <div className="jw-listening-dot" />
            <div className="jw-listening-title">
              {replayInfo
                ? `Listening · ${replayInfo.title}`
                : speech.isListening
                  ? 'Listening…'
                  : 'Blank Slate'}
            </div>
            <div className="jw-listening-sub">
              {replayInfo
                ? 'Selecting subspecialty schema from live dictation…'
                : 'Speak naturally or type below — subspecialty schema auto-selects as you talk.'}
            </div>
          </div>
        ) : (
          <JudgeWelcome
            onStartDemo={c => {
              setLiveSlate(false)
              handleStartGuidedDemo(c)
            }}
            onTryPrompt={handleTrySamplePrompt}
            onStartMic={() => {
              if (demoBoardRef.current !== null) exitDemoMode(false)
              if (hasContent || preset) {
                advanceToNextCase()
              }
              setDraft('')
              asrBaseDraftRef.current = ''
              lastSentDraftRef.current = ''
              setShowDemos(false)
              setLiveSlate(true)
              if (!speech.isListening) speech.startListening()
            }}
            onSelectTemplate={id => {
              setShowDemos(false)
              setLiveSlate(false)
              handlePresetSelect(id)
            }}
            canReturnToBoard={Boolean(preset || hasContent)}
            returnLabel={board.caseId || `Case ${deck.activeIdx + 1}`}
            onReturnToBoard={() => setShowDemos(false)}
          />
        )
      ) : (
        preset &&
        (preset.id === 'pdac' ? (
          <PdacBoard
            key={`case-${deck.activeIdx}-pdac`}
            board={board}
            activeIdx={deck.activeIdx}
            changedIds={changedIds}
            onCaseIdChange={handleCaseIdChange}
          />
        ) : preset.id === 'ehd' ? (
          <EhdBoard
            key={`case-${deck.activeIdx}-ehd`}
            board={board}
            activeIdx={deck.activeIdx}
            changedIds={changedIds}
            onCaseIdChange={handleCaseIdChange}
          />
        ) : preset.id === 'knee' ? (
          <KneeBoard
            key={`case-${deck.activeIdx}-knee`}
            board={board}
            activeIdx={deck.activeIdx}
            changedIds={changedIds}
            onCaseIdChange={handleCaseIdChange}
          />
        ) : preset.id === 'pituitary' ? (
          <PituitaryBoard
            key={`case-${deck.activeIdx}-pituitary`}
            board={board}
            activeIdx={deck.activeIdx}
            changedIds={changedIds}
            onCaseIdChange={handleCaseIdChange}
          />
        ) : preset.id === 'shoulder' ? (
          <ShoulderBoard
            key={`case-${deck.activeIdx}-shoulder`}
            board={board}
            activeIdx={deck.activeIdx}
            changedIds={changedIds}
            onCaseIdChange={handleCaseIdChange}
          />
        ) : (
          <main className="wb-board" key={`case-${deck.activeIdx}-${preset.id}`}>
            <header className="wb-top">
              <div className="wb-top-left">
                <input
                  type="text"
                  className="wb-case-id"
                  value={board.caseId}
                  onChange={e => handleCaseIdChange(e.target.value)}
                  placeholder={`Case ${deck.activeIdx + 1}`}
                  aria-label="Case ID"
                />
                {board.patientId && (
                  <span className="wb-pid-badge">
                    PID {board.patientId}
                    {board.patientDemographics ? ` · ${board.patientDemographics}` : ''}
                  </span>
                )}

                <div className="wb-hx-group">
                  {board.hx && (
                    <div className="wb-hx-text">
                      <TypewriterText text={board.hx} animate={changedIds.has('header:hx')} />
                    </div>
                  )}
                </div>
              </div>
            </header>

            <section className={`wb-grid ${preset.slots.length <= 4 ? 'cols-2' : ''}`}>
              {preset.slots.map(slot => {
                const items = board.slots[slot.id] || []
                const totalChars = items.reduce((acc, it) => acc + (it.text?.length || 0) + (it.metric?.length || 0), 0)
                const densityClass =
                  items.length >= 6 || totalChars > 260
                    ? 'is-very-dense'
                    : items.length >= 4 || totalChars > 150
                      ? 'is-dense'
                      : ''
                return (
                  <div
                    key={slot.id}
                    className={`wb-slot tone-${slot.tone} ${items.length === 0 ? 'is-empty' : ''} ${densityClass}`}
                  >
                    <h2 className="wb-slot-title">{slot.title}</h2>
                    {items.length > 0 && (
                      <div className="wb-items">
                        {items.map(item => {
                          const isChanged = changedIds.has(`item:${slot.id}:${item.id}`)
                          return (
                            <div
                              key={item.id}
                              className={`wb-item ${item.trend === 'clear' ? 'is-clear' : ''}`}
                            >
                              <div className="wb-item-left">
                                <span className={`wb-sym sym-${item.trend}`}>{TREND_SYMBOL[item.trend]}</span>
                                <TypewriterText
                                  text={item.text}
                                  animate={isChanged}
                                  className="wb-item-text"
                                />
                              </div>
                              {item.metric && <span className="wb-metric">{item.metric}</span>}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </section>
          </main>
        ))
      )}

      {showOverview && !benchMode && (
        <div className="overview-backdrop" onClick={() => setShowOverview(false)}>
          <div className="overview-panel" onClick={e => e.stopPropagation()}>
            <div className="overview-head">
              <span>All Slides ({deck.cases.length})</span>
              <button type="button" className="dock-btn" onClick={() => setShowOverview(false)}>
                Close
              </button>
            </div>
            <div className="overview-grid">
              {deck.cases.map((c, idx) => {
                const p = getPreset(c.presetId)
                const itemCount = Object.values(c.slots || {}).reduce((n, arr) => n + (arr?.length || 0), 0)
                const previewItems = Object.values(c.slots || {})
                  .flat()
                  .slice(0, 3)
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`overview-card ${idx === deck.activeIdx ? 'active' : ''}`}
                    onClick={() => {
                      goToCase(idx)
                      setShowOverview(false)
                    }}
                  >
                    <div className="overview-card-top">
                      <span className="overview-num">{c.caseId || `Case ${idx + 1}`}</span>
                      <span className="overview-meta">
                        {p ? p.label.replace(' MDT', '') : 'Blank'} · {itemCount}
                      </span>
                    </div>
                    <div className="overview-hx">{c.hx || '—'}</div>
                    {previewItems.length > 0 && (
                      <div className="overview-lines">
                        {previewItems.map(it => (
                          <div key={it.id} className="overview-line">
                            {TREND_SYMBOL[it.trend]} {it.text}
                          </div>
                        ))}
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {!benchMode && (
        <AdvisorPane
          open={advisorOpen}
          unread={advisorUnread}
          messages={advisorThreads[demoBoard ? -1 : deck.activeIdx] || []}
          busy={advisorBusy}
          onToggle={() => {
            setAdvisorOpen(o => {
              const next = !o
              if (next) setAdvisorUnread(false)
              return next
            })
          }}
          onAsk={q => void launchAdvisor(q)}
          onPin={handlePinAdvisorText}
          onClear={() =>
            setAdvisorThreads(prev => ({
              ...prev,
              [demoBoard ? -1 : deck.activeIdx]: []
            }))
          }
        />
      )}

      {!benchMode && !replayInfo && (speech.error || status) && (
        <div className="dock-toast" role="alert">
          <span>{speech.error || status}</span>
          <button type="button" className="dock-toast-x" onClick={() => setStatus('')} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      {!benchMode && showTranscript && (
        <section className="tx-drawer" role="dialog" aria-label="Full transcript">
          <header className="tx-head">
            <span className="tx-title">Full Transcript</span>
            <div className="tx-actions">
              {draft.trim() && (
                <button
                  type="button"
                  className="tx-btn"
                  onClick={() => {
                    void navigator.clipboard?.writeText(draft.trim()).then(() => {
                      setCopiedTranscript(true)
                      window.setTimeout(() => setCopiedTranscript(false), 1400)
                    })
                  }}
                >
                  {copiedTranscript ? 'Copied' : 'Copy'}
                </button>
              )}
              <button type="button" className="tx-btn" onClick={() => setShowTranscript(false)} aria-label="Close">
                ×
              </button>
            </div>
          </header>
          <div className="tx-body">
            {draft.trim() || <span className="tx-empty">No transcript yet.</span>}
          </div>
        </section>
      )}

      {!benchMode && !showTranscript && demoBoard && (replayInfo || inFlightCount > 0) && (
        <div className="live-hud" role="status" aria-live="polite" data-tick={traceTick}>
          <span className="live-hud-badge">
            <span className="live-hud-dot" />
            LIVE
          </span>
          <span className="live-hud-model">{liveTrace?.model || model.replace(/^gemini-/, '')}</span>
          <span className="live-hud-sep">·</span>
          <span className="live-hud-preview">
            {liveTrace
              ? liveTrace.phase === 'running'
                ? `${liveTrace.preview || 'Inferring…'} (${((performance.now() - liveTrace.startedAt) / 1000).toFixed(1)}s)`
                : `${liveTrace.preview || 'Updated'} (${((liveTrace.elapsedMs ?? 0) / 1000).toFixed(1)}s)`
              : 'Listening to live dictation…'}
          </span>
          {replayInfo && <span className="live-hud-hint">Interrupt anytime</span>}
        </div>
      )}

      <div className="dock">
        <div className="dock-main">
          <button
            type="button"
            className={`dock-mic ${speech.isListening || replayInfo ? 'live' : ''}`}
            onClick={() => {
              if (replayInfo) {
                handleStopReplay()
              } else if (speech.isListening) {
                speech.stopListening()
              } else {
                setShowDemos(false)
                setLiveSlate(true)
                speech.startListening()
              }
            }}
            title={
              replayInfo
                ? 'Stop voiced demo replay'
                : speech.isListening
                  ? 'Stop Gemini Live dictation'
                  : 'Start Gemini Live dictation'
            }
          >
            {speech.isListening || replayInfo ? <PauseIcon size={15} /> : <MicIcon size={15} />}
          </button>

          {(speech.isListening || replayInfo) && (
            <div className="dock-level">
              <div
                className={`dock-level-fill ${(replayInfo ? replayLevel > 0.08 : speech.isSpeaking) ? 'speaking' : ''}`}
                style={{ width: `${Math.round((replayInfo ? replayLevel : speech.level) * 100)}%` }}
              />
            </div>
          )}

          <div className="dock-input-wrap">
            <input
              ref={inputRef}
              className="dock-input"
              value={draft}
              onCompositionStart={() => {
                isComposingRef.current = true
              }}
              onCompositionEnd={e => {
                isComposingRef.current = false
                const val = (e.target as HTMLInputElement).value
                setDraft(val)
                scheduleAutoPush(val)
              }}
              onChange={e => {
                if (replayInfo) handleStopReplay()
                const val = e.target.value
                asrBaseDraftRef.current = val
                setDraft(val)
                scheduleAutoPush(val)
              }}
              onKeyDown={e => {
                if (e.key === 'Enter' && !isComposingRef.current) {
                  e.preventDefault()
                  asrBaseDraftRef.current = ''
                  flushDraft(true)
                } else if (e.key === 'Escape') {
                  setDraft('')
                  asrBaseDraftRef.current = ''
                  lastSentDraftRef.current = ''
                  setPendingPush(false)
                }
              }}
              placeholder={benchMode ? 'Type or dictate (auto-pushes)…' : 'Type or dictate…'}
            />
            {pendingPush && <span className="dock-debounce-bar" />}
            {!benchMode && (
              <div className="dock-input-overlay">
                {inFlightCount > 0 ? (
                  <span className="dock-spinner" title="Updating board…">
                    <LoaderIcon size={13} />
                  </span>
                ) : holdingPartial ? (
                  <span className="dock-hold-dot" title="Waiting for rest of phrase…" />
                ) : null}
                {draft.trim().length > 0 && (
                  <button
                    type="button"
                    className={`dock-tx-btn ${showTranscript ? 'active' : ''}`}
                    onClick={() => setShowTranscript(s => !s)}
                    title={showTranscript ? 'Hide full transcript' : 'View full transcript'}
                    aria-label="Toggle full transcript"
                  >
                    ⌃
                  </button>
                )}
              </div>
            )}
          </div>

          {replayInfo && !benchMode && (
            <button type="button" className="dock-stop-replay" onClick={handleStopReplay}>
              Stop
            </button>
          )}
        </div>

        <div className="dock-controls">
          {!benchMode && (
            <>
              <span className="dock-sep dock-sep-lead" />

              <button
                type="button"
                className={`dock-btn dock-demos-btn ${showDemos || (!preset && !hasContent && !replayInfo && !liveSlate && !speech.isListening) ? 'active' : ''}`}
                onClick={() => {
                  if (demoBoardRef.current !== null || replayInfo) {
                    exitDemoMode(true)
                    return
                  }
                  if (!preset && !hasContent) {
                    if (liveSlate || speech.isListening) {
                      if (speech.isListening) speech.stopListening()
                      setLiveSlate(false)
                      setShowDemos(true)
                    }
                    return
                  }
                  setShowDemos(s => !s)
                }}
                title="Demo cases & quick-start guide"
              >
                Demos
              </button>

              <span className="dock-sep" />

              <button
                type="button"
                className="dock-btn"
                disabled={demoBoard !== null || deck.activeIdx === 0}
                onClick={() => {
                  setShowDemos(false)
                  goToCase(deck.activeIdx - 1)
                }}
                title="Previous case (Alt+←)"
              >
                ←
              </button>
              <button
                type="button"
                className={`dock-btn ${showOverview ? 'active' : ''}`}
                onClick={() => {
                  if (demoBoardRef.current !== null) exitDemoMode(false)
                  setShowDemos(false)
                  setShowOverview(s => !s)
                }}
                title="Preview all slides"
              >
                {demoBoard ? 'Demo' : `${deck.activeIdx + 1}/${deck.cases.length}`}
              </button>
              <button
                type="button"
                className="dock-btn"
                onClick={() => {
                  if (demoBoardRef.current !== null) exitDemoMode(false)
                  setShowDemos(false)
                  advanceToNextCase()
                }}
                title="Next / New case (Alt+→)"
              >
                {demoBoard || deck.activeIdx === deck.cases.length - 1 ? '+' : '→'}
              </button>

              <span className="dock-sep" />

              <button type="button" className="dock-btn" disabled={undoStack.length === 0} onClick={handleUndo} title="Undo">
                <UndoIcon size={14} />
              </button>

              <button
                type="button"
                className="dock-btn"
                disabled={!demoBoard && !hasContent && deck.cases.length <= 1}
                onClick={handleClear}
                title={demoBoard ? 'Exit demo' : hasContent ? 'Clear slide' : 'Delete empty slide'}
              >
                <TrashIcon size={14} />
              </button>

              <button
                type="button"
                className={`dock-btn dock-adv-btn ${advisorOpen ? 'active' : ''}`}
                onClick={() => {
                  setAdvisorOpen(o => !o)
                  setAdvisorUnread(false)
                }}
                title="Clinical Advisor (DDx & Guidelines)"
                aria-label="Clinical Advisor"
              >
                {advisorBusy ? (
                  <span className="dock-spinner">
                    <LoaderIcon size={14} />
                  </span>
                ) : (
                  <SparklesIcon size={14} />
                )}
                {advisorUnread && !advisorOpen && <span className="adv-dot" />}
              </button>
            </>
          )}

          <div className="dock-menu-wrap" ref={settingsWrapRef}>
          <button
            type="button"
            className={`dock-btn ${showSettings ? 'active' : ''}`}
            onClick={() => setShowSettings(s => !s)}
            title="Settings (template, model, delay, benchmark, theme)"
            aria-label="Settings"
          >
            <GearIcon size={14} />
          </button>

          {showSettings && (
            <div className="dock-popover" role="dialog" aria-label="Whiteboard settings">
              {!benchMode && (
                <>
                  <label className="dock-pop-row">
                    <span>Template</span>
                    <select
                      className="dock-pop-select"
                      value={board.presetId ?? 'auto'}
                      onChange={e => handlePresetSelect(e.target.value)}
                    >
                      <option value="auto">Auto</option>
                      {PRESET_LIST.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.label.replace(' MDT', '')}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="dock-pop-row">
                    <span>Model</span>
                    <select
                      className="dock-pop-select mono"
                      value={model}
                      onChange={e => setModel(e.target.value)}
                    >
                      {GEMINI_MODELS.map(m => (
                        <option key={m.id} value={m.id}>
                          {m.label.replace('Gemini ', '')}
                        </option>
                      ))}
                    </select>
                  </label>

                  {ehrPatients.length > 0 && (
                    <label className="dock-pop-row">
                      <span>FHIR Chart</span>
                      <select
                        className="dock-pop-select mono"
                        value={board.patientId || ''}
                        onChange={e => {
                          const pid = e.target.value || undefined
                          const match = ehrPatients.find(pt => pt.patientId === pid)
                          setActiveBoard({
                            ...board,
                            patientId: pid,
                            patientDemographics: match?.demo || undefined
                          })
                        }}
                      >
                        <option value="">Auto</option>
                        {ehrPatients.map(pt => (
                          <option key={pt.patientId} value={pt.patientId}>
                            {pt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              )}

              <label className="dock-pop-row">
                <span>Auto-push</span>
                <select
                  className="dock-pop-select mono"
                  value={autoPushMs}
                  onChange={e => setAutoPushMs(Number(e.target.value))}
                >
                  <option value={300}>300ms</option>
                  <option value={350}>350ms</option>
                  <option value={500}>500ms</option>
                  <option value={600}>600ms</option>
                  <option value={800}>800ms</option>
                  <option value={1000}>1.0s</option>
                </select>
              </label>

              <div className="dock-pop-actions">
                <button
                  type="button"
                  className={`dock-pop-btn ${benchMode ? 'active' : ''}`}
                  onClick={() => {
                    setBenchMode(b => !b)
                    setShowSettings(false)
                  }}
                >
                  {benchMode ? 'Exit Bench' : 'Benchmark'}
                </button>
                <button
                  type="button"
                  className="dock-pop-btn"
                  onClick={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))}
                >
                  {theme === 'dark' ? <SunIcon size={13} /> : <MoonIcon size={13} />}
                  <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
                </button>
              </div>
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  )
}
