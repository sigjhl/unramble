import { useCallback, useEffect, useRef, useState } from 'react'

interface SpeechRecognitionEventLike {
  resultIndex: number
  results: {
    length: number
    [index: number]: {
      isFinal: boolean
      0: { transcript: string }
    }
  }
}

interface SpeechRecognitionLike {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((e: SpeechRecognitionEventLike) => void) | null
  onerror: ((e: { error?: string }) => void) | null
  onend: (() => void) | null
  onspeechstart: (() => void) | null
  onspeechend: (() => void) | null
  start: () => void
  stop: () => void
}

interface UseWebSpeechOptions {
  lang?: string
  onPartial: (text: string) => void
  onFinal: (text: string) => void
}

export interface WebSpeechState {
  isListening: boolean
  isSpeaking: boolean
  error: string | null
  startListening: () => void
  stopListening: () => void
}

export function useWebSpeech({
  lang = 'en-US',
  onPartial,
  onFinal
}: UseWebSpeechOptions): WebSpeechState {
  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const recRef = useRef<SpeechRecognitionLike | null>(null)
  const wantListeningRef = useRef(false)
  const onPartialRef = useRef(onPartial)
  onPartialRef.current = onPartial
  const onFinalRef = useRef(onFinal)
  onFinalRef.current = onFinal
  const langRef = useRef(lang)
  langRef.current = lang

  const stopListening = useCallback(() => {
    wantListeningRef.current = false
    setIsListening(false)
    setIsSpeaking(false)
    const rec = recRef.current
    recRef.current = null
    if (rec) {
      rec.onend = null
      rec.onresult = null
      rec.onerror = null
      try {
        rec.stop()
      } catch {
        // ignore
      }
    }
  }, [])

  const startListening = useCallback(() => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike
      webkitSpeechRecognition?: new () => SpeechRecognitionLike
    }
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!Ctor) {
      setError('SpeechRecognition unsupported (use Chrome)')
      return
    }

    setError(null)
    wantListeningRef.current = true

    const launch = () => {
      if (!wantListeningRef.current) return
      const rec = new Ctor()
      rec.continuous = true
      rec.interimResults = true
      rec.lang = langRef.current

      rec.onspeechstart = () => setIsSpeaking(true)
      rec.onspeechend = () => setIsSpeaking(false)

      rec.onresult = event => {
        setIsSpeaking(true)
        let finalChunk = ''
        let interimChunk = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i]
          const transcript = res[0]?.transcript || ''
          if (res.isFinal) {
            finalChunk += transcript
          } else {
            interimChunk += transcript
          }
        }
        if (finalChunk.trim()) {
          onFinalRef.current(finalChunk.trim())
        }
        if (interimChunk.trim()) {
          onPartialRef.current(interimChunk.trim())
        }
      }

      rec.onerror = e => {
        const code = e?.error || ''
        if (code === 'no-speech' || code === 'aborted') return
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setError('Mic permission denied')
          wantListeningRef.current = false
          setIsListening(false)
          setIsSpeaking(false)
          return
        }
        setError(code || 'Speech error')
      }

      rec.onend = () => {
        setIsSpeaking(false)
        // Chrome automatically ends continuous sessions after pauses; seamlessly restart while armed.
        if (wantListeningRef.current) {
          window.setTimeout(() => {
            if (wantListeningRef.current) launch()
          }, 120)
        } else {
          setIsListening(false)
        }
      }

      recRef.current = rec
      try {
        rec.start()
        setIsListening(true)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Mic start failed')
        wantListeningRef.current = false
        setIsListening(false)
      }
    }

    launch()
  }, [])

  useEffect(() => stopListening, [stopListening])

  return {
    isListening,
    isSpeaking,
    error,
    startListening,
    stopListening
  }
}
