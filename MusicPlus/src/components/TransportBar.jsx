import { Play, Pause, RotateCcw, Volume2, VolumeX, SlidersHorizontal } from 'lucide-react';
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
  onTogglePlay,
  onStop,
  onMasterVolumeChange,
  onToggleMasterMute,
  onResetMix,
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900/90 px-4 py-3 shadow-lg shadow-black/20">
      {/* Play / Stop + Timecode */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={!isReady}
          onClick={onTogglePlay}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-violet-500 text-white shadow-md shadow-violet-500/25 transition hover:bg-violet-400 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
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
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700/80 bg-zinc-800/80 text-zinc-300 transition hover:border-zinc-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          title="Stop & return to start"
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        <div className="ml-1 flex items-baseline gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950/80 px-3 py-1.5 font-mono text-sm tabular-nums">
          <span className="text-zinc-100">{formatTime(currentTime)}</span>
          <span className="text-zinc-600">/</span>
          <span className="text-zinc-400">{formatTime(duration)}</span>
        </div>
      </div>

      {/* Master Level + Volume + Reset */}
      <div className="flex flex-wrap items-center gap-4">
        {/* Live output meter */}
        <div className="hidden items-center gap-2 sm:flex" title="Master output level">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Out
          </span>
          <div className="h-2 w-24 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-sky-400 to-violet-400 transition-[width] duration-75"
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
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-800/70 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Reset Mix
        </button>
      </div>
    </div>
  );
}
