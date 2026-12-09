import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  SlidersHorizontal,
  Download,
  Film,
  Loader2,
} from 'lucide-react';
import { formatTime } from '../utils/formatTime';

export function TransportBar({
  isPlaying,
  isReady,
  currentTime,
  duration,
  masterVolume,
  masterMuted,
  masterLevel,
  hasCustomMix,
  hasVideo = false,
  isExportingMix = false,
  isExportingVideo = false,
  onTogglePlay,
  onStop,
  onMasterVolumeChange,
  onToggleMasterMute,
  onResetMix,
  onExportMix,
  onExportVideo,
}) {
  const menuRef = useRef(null);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    if (!exportOpen) return;
    const onPointerDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setExportOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setExportOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [exportOpen]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/12 bg-[#111513] px-4 py-3 shadow-lg shadow-black/40">
      {/* Play / Stop + Timecode */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={!isReady}
          onClick={onTogglePlay}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#D8FF48] text-[#0A0D0C] shadow-[0_0_20px_rgba(216,255,72,0.28)] transition hover:bg-[#e3ff73] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
        >
          {isPlaying ? (
            <Pause className="h-5 w-5 fill-current" />
          ) : (
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          )}
        </button>

        <button
          type="button"
          disabled={!isReady}
          onClick={onStop}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#181D1A] text-zinc-300 transition hover:border-white/30 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          title="Stop & return to start"
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        <div className="ml-1 flex items-baseline gap-1.5 rounded-full border border-white/12 bg-[#0A0D0C] px-3.5 py-1.5 font-mono text-sm tabular-nums">
          <span className="text-[#D8FF48]">{formatTime(currentTime)}</span>
          <span className="text-zinc-600">/</span>
          <span className="text-zinc-400">{formatTime(duration)}</span>
        </div>
      </div>

      {/* Master Level + Volume + Reset + Export Mix */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Live output meter */}
        <div className="hidden items-center gap-2 sm:flex" title="Master output level">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
            Out
          </span>
          <div className="h-2 w-24 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#16C4B6] to-[#D8FF48] transition-[width] duration-75"
              style={{ width: `${Math.round(masterLevel * 100)}%` }}
            />
          </div>
        </div>

        {/* Master volume */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMasterMute}
            className="text-zinc-400 transition hover:text-zinc-100"
            title={masterMuted ? 'Unmute master' : 'Mute master'}
          >
            {masterMuted || masterVolume === 0 ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={masterVolume}
            onChange={(e) => onMasterVolumeChange(parseFloat(e.target.value))}
            aria-label="Master volume"
            className="stem-slider w-24"
          />
          <span className="w-9 text-right font-mono text-xs tabular-nums text-zinc-400">
            {Math.round(masterVolume * 100)}%
          </span>
        </div>

        <button
          type="button"
          disabled={!hasCustomMix}
          onClick={onResetMix}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#181D1A] px-3.5 py-1.5 text-xs font-medium uppercase tracking-wider text-zinc-200 transition hover:border-[#D8FF48]/60 hover:text-[#D8FF48] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Reset Mix
        </button>

        {/* Export custom mix button */}
        <div ref={menuRef} className="relative">
          <button
            type="button"
            disabled={!isReady || isExportingMix}
            onClick={() => setExportOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#EAECE8] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-[#0A0D0C] transition hover:bg-[#D8FF48] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isExportingMix ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            {isExportingMix ? 'Exporting…' : 'Export Mix'}
          </button>

          {exportOpen && (
            <div className="absolute right-0 top-full z-40 mt-1.5 flex items-center gap-1 rounded-xl border border-white/15 bg-[#111513]/95 p-1 shadow-xl shadow-black/70 backdrop-blur-md">
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  onExportMix?.('wav');
                }}
                className="rounded-lg bg-[#D8FF48] px-2.5 py-1 font-mono text-[11px] font-bold text-[#0A0D0C] transition hover:bg-[#e5ff78]"
              >
                WAV
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  onExportMix?.('mp3');
                }}
                className="rounded-lg border border-white/12 bg-[#181D1A] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#EAECE8] transition hover:border-[#16C4B6]/60 hover:text-[#16C4B6]"
              >
                MP3
              </button>
            </div>
          )}
        </div>

        {/* Export remixed video button (when uploaded source is a video) */}
        {hasVideo && (
          <button
            type="button"
            disabled={!isReady || isExportingVideo || isExportingMix}
            onClick={onExportVideo}
            title="Render custom stem mix and export new video"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D8FF48]/60 bg-[#D8FF48]/15 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-[#D8FF48] transition hover:bg-[#D8FF48] hover:text-[#0A0D0C] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isExportingVideo ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Film className="h-3.5 w-3.5" />
            )}
            {isExportingVideo ? 'Rendering Video…' : 'Export Video'}
          </button>
        )}
      </div>
    </div>
  );
}
