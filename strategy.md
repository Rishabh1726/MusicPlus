# MusicPlus — Project Strategy

This file explains *how* the project will be approached and *why*. The companion `plan.md` says *what* gets built and in which phases.

---

## 1. Goal

Ship a polished, deployed web app that works as a resume project. Success means a recruiter can open a live link, try it in under a minute, and see clear evidence of frontend skill, practical problem-solving, and the ability to finish things.

It is not meant to compete with full music-practice apps. It only needs to be useful, well built, and different enough to be memorable.

---

## 2. Positioning

**One-line pitch:** Remix any video's audio in your browser. Split it into vocals, drums, bass, and other parts, mute or solo each one, and export the result as audio or video.

**How it differs from existing stem-separation tools**
- It starts from a **video**, not a song file, and can keep the video in sync with the stems.
- It exports a **remixed video**, not only audio.
- It processes audio in the browser wherever possible, with a tiny backend.
- It is explicit about what each part is, which makes it friendly to people who don't know the word "stem".

**Homepage language:** use plain wording such as "get just the vocals or drums from any video" instead of technical terms.

---

## 3. Core principles

1. **Demo first.** A mixer with pre-made stems works without any backend, so it gives a live link early and protects the project if later steps fail.
2. **Vertical slices.** Finish one feature end to end (works, deployed, committed) before starting the next, instead of building many half-done parts.
3. **Core before extras.** Nothing in the extended scope starts until all six core checkpoints in `plan.md` pass on the deployed site.
4. **Frontend effort is the priority.** Spend polish time on the mixer, loading states, error messages, and the export panel. Keep the backend to one function.
5. **Cut scope, never quality.** If time runs short, drop an extended feature rather than ship something broken.

---

## 4. Build strategy

**Order of work**
1. Mixer with demo stems, deployed.
2. Video upload and audio extraction in the browser.
3. Serverless function and Demucs call.
4. Audio downloads (original, single stem, custom mix).
5. Video-synced playback and remixed video export.
6. Polish and extras.

**Working with AI coding tools**
- Use them for components, boilerplate, and first drafts.
- Do not trust them blindly on audio sync, ffmpeg.wasm setup, and API handling. Test these by hand each time.
- Read and understand every piece of code that goes in. You need to be able to explain it in an interview.
- Ask for small pieces at a time (one component, one function) rather than the whole app at once.

**Testing strategy**
- After each phase, run the full flow by hand on the deployed site, not only locally.
- Keep a small set of test files: a short video with clear vocals, a video with no audio, a large file over the limit, and an unsupported format.
- Test on a phone as well as a desktop browser.

---

## 5. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Stems drift out of sync during playback | Start all tracks from one shared audio clock, test early with the demo stems, and keep a simple fallback (decode to buffers, schedule together) |
| ffmpeg.wasm is slow or runs out of memory on big files | Enforce size and length limits, show progress, and test with realistic files early |
| Separation takes a long time or fails | Clear progress states, a timeout, a retry button, and the demo track always available |
| API cost or abuse on a public site | Keep the key server-side only, limit upload size and length, and add basic rate limiting; check the provider's usage alerts |
| Third-party model host changes or goes down | Keep the pre-computed demo working independently, and keep the separation call isolated in one function so it can be swapped |
| CORS and deployment problems | Deploy a trivial version in Phase 1 so deployment issues show up early, not at the end |
| Copyright concerns with uploaded media | Use only royalty-free or Creative Commons demo audio, add a short terms note, and delete processed files after a short time |
| Scope creep | Core checklist in `plan.md` is the gate; extras only after it passes |
| Losing momentum | Small daily goals and regular commits |

---

## 6. Git and repository strategy

- One repo, `musicplus`, private while building and public once the mixer works and a live demo link exists.
- Commit small and often, with clear messages (`Add mute and solo controls`, `Handle failed separation job`).
- Use a short-lived branch for any risky feature (video export, for example), and merge only when it works.
- Never commit secrets. `.env*` stays in `.gitignore`. If a key is ever pushed, revoke it immediately.
- Keep large media out of the repo. Include only one small demo track with a clear license note.
- Keep the README current: a screenshot or GIF, the live link, a short "how it works" section, and the feature checklist updated as items are completed.

---

## 7. Deployment strategy

- Connect the repo to Vercel or Netlify in Phase 1, with automatic deploys on push.
- Put the API key in the host's environment variables.
- Deploy early and after every phase, so the live version never lags far behind.
- Before sharing the link, test the whole flow on the deployed URL.

---

## 8. Resume and portfolio strategy

**When to add it to the resume:** once the core checkpoints pass on the deployed site. Not before.

**What to show**
- The live demo link and the GitHub link, side by side.
- A short GIF of the mixer in the README.
- A "how it works" section that explains design choices, such as why audio extraction runs in the browser.

**Resume bullets should state:** what it does, the stack, and one concrete engineering challenge you solved. Draft them from what you actually built, with specific details (file size limits, formats supported, sync approach), not generic claims.

**Interview preparation.** Be ready to explain:
- How the stems stay in sync.
- What happens between upload and the finished stems.
- Why some work runs in the browser and some on the server.
- What you would change to handle more users.
- What the model can't do well (vocal bleed, for example).

---

## 9. Definition of success

- All six core checkpoints in `plan.md` pass on the live site.
- The README clearly explains the project and links to the demo.
- The repo has steady commit history.
- You can explain every part of the code and the design choices.
- At least one distinctive feature (video-synced playback or remixed video export) is working.
