import { useCallback, useEffect, useRef, useState } from 'react'

const TARGET_SAMPLE_RATE = 16000

function getDefaultWsUrl(): string {
  if (typeof window === 'undefined') return 'ws://127.0.0.1:8789/api/asr/live'
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${window.location.host}/api/asr/live`
}

function downsampleToInt16(input: Float32Array, inputRate: number): Int16Array {
  if (inputRate === TARGET_SAMPLE_RATE) {
    const out = new Int16Array(input.length)
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]))
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff
    }
    return out
  }
  const ratio = inputRate / TARGET_SAMPLE_RATE
  const outLen = Math.max(1, Math.round(input.length / ratio))
  const out = new Int16Array(outLen)
  let offsetResult = 0
  let offsetBuffer = 0
  while (offsetResult < outLen) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio)
    let accum = 0
    let count = 0
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
      accum += input[i]
      count++
    }
    const sample = count > 0 ? Math.max(-1, Math.min(1, accum / count)) : 0
    out[offsetResult] = sample < 0 ? sample * 0x8000 : sample * 0x7fff
    offsetResult++
    offsetBuffer = nextOffsetBuffer
  }
  return out
}

interface UseMedAsrStreamOptions {
  wsUrl?: string
  silenceMs: number
  onPartial: (text: string) => void
  onFinal: (text: string) => void
}

export interface MedAsrStreamState {
  isListening: boolean
  isSpeaking: boolean
  level: number
  error: string | null
  startListening: () => Promise<void>
  stopListening: () => Promise<void>
  flushNow: () => void
}

export function useMedAsrStream({
  wsUrl,
  silenceMs,
  onPartial,
  onFinal
}: UseMedAsrStreamOptions): MedAsrStreamState {
  const resolvedWsUrl = wsUrl || getDefaultWsUrl()
  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [level, setLevel] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const wsRef = useRef<WebSocket | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const ctxRef = useRef<AudioContext | null>(null)
  const procRef = useRef<ScriptProcessorNode | null>(null)
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null)
  const sessionIdRef = useRef(0)
  const activeRef = useRef(false)

  const onPartialRef = useRef(onPartial)
  onPartialRef.current = onPartial
  const onFinalRef = useRef(onFinal)
  onFinalRef.current = onFinal
  const silenceMsRef = useRef(silenceMs)
  silenceMsRef.current = silenceMs

  // Sync silenceMs to server live when changed in dock
  useEffect(() => {
    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'config', silenceMs }))
    }
  }, [silenceMs])

  const cleanup = useCallback(() => {
    // Bump sessionId first so any in-flight startListening(), onaudioprocess,
    // or buffered ws.onmessage callback immediately becomes a no-op.
    sessionIdRef.current += 1
    activeRef.current = false

    if (procRef.current) {
      try {
        procRef.current.onaudioprocess = null
        procRef.current.disconnect()
      } catch {
        // ignore
      }
      procRef.current = null
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.disconnect()
      } catch {
        // ignore
      }
      sourceRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => {
        try {
          t.stop()
        } catch {
          // ignore
        }
      })
      streamRef.current = null
    }
    if (wsRef.current) {
      const ws = wsRef.current
      wsRef.current = null
      try {
        ws.onopen = null
        ws.onmessage = null
        ws.onerror = null
        ws.onclose = null
        ws.close()
      } catch {
        // ignore
      }
    }
    setIsListening(false)
    setIsSpeaking(false)
    setLevel(0)
  }, [])

  const startListening = useCallback(async () => {
    if (activeRef.current || wsRef.current) return
    setError(null)

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Mic unsupported')
      return
    }

    activeRef.current = true
    setIsListening(true)
    const mySession = ++sessionIdRef.current
    let localWs: WebSocket | null = null
    let localStream: MediaStream | null = null

    const abortLocal = () => {
      if (localStream) {
        localStream.getTracks().forEach(t => {
          try {
            t.stop()
          } catch {
            // ignore
          }
        })
        localStream = null
      }
      if (localWs) {
        try {
          localWs.onopen = null
          localWs.onmessage = null
          localWs.onerror = null
          localWs.onclose = null
          localWs.close()
        } catch {
          // ignore
        }
        localWs = null
      }
    }

    try {
      const connectUrl = `${resolvedWsUrl}${resolvedWsUrl.includes('?') ? '&' : '?'}silenceMs=${encodeURIComponent(String(silenceMsRef.current))}`
      const ws = await new Promise<WebSocket>((resolve, reject) => {
        const socket = new WebSocket(connectUrl)
        localWs = socket
        const timer = window.setTimeout(() => {
          socket.close()
          reject(new Error('Live ASR offline'))
        }, 5000)
        socket.onopen = () => {
          window.clearTimeout(timer)
          resolve(socket)
        }
        socket.onerror = () => {
          window.clearTimeout(timer)
          reject(new Error('Live ASR offline'))
        }
      })

      if (sessionIdRef.current !== mySession) {
        abortLocal()
        return
      }

      wsRef.current = ws
      ws.send(JSON.stringify({ type: 'config', silenceMs: silenceMsRef.current }))
      ws.onmessage = event => {
        if (sessionIdRef.current !== mySession) return
        try {
          const data = JSON.parse(String(event.data || '{}'))
          if (data.type === 'partial' && typeof data.text === 'string') {
            onPartialRef.current(data.text)
          } else if (data.type === 'final' && typeof data.text === 'string') {
            onFinalRef.current(data.text)
          } else if (data.type === 'vad' && typeof data.speaking === 'boolean') {
            setIsSpeaking(data.speaking)
          } else if (data.type === 'error' && typeof data.message === 'string') {
            setError(data.message)
          }
        } catch {
          // ignore
        }
      }
      ws.onclose = () => {
        if (sessionIdRef.current === mySession && wsRef.current === ws) {
          cleanup()
        }
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      })
      localStream = stream

      if (sessionIdRef.current !== mySession) {
        abortLocal()
        return
      }

      const Ctx = window.AudioContext || (window as any).webkitAudioContext
      const ctx = ctxRef.current || new Ctx()
      ctxRef.current = ctx
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {})
      }

      if (sessionIdRef.current !== mySession) {
        abortLocal()
        return
      }

      const source = ctx.createMediaStreamSource(stream)
      const processor = ctx.createScriptProcessor(4096, 1, 1)

      processor.onaudioprocess = e => {
        if (sessionIdRef.current !== mySession) return
        const input = e.inputBuffer.getChannelData(0)
        let sumSq = 0
        for (let i = 0; i < input.length; i++) sumSq += input[i] * input[i]
        const rms = Math.sqrt(sumSq / input.length)
        setLevel(Math.min(1, rms * 8))
        setIsSpeaking(rms >= 0.015)

        if (ws.readyState === WebSocket.OPEN) {
          const int16 = downsampleToInt16(input, ctx.sampleRate)
          ws.send(int16.buffer)
        }
      }

      source.connect(processor)
      processor.connect(ctx.destination)

      streamRef.current = stream
      sourceRef.current = source
      procRef.current = processor
      setIsListening(true)
    } catch (err) {
      abortLocal()
      if (sessionIdRef.current === mySession) {
        cleanup()
        setError(err instanceof Error ? err.message : 'Live ASR error')
      }
    }
  }, [cleanup, resolvedWsUrl])

  const stopListening = useCallback(async () => {
    cleanup()
  }, [cleanup])

  const flushNow = useCallback(() => {
    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'flush' }))
    }
  }, [])

  useEffect(() => cleanup, [cleanup])

  return {
    isListening,
    isSpeaking,
    level,
    error,
    startListening,
    stopListening,
    flushNow
  }
}
