# MusicPlus — Stem Separator & Mixer

A frontend-first web application for exploring tracks, splitting audio into four stems (**Vocals**, **Drums**, **Bass**, **Other**), and remixing them in real time with synchronized waveforms in the browser.

---

## Implemented Features (Current Progress)

### 1. Phase 1 — Sample-Accurate 4-Stem Demo Mixer
- **Synchronized Web Audio Engine** ([src/audio/StemMixerEngine.js](src/audio/StemMixerEngine.js)):
  - Decodes all four stems into a single shared `AudioContext`.
  - Schedules every `AudioBufferSourceNode` on the exact same hardware clock timestamp (`ctx.currentTime + 0.025`) so all tracks stay sample-accurate with zero phase drift.
  - Smooth, click-free `GainNode` ramping (`setTargetAtTime`) for mute, solo, and volume faders, plus a live `AnalyserNode` master output meter.
- **Interactive Waveform Lanes** ([src/components/StemRow.jsx](src/components/StemRow.jsx)):
  - Color-coded `wavesurfer.js` waveforms (`WebAudio` backend rendered from pre-decoded peaks) for **Vocals**, **Drums**, **Bass**, and **Other**.
  - Click or drag anywhere on any waveform to seek all four stems in sync.
  - Per-stem **Mute (`M`)**, **Solo (`S`)**, and **Volume** slider (`0%–125%`, double-click to reset).
- **Master Transport Bar** ([src/components/TransportBar.jsx](src/components/TransportBar.jsx)):
  - Master Play/Pause (plus `Space` keyboard shortcut), Stop/Restart, millisecond-accurate timecode, live output meter, master volume/mute, and **Reset Mix**.
- **Built-in 4-Stem Demo Track** (`public/stems/`):
  - 16-second (8-bar @ 120 BPM, A Minor) synthesized 4-stem loop (`vocals.wav`, `drums.wav`, `bass.wav`, `other.wav`) ready on first load.

### 2. Worldwide Music Catalog Search & Preview (Audius API)
- **Top-Right Search Bar & Dropdown Picker** ([src/components/AudiusSearchBar.jsx](src/components/AudiusSearchBar.jsx), [src/services/audiusApi.js](src/services/audiusApi.js)):
  - Connects directly to the public **Audius REST API** (`https://api.audius.co/v1`) with no API key required and full browser CORS support.
  - Filter tabs for **Trending**, **Electronic**, **Hip-Hop**, and **Saved** (bookmarked tracks persisted in `localStorage`), plus debounced live search across worldwide artists.
  - Displays cover artwork (with fallback handling in [src/components/TrackArtwork.jsx](src/components/TrackArtwork.jsx)), track title, artist name, play count, and duration.
  - Clicking any track streams it in the **Audius Preview** bar above the mixer and automatically pauses/switches cleanly with the 4-stem mixer.

---

## Tech Stack

- **Frontend**: React 19, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide Icons
- **Audio & Waveforms**: Web Audio API (`AudioContext`, `AudioBufferSourceNode`, `GainNode`, `AnalyserNode`), `wavesurfer.js` v7
- **Catalog API**: Audius Public REST API (`https://api.audius.co/v1`)
- **Hosting Target**: Vercel (`vercel.json` configured for Vite SPA + `/api/*` serverless routes)

---

## Project Structure

```text
musicplus/
├── public/
│   └── stems/
│       ├── bass.wav
│       ├── drums.wav
│       ├── other.wav
│       └── vocals.wav
├── src/
│   ├── audio/
│   │   └── StemMixerEngine.js      # Shared AudioContext multi-stem sync engine
│   ├── components/
│   │   ├── AudiusSearchBar.jsx     # Top-right search input + track picker dropdown
│   │   ├── StemRow.jsx             # Per-stem controls (M/S/volume) + wavesurfer.js lane
│   │   ├── TrackArtwork.jsx        # Cover artwork with graceful error fallback
│   │   └── TransportBar.jsx        # Master play/pause, timecode, output meter, reset
│   ├── constants/
│   │   └── stems.js                # Stem metadata, colors, and demo track config
│   ├── services/
│   │   └── audiusApi.js            # Audius trending, search, and stream URL helpers
│   ├── utils/
│   │   └── formatTime.js           # MM:SS.d timecode formatter
│   ├── App.jsx                     # Main mixer & preview state orchestration
│   ├── index.css                   # Tailwind CSS v4 + custom slider styles
│   └── main.jsx                    # React entry point
├── .gitignore
├── index.html
├── package.json
├── package-lock.json
├── README.md
├── vercel.json
└── vite.config.js
```

---

## Local Development

### Prerequisites
- Node.js 18+ (tested on Node v26.14.0 / npm 11.21.3)

### Setup & Run
```bash
npm install
npm run dev
```

Open `http://localhost:5173/` in your browser.

### Production Build
```bash
npm run build
npm run preview
```

---

## Roadmap (Remaining Phases)

- [ ] **Phase 2 — Video Upload & In-Browser Extraction**: Drag-and-drop video upload + `ffmpeg.wasm` audio extraction with file size/duration limits and original audio download.
- [ ] **Phase 3 — Free Hosted Stem Separation**: Vercel serverless function connecting to Hugging Face Spaces Demucs via `@gradio/client` to separate uploaded videos or Audius tracks into 4 real stems.
- [ ] **Phase 4 — Mix Export & Polish**: `OfflineAudioContext` mix rendering (WAV/MP3), single-stem export, error handling, and deployment verification on Vercel.
- [ ] **Extended Scope**: Muted video-synced playback, remixed video export via `ffmpeg.wasm`, and region clip export.

