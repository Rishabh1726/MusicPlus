# musicplus — Video Audio Separator & Stem Mixer

A frontend-first web application where you upload a video or audio clip (or pick a track from Audius), extract the audio in-browser, split it into **Vocals, Drums, Bass, and Other** (or **Vocals + Instrumental**), remix the stems in sync with the muted video, and export individual stems, your custom audio mix, or a remixed video.

---

## Features Implemented

### 1. In-Browser Video & Audio Upload (`ffmpeg.wasm`)
- **Drag-and-drop or file picker** ([src/components/VideoUploadPanel.jsx](src/components/VideoUploadPanel.jsx)):
  - Accepts video (`MP4`, `MOV`, `WebM`, `MKV`, `AVI`, `M4V`, `OGV`) and audio (`MP3`, `WAV`, `M4A`, `OGG`, `FLAC`) up to **50 MB / 3:00**.
  - Extracts 44.1 kHz stereo WAV directly in the browser via single-threaded `@ffmpeg/core` ([src/services/ffmpegExtractor.js](src/services/ffmpegExtractor.js)) without requiring `COOP`/`COEP` headers.
  - Downloads original extracted audio in **WAV** or **MP3** (`libmp3lame` 192 kbps).

### 2. Clip Selector, Worldwide Search & Synced Lyrics
- **Audius Worldwide Catalog Search** ([src/components/AudiusSearchBar.jsx](src/components/AudiusSearchBar.jsx), [src/services/audiusApi.js](src/services/audiusApi.js)):
  - Top-right search bar with **Trending**, **Electronic**, **Hip-Hop**, and **Saved** (`localStorage`) filter tabs using the public Audius REST API (`https://api.audius.co/v1`, no API key required).
- **Interactive Clip Scrubber & Lyrics Panel** ([src/components/ClipSelectorPanel.jsx](src/components/ClipSelectorPanel.jsx), [src/services/lyricsApi.js](src/services/lyricsApi.js)):
  - Draggable/scrollable vertical-bar waveform with a `#D8FF48 → #16C4B6` selection window, cycleable duration badge, mini overview timeline, and unified **Separate** trigger.
  - Right-side synced lyrics panel powered by LRCLIB (`https://lrclib.net/api`), highlighting active lines and letting you click any lyric line to jump the scrubber.

### 3. Free AI Stem Separation (4-Part & 2-Part Modes)
- **4 Tracks vs 2 Tracks Mode Selector** ([src/components/SeparationModeSelector.jsx](src/components/SeparationModeSelector.jsx)):
  - Switch in real time between **Vocals, Drums, Bass, Other (4 Tracks)** and **Vocals, Instrumental (2 Tracks)**.
- **Hugging Face Demucs Pipeline** ([src/services/stemSeparator.js](src/services/stemSeparator.js), [api/separate.js](api/separate.js)):
  - Uses `@gradio/client` with automatic failover across ZeroGPU (`teamup-tech/Demucs`) and CPU HT-Demucs Spaces (`Eziamachukwu/Spleeter-HT-Demucs-Stem-Separation-2025`, `takedakimochi/Spleeter-HT-Demucs-Stem-Separation-2025`), plus a Vercel `/api/separate` serverless handler for optional server-side `HF_TOKEN` / `HF_DEMUCS_SPACE`.

### 4. Sample-Accurate Mixer, Video Sync & Exports
- **Web Audio API Multi-Stem Engine** ([src/audio/StemMixerEngine.js](src/audio/StemMixerEngine.js)):
  - Decodes stems onto one shared `AudioContext` and schedules all `AudioBufferSourceNode`s on the same hardware clock timestamp (`ctx.currentTime + 0.025`).
  - Smooth `GainNode` ramping for per-stem **Mute (`M`)**, **Solo (`S`)**, volume faders, and live `AnalyserNode` output meter.
- **Interactive Waveforms & Per-Stem Downloads** ([src/components/StemRow.jsx](src/components/StemRow.jsx)):
  - Color-coded `wavesurfer.js` waveforms synced to the master playhead with click/drag seeking.
  - Dedicated **Download** button on every stem lane (`Vocals`, `Drums`, `Bass`, `Other`, and `Instrumental`) supporting **WAV** and **MP3**.
- **Video-Synced Mixer & Remixed Video Export** ([src/components/VideoPreviewSync.jsx](src/components/VideoPreviewSync.jsx), [src/audio/wavEncoder.js](src/audio/wavEncoder.js), [src/components/TransportBar.jsx](src/components/TransportBar.jsx)):
  - Plays your uploaded video muted in lockstep with your active stem mix.
  - **Export Mix** renders your custom mix in-browser via `OfflineAudioContext` (**WAV** or **MP3**).
  - **Export Video** muxes your custom stem mix back onto the original video via `ffmpeg.wasm` and downloads the remixed `.mp4`/`.webm`.

---

## Tech Stack

- **Frontend**: React 19, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide Icons
- **Audio & Waveforms**: Web Audio API (`AudioContext`, `OfflineAudioContext`, `GainNode`, `AnalyserNode`), `wavesurfer.js` v7
- **In-Browser Media Processing**: `@ffmpeg/ffmpeg` & `@ffmpeg/util` (`@ffmpeg/core@0.12.9/dist/esm`)
- **Stem Separation**: `@gradio/client` + Hugging Face Demucs Spaces (free tier) + Vercel Serverless (`/api/separate`)
- **Catalog & Lyrics APIs**: Audius Public REST API & LRCLIB Public API
- **Hosting Target**: Vercel (`vercel.json`)

---

## Project Structure

```text
musicplus/
├── api/
│   └── separate.js                    # Optional Vercel serverless Demucs handler
├── public/
│   └── favicon.svg                    # Blended musicplus eighth-note-plus icon
├── src/
│   ├── audio/
│   │   ├── StemMixerEngine.js         # Shared AudioContext sync & OfflineAudioContext mix engine
│   │   └── wavEncoder.js              # 16-bit PCM WAV encoder & offline buffer renderer
│   ├── components/
│   │   ├── AudiusSearchBar.jsx        # Top-right Audius catalog search & saved tracks
│   │   ├── ClipSelectorPanel.jsx      # Scrollable waveform trimmer, Separate CTA & synced lyrics
│   │   ├── MusicPlusLogo.jsx          # Blended vector emblem & wordmark
│   │   ├── SeparationModeSelector.jsx # 4-Track vs 2-Track toggle
│   │   ├── StemRow.jsx                # Per-stem waveform, M/S, fader & WAV/MP3 download
│   │   ├── TrackArtwork.jsx           # Artwork image with graceful fallback
│   │   ├── TransportBar.jsx           # Master play/pause, meter, Export Mix & Export Video
│   │   ├── VideoPreviewSync.jsx       # Muted video player synced to stem mixer clock
│   │   └── VideoUploadPanel.jsx       # Drag-and-drop video/audio upload & extraction
│   ├── constants/
│   │   └── stems.js                   # 4-stem and 2-stem palette & state configs
│   ├── services/
│   │   ├── audiusApi.js               # Audius trending, search & stream endpoints
│   │   ├── ffmpegExtractor.js         # Validation, audio extraction, MP3 transcode & video remux
│   │   ├── lyricsApi.js               # LRCLIB synced/plain LRC parser & lookup
│   │   └── stemSeparator.js           # @gradio/client multi-space Demucs orchestrator
│   ├── utils/
│   │   └── formatTime.js              # MM:SS.d formatter
│   ├── App.jsx
│   ├── index.css
│   └── main.jsx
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

### Vercel Deployment
1. Connect `https://github.com/Rishabh1726/MusicPlus` to Vercel (`Framework Preset: Vite`).
2. *(Optional)* Add environment variables in Vercel if using a private Hugging Face Space:
   - `HF_DEMUCS_SPACE` (defaults to `teamup-tech/Demucs`)
   - `HF_TOKEN` (optional Hugging Face read token for higher ZeroGPU quota)
3. Deploy and test the full flow (upload video → extract → separate → mix → download stem/mix/video) on your live Vercel URL.
