# Unramble

> Ramble, backtrack, and contradict yourself out loud — Unramble turns messy thinking into a live structured board for readouts and tumor boards.

Built by **PRAGMA** for the **RSNA 2026 Vibe Coding Hackathon**.

## Features

- **Voice-First Live Structuring**: Stream real-time dictation (Gemini Live ASR, multilingual & code-switching) or type freely while scrolling images; handles mid-sentence hesitations, backtracks, and self-corrections.
- **Automatic Subspecialty Schemas**: Auto-selects structured boards for **Extrahepatic Bile Duct** (with live parametric Bismuth-Corlette biliary schematic), **PDAC** (NCCN resectability), **Rectal MRI** (T/N/CRM/EMVI), **Liver / LI-RADS**, **Knee MRI**, **Shoulder MRI**, **Pituitary MRI** (Knosp & Karavitaki prolactin check), and **General**.
- **On-Demand Synthetic HL7 FHIR R4 Lookup**: Pulls relevant labs (e.g., CA 19-9, CEA, bilirubin, prolactin) and prior reports into the active case on voice demand.
- **Non-Blocking Search-Grounded Clinical Advisor**: Runs DDx and guideline lookups in a side drawer without blocking dictation, and pins takeaways into the board by voice or click.
- **5 Built-In Voiced Demos**: Interrupt and take over live at any moment.

## Quick Start

```bash
npm install
export GEMINI_API_KEY="your-key"   # or put in .env
npm start                          # builds dist/ and starts http://localhost:8789
```

## Development

```bash
# Terminal 1 — API & live ASR WebSocket server (port 8789)
GEMINI_API_KEY="your-key" npm run server

# Terminal 2 — Vite dev server
npm run dev
```

## Note on Patient Data

All bundled FHIR patient charts and demo cases are **100% synthetic** and contain no PHI.

## License

Licensed under the [PolyForm Noncommercial License 1.0.0](./LICENSE) — free to view, run, and modify for personal, academic, research, and evaluation purposes; commercial use is prohibited without written permission.
