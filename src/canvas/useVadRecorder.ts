import { useCallback, useEffect, useRef, useState } from 'react'
import { encodeSegmentsToOpusWebm, renderSegmentsToWav } from '../audio'

export interface VadChunk {
  blob: Blob
  mimeType: string
  durationSec: number
  /** Decoded PCM buffer of this chunk (used for concatenating incomplete utterances). */
  audioBuffer?: AudioBuffer
}

export async function encodeAudioBuffers(
  buffers: AudioBuffer[]
): Promise<{ blob: Blob; mimeType: string; durationSec: number } | null> {
  if (!buffers.length) return null
  const totalDuration = buffers.reduce((sum, b) => sum + b.duration, 0)
  const opus = await encodeSegmentsToOpusWebm(buffers).catch(() => null)
  if (opus && opus.size > 0) {
    return { blob: opus, mimeType: 'audio/webm', durationSec: totalDuration }
  }
  const wav = await renderSegmentsToWav(buffers)
  if (wav) {
    return { blob: wav.blob, mimeType: 'audio/wav', durationSec: wav.duration }
  }
  return null
}

interface UseVadRecorderOptions {
  silenceBufferMs: number
  vadThreshold?: number
  minSpeechMs?: number
  maxChunkMs?: number
  overlapSeconds?: number
  onChunkReady: (chunk: VadChunk) => void
}

export interface VadRecorderState {
  isListening: boolean
  isSpeaking: boolean
  hasBufferedSpeech: boolean
  level: number
  silenceProgress: number
  silenceRemainingMs: number
  error: string | null
  startListening: () => Promise<void>
  stopListening: (flushPending?: boolean) => Promise<void>
  flushNow: () => Promise<void>
}

function sliceTail(buffer: AudioBuffer, tailSec: number, ctx: AudioContext): AudioBuffer | null {
  if (!buffer || tailSec <= 0 || buffer.duration <= 0.15) return null
  const frames = Math.min(buffer.length, Math.floor(tailSec * buffer.sampleRate))
  if (frames <= 0) return null
  const start = buffer.length - frames
  const out = ctx.createBuffer(buffer.numberOfChannels, frames, buffer.sampleRate)
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    out.copyToChannel(buffer.getChannelData(ch).subarray(start), ch)
  }
  return out
}

export function useVadRecorder({
  silenceBufferMs,
  vadThreshold = 0.02,
  minSpeechMs = 280,
  maxChunkMs = 10000,
  overlapSeconds = 0.6,
  onChunkReady
}: UseVadRecorderOptions): VadRecorderState {
  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [hasBufferedSpeech, setHasBufferedSpeech] = useState(false)
  const [level, setLevel] = useState(0)
  const [silenceProgress, setSilenceProgress] = useState(0)
  const [silenceRemainingMs, setSilenceRemainingMs] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const streamRef = useRef<MediaStream | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const rafRef = useRef<number | null>(null)

  const activeRef = useRef(false)
  const flushingRef = useRef(false)
  const segmentStartedAtRef = useRef(0)
  const speechDetectedRef = useRef(false)
  const speechAccumMsRef = useRef(0)
  const lastSpeechAtRef = useRef(0)
  const lastFrameAtRef = useRef(0)
  const prevTailRef = useRef<{ buffer: AudioBuffer; capturedAt: number } | null>(null)

  const silenceBufferMsRef = useRef(silenceBufferMs)
  silenceBufferMsRef.current = silenceBufferMs
  const vadThresholdRef = useRef(vadThreshold)
  vadThresholdRef.current = vadThreshold
  const onChunkReadyRef = useRef(onChunkReady)
  onChunkReadyRef.current = onChunkReady

  const encodeAndEmit = useCallback(
    async (rawBlob: Blob, keepOverlapTail: boolean) => {
      try {
        const ctx = audioCtxRef.current || new (window.AudioContext || (window as any).webkitAudioContext)()
        audioCtxRef.current = ctx
        const decoded = await ctx.decodeAudioData(await rawBlob.arrayBuffer())
        if (decoded.duration < 0.2) return

        const segments: AudioBuffer[] = []
        const prev = prevTailRef.current
        if (prev && performance.now() - prev.capturedAt < 4000) {
          segments.push(prev.buffer)
        }
        segments.push(decoded)

        if (keepOverlapTail) {
          const tail = sliceTail(decoded, overlapSeconds, ctx)
          prevTailRef.current = tail ? { buffer: tail, capturedAt: performance.now() } : null
        } else {
          prevTailRef.current = null
        }

        const encoded = await encodeAudioBuffers(segments)
        if (encoded) {
          onChunkReadyRef.current({
            ...encoded,
            audioBuffer: decoded
          })
        }
      } catch (err) {
        console.warn('VAD audio decode/encode failed, sending raw blob', err)
        onChunkReadyRef.current({
          blob: rawBlob,
          mimeType: rawBlob.type || 'audio/webm',
          durationSec: 0
        })
      }
    },
    [overlapSeconds]
  )

  const startFreshRecorder = useCallback((stream: MediaStream) => {
    const recorder = new MediaRecorder(stream)
    chunksRef.current = []
    recorder.addEventListener('dataavailable', (e: BlobEvent) => {
      if (e.data && e.data.size > 0) {
        chunksRef.current.push(e.data)
      }
    })
    recorder.start(200)
    recorderRef.current = recorder
    segmentStartedAtRef.current = performance.now()
    speechDetectedRef.current = false
    speechAccumMsRef.current = 0
    lastSpeechAtRef.current = 0
    setHasBufferedSpeech(false)
    setSilenceProgress(0)
    setSilenceRemainingMs(0)
  }, [])

  const stopCurrentRecorder = useCallback(async (): Promise<Blob | null> => {
    const rec = recorderRef.current
    if (!rec) return null
    recorderRef.current = null
    const mimeType = rec.mimeType || 'audio/webm'
    return new Promise<Blob | null>(resolve => {
      const finish = () => {
        const parts = chunksRef.current
        chunksRef.current = []
        resolve(parts.length > 0 ? new Blob(parts, { type: mimeType }) : null)
      }
      if (rec.state !== 'inactive') {
        rec.addEventListener('stop', finish, { once: true })
        rec.stop()
      } else {
        finish()
      }
    })
  }, [])

  const rotateAndEmit = useCallback(
    async (emit: boolean, restartAfter: boolean, keepOverlapTail = true) => {
      if (flushingRef.current) return
      flushingRef.current = true
      try {
        const hadSpeech = speechDetectedRef.current && speechAccumMsRef.current >= minSpeechMs
        const blob = await stopCurrentRecorder()
        if (restartAfter && activeRef.current && streamRef.current) {
          startFreshRecorder(streamRef.current)
        } else {
          speechDetectedRef.current = false
          speechAccumMsRef.current = 0
          setHasBufferedSpeech(false)
          setSilenceProgress(0)
          setSilenceRemainingMs(0)
        }
        if (emit && hadSpeech && blob && blob.size > 0) {
          void encodeAndEmit(blob, keepOverlapTail)
        }
      } finally {
        flushingRef.current = false
      }
    },
    [encodeAndEmit, minSpeechMs, startFreshRecorder, stopCurrentRecorder]
  )

  const tick = useCallback(() => {
    if (!activeRef.current || !analyserRef.current) return

    const analyser = analyserRef.current
    const data = new Float32Array(analyser.fftSize)
    analyser.getFloatTimeDomainData(data)

    let sumSq = 0
    for (let i = 0; i < data.length; i++) {
      sumSq += data[i] * data[i]
    }
    const rms = Math.sqrt(sumSq / data.length)
    setLevel(Math.min(1, rms * 8))

    const now = performance.now()
    const dt = lastFrameAtRef.current ? Math.min(100, now - lastFrameAtRef.current) : 16
    lastFrameAtRef.current = now

    const speakingNow = rms >= vadThresholdRef.current
    setIsSpeaking(speakingNow)

    if (speakingNow) {
      speechAccumMsRef.current += dt
      lastSpeechAtRef.current = now
      if (!speechDetectedRef.current && speechAccumMsRef.current >= 100) {
        speechDetectedRef.current = true
        setHasBufferedSpeech(true)
      }
      setSilenceProgress(0)
      setSilenceRemainingMs(0)
    } else if (speechDetectedRef.current) {
      const silentFor = now - lastSpeechAtRef.current
      const buf = Math.max(500, silenceBufferMsRef.current)
      setSilenceProgress(Math.min(1, silentFor / buf))
      setSilenceRemainingMs(Math.max(0, Math.ceil(buf - silentFor)))

      if (silentFor >= buf && !flushingRef.current) {
        void rotateAndEmit(true, true, true)
      }
    } else {
      if (now - segmentStartedAtRef.current > 8000 && !flushingRef.current) {
        prevTailRef.current = null
        void rotateAndEmit(false, true, false)
      }
    }

    if (speechDetectedRef.current && now - segmentStartedAtRef.current > maxChunkMs && !flushingRef.current) {
      void rotateAndEmit(true, true, true)
    }

    rafRef.current = requestAnimationFrame(tick)
  }, [maxChunkMs, rotateAndEmit])

  const startListening = useCallback(async () => {
    if (activeRef.current) return
    setError(null)
    if (!navigator.mediaDevices || typeof MediaRecorder === 'undefined') {
      setError('Mic unsupported')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      })
      const Ctx = window.AudioContext || (window as any).webkitAudioContext
      const ctx = audioCtxRef.current || new Ctx()
      audioCtxRef.current = ctx
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {})
      }

      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 1024
      source.connect(analyser)

      streamRef.current = stream
      analyserRef.current = analyser
      activeRef.current = true
      prevTailRef.current = null
      lastFrameAtRef.current = performance.now()

      startFreshRecorder(stream)
      setIsListening(true)
      rafRef.current = requestAnimationFrame(tick)
    } catch (err) {
      console.error('VAD mic error:', err)
      setError('Mic permission denied')
    }
  }, [startFreshRecorder, tick])

  const stopListening = useCallback(
    async (flushPending = true) => {
      if (!activeRef.current) return
      activeRef.current = false
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
      setIsListening(false)
      setIsSpeaking(false)
      setLevel(0)

      await rotateAndEmit(flushPending, false, false)

      streamRef.current?.getTracks().forEach(t => t.stop())
      streamRef.current = null
      analyserRef.current = null
      prevTailRef.current = null
    },
    [rotateAndEmit]
  )

  const flushNow = useCallback(async () => {
    if (!activeRef.current || !speechDetectedRef.current) return
    speechAccumMsRef.current = Math.max(speechAccumMsRef.current, minSpeechMs)
    await rotateAndEmit(true, true, true)
  }, [minSpeechMs, rotateAndEmit])

  useEffect(() => {
    return () => {
      activeRef.current = false
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
      streamRef.current?.getTracks().forEach(t => t.stop())
    }
  }, [])

  return {
    isListening,
    isSpeaking,
    hasBufferedSpeech,
    level,
    silenceProgress,
    silenceRemainingMs,
    error,
    startListening,
    stopListening,
    flushNow
  }
}
