import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Music2,
  Pause,
  Play,
  Search,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { TrackArtwork } from './TrackArtwork';
import { formatTrackDuration } from '../services/audiusApi';
import { searchLyricsByQuery } from '../services/lyricsApi';

const WINDOW_WIDTH_PX = 180;
const BAR_STEP_PX = 6;

function buildSeededPeaks(seedStr, barCount) {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const heights = new Float32Array(barCount);
  for (let i = 0; i < barCount; i++) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const rand = ((hash >>> 0) % 1000) / 1000;
    const phrase = 0.55 + 0.35 * Math.sin(i * 0.24) + 0.1 * Math.cos(i * 0.71);
    heights[i] = Math.max(0.18, Math.min(1, phrase * (0.45 + 0.55 * rand)));
  }
  return heights;
}

function getDurationOptions(totalDuration) {
  if (totalDuration <= 20) {
    return [4, 8, Math.max(4, Math.round(totalDuration))];
  }
  if (totalDuration <= 45) {
    return [10, 15, Math.min(30, Math.floor(totalDuration))];
  }
  return [15, 30, 60];
}

export function ClipSelectorPanel({
  activeSong,
  audioPeaks,
  clipStart,
  clipDuration,
  currentTime,
  isPlaying,
  lyricsState,
  separationMode = '4-stems',
  isSeparating = false,
  hasSeparatedStems = false,
  onLyricsUpdate,
  onClipStartChange,
  onClipDurationChange,
  onTogglePlay,
  onOpenNewSong,
  onSeparateStems,
  onClearTrack,
}) {
  const viewportRef = useRef(null);
  const overviewRef = useRef(null);
  const lyricsContainerRef = useRef(null);
  const activeLyricItemRef = useRef(null);
  const dragStateRef = useRef(null);

  const [viewportWidth, setViewportWidth] = useState(420);
  const [isDragging, setIsDragging] = useState(false);
  const [manualLyricQuery, setManualLyricQuery] = useState('');
  const [manualSearching, setManualSearching] = useState(false);

  const totalDuration = Math.max(1, activeSong.duration || 16);
  const effectiveClipDur = Math.min(clipDuration, totalDuration);
  const maxStart = Math.max(0, totalDuration - effectiveClipDur);
  const clampedStart = Math.max(0, Math.min(clipStart, maxStart));
  const clipEnd = Math.min(totalDuration, clampedStart + effectiveClipDur);

  const durationOptions = useMemo(
    () => Array.from(new Set(getDurationOptions(totalDuration))),
    [totalDuration]
  );

  // Measure scrubber viewport width responsively
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateWidth = () => setViewportWidth(el.clientWidth || 420);
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const pxPerSec = WINDOW_WIDTH_PX / Math.max(1, effectiveClipDur);
  const totalWidthPx = Math.max(WINDOW_WIDTH_PX, totalDuration * pxPerSec);
  const totalBars = Math.max(30, Math.round(totalWidthPx / BAR_STEP_PX));

  const barHeights = useMemo(() => {
    if (audioPeaks && audioPeaks.length > 0) {
      const ch = audioPeaks[0];
      const out = new Float32Array(totalBars);
      const step = ch.length / totalBars;
      let maxVal = 0.001;
      for (let i = 0; i < totalBars; i++) {
        const start = Math.floor(i * step);
        const end = Math.max(start + 1, Math.floor((i + 1) * step));
        let peak = 0;
        for (let j = start; j < end && j < ch.length; j++) {
          const v = Math.abs(ch[j]);
          if (v > peak) peak = v;
        }
        out[i] = peak;
        if (peak > maxVal) maxVal = peak;
      }
      for (let i = 0; i < totalBars; i++) {
        out[i] = Math.max(0.18, Math.min(1, out[i] / maxVal));
      }
      return out;
    }
    return buildSeededPeaks(`${activeSong.id}:${activeSong.title}`, totalBars);
  }, [audioPeaks, totalBars, activeSong.id, activeSong.title]);

  const windowLeftPx = (viewportWidth - WINDOW_WIDTH_PX) / 2;
  const stripTranslateX = windowLeftPx - clampedStart * pxPerSec;

  const firstVisibleBar = Math.max(
    0,
    Math.floor((-stripTranslateX - 36) / BAR_STEP_PX)
  );
  const lastVisibleBar = Math.min(
    totalBars - 1,
    Math.ceil((viewportWidth - stripTranslateX + 36) / BAR_STEP_PX)
  );

  useEffect(() => {
    if (!isDragging) return;

    const handlePointerMove = (e) => {
      const drag = dragStateRef.current;
      if (!drag) return;
      const dx = e.clientX - drag.startX;
      const nextStart = drag.initialClipStart - dx / pxPerSec;
      onClipStartChange(Math.max(0, Math.min(maxStart, nextStart)));
    };

    const handlePointerUp = () => {
      dragStateRef.current = null;
      setIsDragging(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isDragging, pxPerSec, maxStart, onClipStartChange]);

  const handleScrubberPointerDown = (e) => {
    if (e.button !== 0) return;
    dragStateRef.current = {
      startX: e.clientX,
      initialClipStart: clampedStart,
    };
    setIsDragging(true);
  };

  const handleScrubberWheel = (e) => {
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (!delta) return;
    e.preventDefault();
    const nextStart = clampedStart + delta / (pxPerSec * 1.4);
    onClipStartChange(Math.max(0, Math.min(maxStart, nextStart)));
  };

  const handleOverviewClick = (e) => {
    const el = overviewRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetCenter = ratio * totalDuration;
    const nextStart = Math.max(0, Math.min(maxStart, targetCenter - effectiveClipDur / 2));
    onClipStartChange(nextStart);
  };

  const cycleDuration = () => {
    const idx = durationOptions.indexOf(effectiveClipDur);
    const next = durationOptions[(idx + 1) % durationOptions.length];
    onClipDurationChange(next);
  };

  const { lines = [], type: lyricsType = 'none', loading = false } = lyricsState || {};

  const activeLineIndex = useMemo(() => {
    if (lyricsType !== 'synced' && lyricsType !== 'cues') return -1;
    const refTime = isPlaying ? currentTime : clampedStart;
    let found = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].time !== null && lines[i].time <= refTime + 0.15) {
        found = i;
      } else {
        break;
      }
    }
    return found;
  }, [lines, lyricsType, isPlaying, currentTime, clampedStart]);

  useEffect(() => {
    const container = lyricsContainerRef.current;
    const target = activeLyricItemRef.current;
    if (!container || !target) return;
    const targetTop =
      target.offsetTop - container.clientHeight / 2 + target.clientHeight / 2;
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: isDragging ? 'auto' : 'smooth',
    });
  }, [activeLineIndex, isDragging]);

  const handleManualLyricSearch = async (e) => {
    e.preventDefault();
    if (!manualLyricQuery.trim()) return;
    setManualSearching(true);
    try {
      const result = await searchLyricsByQuery(manualLyricQuery);
      onLyricsUpdate?.(result);
    } catch {
      onLyricsUpdate?.({ type: 'none', lines: [] });
    } finally {
      setManualSearching(false);
    }
  };

  const overviewLeftPct = (clampedStart / totalDuration) * 100;
  const overviewWidthPct = Math.min(100 - overviewLeftPct, (effectiveClipDur / totalDuration) * 100);

  const playheadInWindowPx = Math.max(
    0,
    Math.min(WINDOW_WIDTH_PX, (currentTime - clampedStart) * pxPerSec)
  );
  const showPlayhead = currentTime >= clampedStart && currentTime <= clipEnd;

  return (
    <section className="grid grid-cols-1 gap-3.5 rounded-2xl border border-white/12 bg-[#111513] p-3.5 shadow-xl shadow-black/50 lg:grid-cols-[1.15fr_1fr]">
      {/* LEFT: Compact Clip Selector Window */}
      <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-white/10 bg-[#0B0E0D] px-3.5 py-3">
        {/* Compact Header Row: New song | Track Info */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenNewSong}
              className="shrink-0 rounded-full border border-white/15 bg-[#181D1A] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#EAECE8] transition hover:border-[#D8FF48]/60 hover:text-[#D8FF48]"
            >
              New song
            </button>

            <div className="flex min-w-0 items-center gap-2">
              <div className="h-7 w-7 shrink-0 overflow-hidden rounded-md border border-white/15 bg-[#161B19]">
                {activeSong.artworkUrl ? (
                  <TrackArtwork
                    src={activeSong.artworkUrl}
                    alt={activeSong.title}
                    iconClassName="h-3.5 w-3.5"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[#181E1B] text-[#D8FF48]">
                    <Music2 className="h-3.5 w-3.5" />
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <h3 className="font-display truncate text-xs font-bold uppercase tracking-wide text-[#F2F4F0]">
                  {activeSong.title}
                </h3>
                <p className="truncate text-[11px] text-zinc-400">
                  {activeSong.artist}
                </p>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {onSeparateStems && (
              <button
                type="button"
                disabled={isSeparating}
                onClick={onSeparateStems}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#D8FF48] px-3 py-1.5 text-[11px] font-bold text-[#0A0D0C] shadow-[0_0_16px_rgba(216,255,72,0.25)] transition hover:bg-[#e5ff78] active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSeparating ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                <span>
                  {isSeparating
                    ? 'Separating…'
                    : hasSeparatedStems
                      ? 'Re-separate'
                      : `Separate (${separationMode === '2-stems' ? '2' : '4'})`}
                </span>
              </button>
            )}
            {onClearTrack && (
              <button
                type="button"
                disabled={isSeparating}
                onClick={onClearTrack}
                title="Clear track"
                aria-label="Clear track"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-[#181D1A] text-xs text-zinc-400 transition hover:border-white/30 hover:text-white disabled:opacity-40"
              >
                ×
              </button>
            )}
          </div>
        </div>

        {/* Duration badge + Mini timeline overview + Play/Pause circle */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={cycleDuration}
            title="Click to cycle clip length"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#D8FF48]/80 font-mono text-[11px] font-bold text-[#D8FF48] transition hover:bg-[#D8FF48] hover:text-[#0A0D0C]"
          >
            {Math.round(effectiveClipDur)}
          </button>

          <div
            ref={overviewRef}
            onClick={handleOverviewClick}
            title="Click anywhere on the timeline to jump"
            className="relative flex h-5 flex-1 cursor-pointer items-center"
          >
            <div className="h-1 w-full rounded-full bg-white/15" />
            <div
              className="absolute h-1.5 rounded-full bg-gradient-to-r from-[#D8FF48] to-[#16C4B6]"
              style={{
                left: `${overviewLeftPct}%`,
                width: `${Math.max(4, overviewWidthPct)}%`,
              }}
            >
              <span className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-[#D8FF48]" />
              <span className="absolute -right-1 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-[#16C4B6]" />
            </div>
          </div>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause selected clip' : 'Play selected clip'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EAECE8] text-[#0A0D0C] shadow transition hover:scale-105 hover:bg-[#D8FF48] active:scale-95"
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
            )}
          </button>
        </div>

        {/* Compact Scrollable Waveform with Acid-Lime -> Teal Frame */}
        <div className="flex flex-col gap-1.5">
          <div
            ref={viewportRef}
            onPointerDown={handleScrubberPointerDown}
            onWheel={handleScrubberWheel}
            className={`relative h-14 w-full select-none overflow-hidden rounded-xl border border-white/10 bg-[#121614] ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            {/* Selection Border Layer */}
            <div
              className="pointer-events-none absolute top-1/2 z-10 h-[48px] -translate-y-1/2 rounded-xl p-[2px] shadow-[0_0_20px_rgba(216,255,72,0.2)]"
              style={{
                left: `${windowLeftPx}px`,
                width: `${WINDOW_WIDTH_PX}px`,
                background:
                  'linear-gradient(90deg, #D8FF48 0%, #16C4B6 100%)',
              }}
            >
              <div className="h-full w-full rounded-[10px] bg-[#121614]" />
            </div>

            {/* Moving Waveform Strip */}
            <div
              className="pointer-events-none absolute inset-y-0 left-0 z-20 flex items-center"
              style={{
                width: `${totalWidthPx}px`,
                transform: `translateX(${stripTranslateX}px)`,
              }}
            >
              {Array.from(
                { length: Math.max(0, lastVisibleBar - firstVisibleBar + 1) },
                (_, idx) => {
                  const barIndex = firstVisibleBar + idx;
                  const barTime = (barIndex / totalBars) * totalDuration;
                  const inSelection =
                    barTime >= clampedStart - 0.05 && barTime <= clipEnd + 0.05;
                  const isPlayed = inSelection && barTime <= currentTime;
                  const heightPct = Math.round(barHeights[barIndex] * 62);

                  return (
                    <div
                      key={barIndex}
                      style={{
                        position: 'absolute',
                        left: `${barIndex * BAR_STEP_PX}px`,
                        height: `${heightPct}%`,
                      }}
                      className={`w-[3px] rounded-full transition-colors duration-75 ${
                        isPlayed
                          ? 'bg-[#D8FF48]'
                          : inSelection
                            ? 'bg-[#EAECE8]/90'
                            : 'bg-zinc-600/45'
                      }`}
                    />
                  );
                }
              )}
            </div>

            <div className="pointer-events-none absolute inset-y-0 left-0 z-20 w-8 bg-gradient-to-r from-[#0B0E0D] to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-8 bg-gradient-to-l from-[#0B0E0D] to-transparent" />

            {showPlayhead && (
              <div
                className="pointer-events-none absolute top-1/2 z-30 h-[40px] w-[2px] -translate-y-1/2 rounded-full bg-[#D8FF48] shadow-[0_0_8px_#D8FF48]"
                style={{ left: `${windowLeftPx + playheadInWindowPx}px` }}
              />
            )}
          </div>

          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>Drag or scroll waveform to pick part</span>
            <span className="font-mono text-[#D8FF48]">
              {formatTrackDuration(clampedStart)} – {formatTrackDuration(clipEnd)}{' '}
              <span className="text-zinc-500">({Math.round(effectiveClipDur)}s)</span>
            </span>
          </div>
        </div>
      </div>

      {/* RIGHT: Apple-Music-Style Lyrics Section */}
      <div className="relative flex h-[196px] flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0B0E0D] px-4 pt-3 pb-2">
        {/* Minimal Song + Lyrics Header */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="font-display truncate text-xs font-bold uppercase tracking-[0.12em] text-zinc-300">
              Lyrics
            </span>
            <span className="truncate text-[11px] text-zinc-500">
              · {activeSong.title}
            </span>
          </div>

          <span className="shrink-0 rounded-full border border-white/12 bg-[#161B19] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#16C4B6]">
            {loading
              ? 'Loading…'
              : lyricsType === 'synced'
                ? 'Synced'
                : lyricsType === 'cues'
                  ? 'Demo Cues'
                  : lyricsType === 'plain'
                    ? 'Plain'
                    : 'No Lyrics'}
          </span>
        </div>

        {/* Clean Scrolling Lyric Feed (bold white active lines, softly dimmed outside) */}
        <div
          ref={lyricsContainerRef}
          className="flex-1 overflow-y-auto pb-6 pr-1"
        >
          {loading ? (
            <div className="flex h-full items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin text-[#D8FF48]" />
              <span>Finding lyrics…</span>
            </div>
          ) : lines.length > 0 ? (
            <div className="flex flex-col gap-2">
              {lines.map((line, idx) => {
                const hasTime = line.time !== null && line.time !== undefined;
                const inSelectedPart =
                  hasTime && line.time >= clampedStart - 0.5 && line.time <= clipEnd;
                const isCurrentLine = idx === activeLineIndex;

                return (
                  <button
                    key={`${idx}-${line.text.slice(0, 12)}`}
                    ref={isCurrentLine ? activeLyricItemRef : null}
                    type="button"
                    disabled={!hasTime}
                    onClick={() => {
                      if (hasTime) {
                        onClipStartChange(Math.max(0, Math.min(maxStart, line.time)));
                      }
                    }}
                    className={`w-full text-left text-[15px] leading-snug transition-colors ${
                      isCurrentLine
                        ? 'font-bold text-[#D8FF48]'
                        : inSelectedPart
                          ? 'font-bold text-[#F2F4F0]'
                          : hasTime
                            ? 'font-semibold text-white/30 hover:text-white/75'
                            : 'cursor-default font-semibold text-white/80'
                    }`}
                  >
                    {line.text}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2.5 px-2 text-center">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#EAECE8]">
                <Sparkles className="h-3.5 w-3.5 text-[#D8FF48]" />
                <span>No synced lyrics found</span>
              </div>
              <form
                onSubmit={handleManualLyricSearch}
                className="flex w-full max-w-xs items-center gap-1.5"
              >
                <input
                  type="text"
                  value={manualLyricQuery}
                  onChange={(e) => setManualLyricQuery(e.target.value)}
                  placeholder="Search song lyrics..."
                  className="w-full rounded-full border border-white/15 bg-[#141816] px-3 py-1 text-xs text-[#F2F4F0] placeholder-zinc-500 focus:border-[#D8FF48]/70 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={manualSearching}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#D8FF48] text-[#0A0D0C] transition hover:bg-[#e3ff73] disabled:opacity-50"
                  title="Search lyrics on LRCLIB"
                >
                  {manualSearching ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Subtle bottom fade like Apple Music */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#0B0E0D] to-transparent" />
      </div>
    </section>
  );
}
