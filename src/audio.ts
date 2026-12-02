/**
 * PCM segment pipeline for dictation audio.
 *
 * Each take is recorded as an independent MediaRecorder segment, decoded to
 * an AudioBuffer, and the session is rendered to a single mono WAV. This
 * avoids concatenating raw webm chunks across pause/resume, which produces
 * blobs with broken timelines and unreliable durations, and it makes
 * overwrite-from-position a simple buffer truncation.
 *
 * 16 kHz mono is plenty for speech models and keeps payloads ~5x smaller
 * than the AudioContext's native rate.
 */
export const WAV_SAMPLE_RATE = 16000

export function segmentsDuration(segments: AudioBuffer[]): number {
  return segments.reduce((sum, b) => sum + b.duration, 0)
}

function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const samples = buffer.getChannelData(0)
  const dataSize = samples.length * 2
  const ab = new ArrayBuffer(44 + dataSize)
  const view = new DataView(ab)

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i))
  }

  writeAscii(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeAscii(8, 'WAVE')
  writeAscii(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, buffer.sampleRate, true)
  view.setUint32(28, buffer.sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeAscii(36, 'data')
  view.setUint32(40, dataSize, true)

  let offset = 44
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }

  return new Blob([ab], { type: 'audio/wav' })
}

/** Mix all segments back-to-back into one mono buffer at the given rate. */
async function renderSegmentsToBuffer(
  segments: AudioBuffer[],
  sampleRate: number
): Promise<AudioBuffer | null> {
  if (segments.length === 0) return null
  const totalDuration = segmentsDuration(segments)
  const length = Math.max(1, Math.ceil(totalDuration * sampleRate))
  const offline = new OfflineAudioContext(1, length, sampleRate)
  let at = 0
  for (const buffer of segments) {
    const source = offline.createBufferSource()
    source.buffer = buffer
    source.connect(offline.destination)
    source.start(at)
    at += buffer.duration
  }
  return offline.startRendering()
}

/** Render all segments back-to-back into one 16 kHz mono WAV blob. */
export async function renderSegmentsToWav(
  segments: AudioBuffer[]
): Promise<{ blob: Blob; duration: number } | null> {
  const rendered = await renderSegmentsToBuffer(segments, WAV_SAMPLE_RATE)
  if (!rendered) return null
  return { blob: audioBufferToWavBlob(rendered), duration: rendered.duration }
}

/**
 * Encode the session as 48 kHz mono opus in WebM — the same format the app
 * historically sent and ~8x smaller than the WAV (≈240 KB/min at 32 kbps).
 * Runs once at send time via WebCodecs (far faster than realtime); returns
 * null when AudioEncoder is unavailable so callers fall back to the WAV.
 */
export async function encodeSegmentsToOpusWebm(
  segments: AudioBuffer[],
  bitrate = 32000
): Promise<Blob | null> {
  if (segments.length === 0) return null
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return null

  // Opus decoders operate on a 48 kHz timeline; encoding at 48 kHz keeps the
  // WebM compatible with every demuxer (matches MediaRecorder output).
  const sampleRate = 48000
  const config: AudioEncoderConfig = { codec: 'opus', sampleRate, numberOfChannels: 1, bitrate }
  const support = await AudioEncoder.isConfigSupported(config).catch(() => null)
  if (!support?.supported) return null

  const rendered = await renderSegmentsToBuffer(segments, sampleRate)
  if (!rendered) return null

  const { Muxer, ArrayBufferTarget } = await import('webm-muxer')
  const target = new ArrayBufferTarget()
  const muxer = new Muxer({
    target,
    audio: { codec: 'A_OPUS', sampleRate, numberOfChannels: 1 }
  })

  return new Promise<Blob | null>((resolve, reject) => {
    const encoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta ?? {}),
      error: err => reject(err)
    })
    encoder.configure(config)

    const samples = rendered.getChannelData(0)
    const frameSize = sampleRate // feed in 1 s slices; the encoder reframes internally
    for (let offset = 0; offset < samples.length; offset += frameSize) {
      const frames = Math.min(frameSize, samples.length - offset)
      const data = new AudioData({
        format: 'f32-planar',
        sampleRate,
        numberOfFrames: frames,
        numberOfChannels: 1,
        timestamp: Math.round((offset / sampleRate) * 1e6),
        data: samples.subarray(offset, offset + frames)
      })
      encoder.encode(data)
      data.close()
    }

    encoder
      .flush()
      .then(() => {
        encoder.close()
        muxer.finalize()
        resolve(new Blob([target.buffer], { type: 'audio/webm' }))
      })
      .catch(reject)
  })
}

/** Keep only the first `cutSeconds` of the session, dropping the rest. */
export function truncateSegments(
  segments: AudioBuffer[],
  cutSeconds: number,
  ctx: BaseAudioContext
): AudioBuffer[] {
  const out: AudioBuffer[] = []
  let acc = 0
  for (const buffer of segments) {
    if (cutSeconds <= acc + 1e-3) break
    if (cutSeconds >= acc + buffer.duration) {
      out.push(buffer)
      acc += buffer.duration
      continue
    }
    const keepFrames = Math.max(1, Math.floor((cutSeconds - acc) * buffer.sampleRate))
    const partial = ctx.createBuffer(buffer.numberOfChannels, keepFrames, buffer.sampleRate)
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      partial.copyToChannel(buffer.getChannelData(ch).subarray(0, keepFrames), ch)
    }
    out.push(partial)
    break
  }
  return out
}
