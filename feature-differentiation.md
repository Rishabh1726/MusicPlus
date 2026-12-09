# MusicPlus — Feature & Differentiation Document

Companion to `plan.md` (what gets built, in which phases) and `strategy.md` (how the project is approached). This document explains **which features exist, why, and how MusicPlus is different from tools that already do stem separation.**

---

## 1. Product summary

**One-line pitch:** Drop in a video, get just the part you want — vocals, drums, bass, or the rest — and download it. One screen, no signup, no install.

**Primary user:** a casual user who just wants a part of a clip. Examples: someone who wants only the vocals from a video for a cover, only the background music for an edit, or only the speech without the music.

**Design promise:** the whole job (upload, preview, download) fits on a single screen and takes as few clicks as possible.

---

## 2. Positioning and honest competitive context

Stem-separation tools already exist, and some are strong. Moises is a well-known example. From its app store listing (checked December 2026, re-verify before publishing this document), it accepts audio and video uploads, splits them into stems, lets users modify the tracks, and offers downloads of stems or a custom remix. Its free tier covers vocals, drums, and bass, and its wider toolkit includes chord detection, a metronome, pitch shifting, BPM detection, and setlists.

MusicPlus does **not** try to match that depth. It competes on a different axis: **speed and simplicity for a single task.**

| | Full music-practice apps (e.g. Moises) | MusicPlus |
|---|---|---|
| Core idea | A toolkit for musicians who practice and edit songs | One quick job: get a part of a clip |
| Platform | App with free and paid tiers | Web page, nothing to install |
| Depth | Chords, metronome, pitch, BPM, setlists, more instruments | Four parts, a mixer, downloads |
| Learning curve | Many tools to learn | One screen, a few clicks |
| Best for | Musicians and serious editing | Casual users who need a part of a clip |

**Differentiation statement:** *"Other tools do more. MusicPlus does one thing in one screen, as fast as possible."*

This is a deliberate, honest choice. A narrower, well-executed tool is a stronger and more defensible resume project than a weak copy of a full product.

---

## 3. Differentiators (in priority order)

1. **One-screen, minimal-click flow (the lead differentiator).** Upload, pick a part, preview, and download without leaving the page. No tabs, menus, or setup.
2. **Fast time to first result.** Audio extraction runs in the browser, and the user sees progress at every step, so waiting never feels stuck. A pre-loaded demo clip makes the page useful in seconds.
3. **No signup, no install.** Open the link and use it.
4. **Plain language.** "Vocals," "Drums," "Bass," "Everything else," with a short description for each. No jargon like "stems" in the main interface.
5. **Video-aware output (supporting feature).** Download audio or the same video with the new audio. This supports the "just want a part of a clip" job rather than competing with practice tools.

---

## 4. Target user and key jobs

**Casual user: "I just want a part of this clip."**

| Job | What they do |
|---|---|
| Get only the vocals | Drop video, click Vocals, download audio |
| Get the music without the voice | Drop video, mute vocals, download the mix |
| Keep the voice, remove the music | Drop video, solo vocals, download |
| Grab a short moment | Select a section, download that clip |
| Reuse the audio in an edit | Download as WAV or MP3 |

**Not the target user:** professional audio engineers and practicing musicians who need chords, tempo tools, and many instrument types.

---

## 5. Feature list

Priority: **P0** = core (must work before anything else), **P1** = key differentiator, **P2** = nice to have.

| ID | Feature | Priority | Phase (see plan.md) |
|---|---|---|---|
| F1 | Demo clip with pre-made parts on the homepage | P0 | 1 |
| F2 | Mixer: play, mute, solo, volume per part | P0 | 1 |
| F3 | Video upload by drag-and-drop or file picker | P0 | 2 |
| F4 | Audio extraction in the browser with progress | P0 | 2 |
| F5 | Separation into four parts via serverless function | P0 | 3 |
| F6 | One-click download of any single part (WAV or MP3) | P0 | 3–4 |
| F7 | Download the current custom mix as audio | P0 | 4 |
| F8 | Friendly errors and limits (size, length, format) | P0 | 4 |
| F9 | Plain-language labels and short descriptions per part | P1 | 4 |
| F10 | Select a section and download just that clip | P1 | 4 |
| F11 | Play the original video in sync with the parts | P1 | extended |
| F12 | Export the video with the remixed audio | P1 | extended |
| F13 | Download everything as a zip | P2 | extended |
| F14 | Dark theme, keyboard shortcuts (space to play), mobile layout | P2 | extended |
| F15 | BPM and key display | P2 | extended |

### Acceptance criteria for core features

- **F2 Mixer:** all four parts start together and stay in sync through play, pause, and seeking; mute, solo, and volume respond immediately.
- **F4 Extraction:** a video within the size limit produces audio with a visible progress state; unsupported or silent videos show a clear message.
- **F5 Separation:** an uploaded clip returns four playable parts on the deployed site; a failed job shows an error and a retry option instead of hanging.
- **F6 / F7 Downloads:** the downloaded file opens and plays in a normal audio player and matches what the user heard in the mixer.
- **F8 Limits:** a file over the limit is rejected before any processing begins, with the limit stated.

### One-screen test (the design target)

A first-time user should be able to go from landing on the page to a downloaded part in **three actions**: drop a file, click a part, click download. If a feature adds a step to this path, it moves behind an optional control or is cut.

---

## 6. Non-goals (deliberately out of scope)

- Chord detection, metronome, pitch shifting, setlists, or other practice tools
- User accounts, history, or saved projects
- More instrument types than the four parts
- Native mobile apps
- Editing lyrics or generating music

Saying no to these keeps the product simple, and that simplicity is the differentiator.

---

## 7. Success measures

These are targets to measure during testing, not claims to publish until measured.

- Time from landing to first playable part, using the demo clip
- Number of clicks from upload to download (target: three actions)
- Time from upload to separated parts for a typical short clip
- Share of test runs that complete without errors
- Whether a first-time tester can finish the job without help

---

## 8. Resume and portfolio angle

**How to describe it:** a single-purpose web app that makes a complex audio task (separating a video's audio into parts) accessible in one screen. Emphasize the design decision to focus, not just the technology.

**Draft resume bullet shapes** (fill in real details once built):
- Built a browser-based tool that splits a video's audio into vocals, drums, bass, and other parts, with a synced multi-track mixer and audio downloads.
- Ran audio extraction client-side with ffmpeg.wasm and kept the backend to one serverless function that calls a hosted separation model.
- Designed a one-screen flow where a first-time user can go from upload to download in three actions.

**Interview points to prepare**
- Why compete on simplicity instead of features, and what you chose to leave out.
- How the parts stay in sync during playback.
- Why extraction runs in the browser and separation runs on a server.
- What the model can't do perfectly (vocal bleed, for example).
- What you would add next, and what you would need to change to support many users.

**Show in the repo:** a GIF of the three-action flow, the live link, and this document linked from the README.

---

## 9. Open questions

- Which hosted separation model and provider, and what the free limits are.
- Final file size and length limits.
- Whether video export (F12) works reliably in the browser at the chosen size limit.
- How to word the short descriptions for each part so they're clear without sounding technical.
