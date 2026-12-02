import { EndSensitivity, GoogleGenAI, Modality } from '@google/genai'
import { WebSocketServer } from 'ws'

const TRANSCRIBE_LIVE_MODEL = process.env.GEMINI_TRANSCRIBE_LIVE_MODEL || 'gemini-3.5-transcribe-live'
const TRANSCRIBE_SYSTEM_INSTRUCTION =
  process.env.GEMINI_TRANSCRIBE_SYSTEM_INSTRUCTION ||
  [
    'Transcribe live multilingual (including code-switched) radiology readout and MDT conference dictation verbatim.',
    'Keep spoken text in its original language and script, preserving English medical and radiology terminology.',
    'Omit standalone filler sounds/words (um, uh, ah, hm) when they carry no clinical meaning.',
    'Use accurate radiology and subspecialty terminology and abbreviations:',
    'perihilar cholangiocarcinoma, Klatskin, Bismuth-Corlette (I, II, IIIa, IIIb, IV), RPD, RAD, LHD, RHD, CHD, CBD, MPD, MPV, SMV, RHA, LHA, PHA, CHA, SMA, CA, IVC,',
    'PDAC, HCC, ICC, LI-RADS, hematogenous, hepatoduodenal, portocaval, retroperitoneal, FRL, PTBD, ENBD, PPPD, Whipple, LAR, TACE, TARE, RFA, CCRT, FOLFIRINOX,',
    'ACL, PCL, MCL, LCL, Knosp, prolactinoma, Goutallier, supraspinatus, subscapularis, infraspinatus.',
    'Do not answer questions or add commentary—output only the spoken transcript.'
  ].join(' ')

export function attachLiveTranscribeWs(httpServer) {
  const wss = new WebSocketServer({ noServer: true })

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
      if (url.pathname !== '/api/asr/live') {
        socket.destroy()
        return
      }
      wss.handleUpgrade(req, socket, head, ws => {
        wss.emit('connection', ws, req)
      })
    } catch {
      socket.destroy()
    }
  })

  wss.on('connection', async (clientWs, req) => {
    const reqUrl = new URL(req?.url || '/api/asr/live', `http://${req?.headers?.host || 'localhost'}`)
    const rawSilence = Number(reqUrl.searchParams.get('silenceMs'))
    const silenceDurationMs = Number.isFinite(rawSilence) ? Math.max(200, Math.min(2000, Math.round(rawSilence))) : 500

    const apiKey =
      process.env.GEMINI_API_KEY ||
      process.env.VITE_GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      ''

    if (!apiKey) {
      try {
        clientWs.send(JSON.stringify({ type: 'error', message: 'GEMINI_API_KEY not configured on server' }))
      } catch {}
      clientWs.close()
      return
    }

    let session = null
    let closed = false
    const pendingAudio = []

    const safeSend = obj => {
      if (clientWs.readyState === 1) {
        try {
          clientWs.send(JSON.stringify(obj))
        } catch {}
      }
    }

    clientWs.on('message', (data, isBinary) => {
      if (closed) return
      if (!isBinary) {
        try {
          const cmd = JSON.parse(data.toString('utf8'))
          if (cmd?.type === 'flush' && session) {
            session.sendRealtimeInput({ audioStreamEnd: true })
          }
        } catch {}
        return
      }
      const buf = Buffer.isBuffer(data) ? data : Buffer.from(data)
      if (!buf.length) return
      if (!session) {
        if (pendingAudio.length < 25) pendingAudio.push(buf)
        return
      }
      try {
        session.sendRealtimeInput({
          audio: {
            data: buf.toString('base64'),
            mimeType: 'audio/pcm;rate=16000'
          }
        })
      } catch {}
    })

    clientWs.on('close', () => {
      closed = true
      if (session) {
        try {
          session.close()
        } catch {}
        session = null
      }
    })

    try {
      const ai = new GoogleGenAI({ apiKey })
      session = await ai.live.connect({
        model: TRANSCRIBE_LIVE_MODEL,
        config: {
          responseModalities: [Modality.TEXT],
          systemInstruction: TRANSCRIBE_SYSTEM_INSTRUCTION,
          realtimeInputConfig: {
            automaticActivityDetection: {
              endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
              silenceDurationMs
            }
          }
        },
        callbacks: {
          onopen: () => {
            console.log(`[asr-live] Connected to ${TRANSCRIBE_LIVE_MODEL} (silenceMs=${silenceDurationMs})`)
          },
          onmessage: msg => {
            const sc = msg?.serverContent
            const interim = sc?.interimInputTranscription?.text
            if (typeof interim === 'string' && interim.trim()) {
              safeSend({ type: 'partial', text: interim.trim() })
            }
            const finalText = sc?.inputTranscription?.text
            if (typeof finalText === 'string' && finalText.trim()) {
              safeSend({ type: 'final', text: finalText.trim() })
            }
            const va = msg?.voiceActivity?.type
            if (va === 'ACTIVITY_START') safeSend({ type: 'vad', speaking: true })
            else if (va === 'ACTIVITY_END') safeSend({ type: 'vad', speaking: false })
          },
          onerror: err => {
            console.error('[asr-live] Gemini Live error:', err?.message || err)
            safeSend({ type: 'error', message: err?.message || 'Gemini Live ASR error' })
          },
          onclose: ev => {
            if (!closed) {
              console.log(`[asr-live] Session closed (${ev?.code || ''} ${ev?.reason || ''})`)
              try {
                clientWs.close()
              } catch {}
            }
          }
        }
      })

      if (closed) {
        session.close()
        session = null
        return
      }

      safeSend({ type: 'ready', model: TRANSCRIBE_LIVE_MODEL })

      for (const buf of pendingAudio.splice(0)) {
        session.sendRealtimeInput({
          audio: {
            data: buf.toString('base64'),
            mimeType: 'audio/pcm;rate=16000'
          }
        })
      }
    } catch (err) {
      console.error('[asr-live] Failed to connect:', err)
      safeSend({ type: 'error', message: err instanceof Error ? err.message : 'Failed to connect to Gemini Live' })
      try {
        clientWs.close()
      } catch {}
    }
  })
}
