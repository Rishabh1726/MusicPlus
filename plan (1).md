# MusicPlus — Video Audio Separator and Mixer (Resume Project Plan)

## 1. Objective

Build a working, deployed web app where a user uploads a video, the audio is extracted in the browser, split into separate parts (vocals, drums, bass, other), and the user can listen to each part, remix them, and download the result as audio.

The project is **frontend-first**: the mixer and the export experience are what people will see and click, so that is where most of the effort goes.

### Hard constraints

- Web application only.
- Simple and frontend-heavy. The backend is one small serverless function, nothing more.
- No servers to keep running (no EC2, no self-managed GPU).
- No accounts, no database, no login.
- **Section 3 must be fully working before Section 4 is started.**
- Check the free tier limits of any hosted service (hosting and the Demucs API) before relying on them, and set a usage or budget alert where the provider offers one.
- Never commit API keys. Secrets live in environment variables only.

### Important reality check

AI coding tools write components and boilerplate fast, but they do not remove the real bottlenecks of this project:

- Keeping multiple audio tracks **in sync** in the browser (Web Audio API timing).
- ffmpeg.wasm quirks: bundle size, memory limits on large files, and loading the core correctly.
- Getting the audio file to the separation service, and the stems back, without CORS errors or leaked keys.
- Waiting time. Separation can take a minute or more, so the UI has to handle it well.

Plan around those, not around how fast code gets generated.

---

# 2. Tech Stack

## Frontend
React + Vite, Tailwind CSS, wavesurfer.js for waveforms, Web Audio API for playback and mixing.

## In-browser processing
ffmpeg.wasm for audio extraction from video. `OfflineAudioContext` for rendering the custom mix.

## Hosting
Vercel or Netlify (free tier), connected to the GitHub repo.

## Backend (one tiny serverless function)

```
React/Vite (browser)
    |
    |-- ffmpeg.wasm: video --> audio (in the browser)
    |
    v
Serverless function (e.g. Vercel function; holds the API key)
    |
    v
Hosted Demucs model (e.g. on Replicate)
    |
    v
4 stems returned --> mixer
```

---

# 3. Core Scope (build this first, fully, end-to-end)

## 3.1 Mixer with demo stems
A demo track (royalty-free or Creative Commons) with four pre-made stems loaded on the homepage. Waveform per stem, one master play/pause, and per-stem mute, solo, and volume.

## 3.2 Video upload and audio extraction
Drag-and-drop or file picker. ffmpeg.wasm extracts the audio in the browser. Show clear progress states and enforce a file size and length limit (for example 3 minutes or 50 MB).

## 3.3 Stem separation
The serverless function sends the extracted audio to the hosted Demucs model and returns the four stems. The mixer loads them in place of the demo.

## 3.4 Audio-only download
- Original extracted audio
- Any single stem
- The current custom mix (rendered in the browser)

Offer WAV and MP3.

## 3.5 Errors and limits
Friendly messages for unsupported files, files that are too large or long, and failed separation. A failed job never leaves the page stuck.

**Definition of done for the core (6 checkpoints):**
1. Open the deployed site and see the demo mixer.
2. Play the four demo stems in sync, with working mute, solo, and volume.
3. Upload a video and get its audio extracted.
4. Receive four real separated stems from that video in the mixer.
5. Download audio: the original, a single stem, and the custom mix.
6. All of the above works on the deployed URL, not only on localhost.

If these six work reliably, **the project is safe to put on a resume and demo**, regardless of what else got built.

---

# 4. Extended Scope

## 4.1 Video-synced mixer (the distinctive feature)
Play the original video muted, in sync with the stems, so you can watch a clip with only the drums or without the vocals.

## 4.2 Export the remixed video
Render the custom mix, then use ffmpeg.wasm to replace the video's audio and download the new video.

## 4.3 Region clip export
Select a region on any waveform and download just that clip.

## 4.4 Extras, only if time remains
- BPM and key detection
- "What is this part?" learning mode with a short description per stem
- Download all stems as a zip
- Keyboard shortcuts, dark theme, mobile layout polish

---

# 5. Tools and Services

| Tool or service | Use |
|---|---|
| Vercel or Netlify | Hosting and the serverless function |
| Hosted Demucs model (e.g. Replicate) | Stem separation |
| ffmpeg.wasm | Audio extraction and video export in the browser |
| wavesurfer.js | Waveform display |
| Web Audio API | Synced playback and mix rendering |
| GitHub | Code, README, and project history |

---

# 6. Build Approach — phases with exit criteria

Work in **phases with hard exit criteria** rather than fixed hours. Don't move to the next phase until the current one's criteria are met.

### Phase 1 — Mixer shell
Set up the Vite + React + Tailwind app (already connected to the repo). Generate or download four demo stems and put them in `public/stems/`. Build the mixer: waveforms, master play, mute, solo, volume. Use AI tools to draft components, then test the sync yourself.
**Exit criteria:** the four demo stems play in sync, and mute, solo, and volume all work. Deploy it so there is a live link early.

### Phase 2 — Upload and extraction
Build the upload UI and run ffmpeg.wasm to extract audio. Add the original-audio download.
**Exit criteria:** a real video goes in, a playable and downloadable audio file comes out, with progress states.

### Phase 3 — Separation
Write the serverless function that calls the Demucs model, keep the API key server-side, and load the returned stems into the mixer.
**Exit criteria:** an uploaded video produces four real stems in the mixer, on the deployed site.

**→ At this point, run the full core demo flow once, before doing anything else.**

### Phase 4 — Mix export and polish
Add stem and mix downloads (WAV and MP3), then error handling and limits. After that, spend remaining time on Section 4 features (video sync first) and on reliability: re-test the core flow repeatedly, fix bugs, and improve the README.
**Exit criteria:** all six core checkpoints pass on the deployed site.

---

# 7. Demo Flow

1. Open the site and play the demo track. Mute the vocals, solo the drums.
2. Upload a short video clip.
3. Show the progress states: extracting audio, then separating.
4. Show the four stems loaded in the mixer and play them.
5. Adjust the mix and download it as audio. Download a single stem too.
6. (If built) Play the video with the vocals muted, then export the new video.

Don't narrate anything that hasn't actually been run successfully at least once.

---

# 8. Key Principle

A mixer that works reliably on a live URL beats a long feature list that breaks. The hard parts here are synced playback, in-browser processing, and a secure handoff to the separation model. Get the core checklist working and deployed first, then add the distinctive features on top.
