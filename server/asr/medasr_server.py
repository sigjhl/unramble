#!/usr/bin/env python3
"""
Local WebSocket streaming ASR wrapper for Google MedASR (sherpa-onnx INT8).
Streams 16 kHz mono Int16 PCM from the browser, emits live partial transcripts
every ~350 ms (~30 ms decode time on Apple Silicon), and finalizes on short pauses.
"""

import asyncio
import json
import os
import re
import time
from pathlib import Path

import numpy as np
import sherpa_onnx
import websockets

PORT = int(os.environ.get("MEDASR_PORT", "8790"))
SAMPLE_RATE = 16000
BASE_DIR = Path(__file__).resolve().parent
MODEL_DIR = Path(
    os.environ.get(
        "MEDASR_MODEL_DIR",
        str(BASE_DIR / "models" / "sherpa-onnx-medasr-ctc-en-int8-2025-12-25"),
    )
)

PUNCT_MAP = {
    "{period}": ".",
    "{comma}": ",",
    "{colon}": ":",
    "{semicolon}": ";",
    "{question mark}": "?",
    "{exclamation point}": "!",
    "{exclamation mark}": "!",
    "{hyphen}": "-",
    "{dash}": " - ",
    "{slash}": "/",
    "{open paren}": "(",
    "{close paren}": ")",
    "{new line}": " ",
    "{new paragraph}": " ",
}


def clean_medasr_text(raw: str) -> str:
    text = raw or ""
    for token, rep in PUNCT_MAP.items():
        text = text.replace(token, rep)
    # Remove any remaining {brace} meta tokens
    text = re.sub(r"\{[^}]+\}", " ", text)
    # Remove bracketed section markers like [FINDINGS] if emitted verbatim
    text = re.sub(r"\[([A-Z\s]+)\]", r"\1:", text)
    # Tighten whitespace around punctuation
    text = re.sub(r"\s+([.,:;?!])", r"\1", text)
    text = re.sub(r"\(\s+", "(", text)
    text = re.sub(r"\s+\)", ")", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def load_recognizer() -> sherpa_onnx.OfflineRecognizer:
    model_path = MODEL_DIR / "model.int8.onnx"
    tokens_path = MODEL_DIR / "tokens.txt"
    if not model_path.exists() or not tokens_path.exists():
        raise FileNotFoundError(f"MedASR model files not found in {MODEL_DIR}")
    t0 = time.perf_counter()
    rec = sherpa_onnx.OfflineRecognizer.from_medasr_ctc(
        model=str(model_path),
        tokens=str(tokens_path),
        num_threads=int(os.environ.get("MEDASR_THREADS", "4")),
    )
    print(f"[medasr] Loaded {model_path.name} in {(time.perf_counter() - t0)*1000:.0f}ms", flush=True)
    return rec


RECOGNIZER = load_recognizer()


def decode_pcm(samples: np.ndarray) -> tuple[str, float]:
    t0 = time.perf_counter()
    stream = RECOGNIZER.create_stream()
    stream.accept_waveform(SAMPLE_RATE, samples)
    RECOGNIZER.decode_stream(stream)
    ms = (time.perf_counter() - t0) * 1000.0
    return clean_medasr_text(stream.result.text), ms


async def handle_client(ws):
    print("[medasr] Client connected", flush=True)
    buf = np.zeros(0, dtype=np.float32)
    speech_active = False
    last_speech_ts = 0.0
    last_partial_ts = 0.0
    last_partial_text = ""

    vad_rms = 0.015
    partial_interval_s = 0.35
    silence_finalize_s = 0.75
    max_utterance_s = 18.0
    pre_roll_samples = int(SAMPLE_RATE * 0.4)

    async def emit_final():
        nonlocal buf, speech_active, last_partial_text
        if buf.size >= int(SAMPLE_RATE * 0.25) and speech_active:
            text, ms = await asyncio.to_thread(decode_pcm, buf)
            if text:
                await ws.send(json.dumps({"type": "final", "text": text, "decodeMs": round(ms)}))
        buf = np.zeros(0, dtype=np.float32)
        speech_active = False
        last_partial_text = ""

    try:
        async for msg in ws:
            if isinstance(msg, str):
                try:
                    cmd = json.loads(msg)
                except Exception:
                    continue
                if cmd.get("type") == "flush":
                    await emit_final()
                elif cmd.get("type") == "config":
                    if isinstance(cmd.get("silenceMs"), (int, float)):
                        silence_finalize_s = max(0.35, min(3.0, cmd["silenceMs"] / 1000.0))
                continue

            if not isinstance(msg, (bytes, bytearray)) or len(msg) < 2:
                continue

            chunk = np.frombuffer(msg, dtype=np.int16).astype(np.float32) / 32768.0
            rms = float(np.sqrt(np.mean(chunk * chunk))) if chunk.size else 0.0
            now = time.monotonic()

            if rms >= vad_rms:
                if not speech_active:
                    speech_active = True
                    last_partial_ts = now
                last_speech_ts = now
                buf = np.concatenate((buf, chunk))
            elif speech_active:
                buf = np.concatenate((buf, chunk))
                # Finalize once trailing silence exceeds threshold
                if now - last_speech_ts >= silence_finalize_s:
                    await emit_final()
                    continue
            else:
                # Keep a short 400ms pre-roll ring buffer so onset syllables are never clipped
                buf = np.concatenate((buf, chunk))
                if buf.size > pre_roll_samples:
                    buf = buf[-pre_roll_samples:]
                continue

            # Force finalize if continuous speech hits max_utterance_s
            if buf.size >= int(SAMPLE_RATE * max_utterance_s):
                await emit_final()
                continue

            # Emit live partial transcript every ~350ms
            if speech_active and (now - last_partial_ts >= partial_interval_s) and buf.size >= int(SAMPLE_RATE * 0.35):
                last_partial_ts = now
                text, ms = await asyncio.to_thread(decode_pcm, buf)
                if text and text != last_partial_text:
                    last_partial_text = text
                    await ws.send(json.dumps({"type": "partial", "text": text, "decodeMs": round(ms)}))
    except websockets.exceptions.ConnectionClosed:
        pass
    finally:
        print("[medasr] Client disconnected", flush=True)


async def main():
    async with websockets.serve(handle_client, "127.0.0.1", PORT, max_size=2 * 1024 * 1024):
        print(f"[medasr] Streaming WebSocket server listening on ws://127.0.0.1:{PORT}", flush=True)
        await asyncio.Future()


if __name__ == "__main__":
    asyncio.run(main())
