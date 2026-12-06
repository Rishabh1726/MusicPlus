import { useEffect, useRef } from 'react';
import WaveSurfer from 'wavesurfer.js';
import { Mic, Drum, Guitar, Sparkles, Volume2, VolumeX } from 'lucide-react';

const STEM_ICONS = {
  vocals: Mic,
  drums: Drum,
  bass: Guitar,
  other: Sparkles,
};

export function StemRow({
  config,
  stemState,
  isAudible,
  peaks,
  duration,
  currentTime,
  onToggleMute,
  onToggleSolo,
  onVolumeChange,
  onSeek,
}) {
  const containerRef = useRef(null);
  const wsRef = useRef(null);
  const onSeekRef = useRef(onSeek);
  onSeekRef.current = onSeek;

  const Icon = STEM_ICONS[config.id] || Sparkles;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !peaks || !duration) return;

    const ws = WaveSurfer.create({
      container,
      backend: 'WebAudio',
      peaks,
      duration,
      height: 68,
      waveColor: config.waveColor,
      progressColor: config.progressColor,
      cursorColor: '#f4f4f5',
      cursorWidth: 2,
      barWidth: 2,
      barGap: 2,
      barRadius: 2,
      normalize: true,
      interact: true,
      dragToSeek: true,
      hideScrollbar: true,
    });

    ws.on('interaction', (newTime) => {
      onSeekRef.current?.(newTime);
    });

    wsRef.current = ws;

    return () => {
      wsRef.current = null;
      ws.destroy();
    };
  }, [peaks, duration, config.waveColor, config.progressColor]);

  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || !duration) return;
    ws.setTime(Math.min(duration, Math.max(0, currentTime)));
  }, [currentTime, duration]);

  const volumePercent = Math.round(stemState.volume * 100);

  return (
    <div
      className={`group flex flex-col gap-3 rounded-xl border p-3.5 transition-colors sm:flex-row sm:items-center sm:gap-4 ${
        isAudible
          ? 'border-zinc-800 bg-zinc-900/75 hover:border-zinc-700/80'
          : 'border-zinc-800/60 bg-zinc-900/35'
      }`}
    >
      {/* Left stem control strip */}
      <div className="flex w-full shrink-0 flex-col gap-2.5 sm:w-60">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-lg border ${config.accentBg} ${config.accentBorder} ${config.accentText}`}
            >
              <Icon className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-zinc-100">{config.label}</span>
                <span
                  className={`h-1.5 w-1.5 rounded-full transition-opacity ${config.dotColor} ${
                    isAudible ? 'opacity-100' : 'opacity-25'
                  }`}
                />
              </div>
              <p className="text-xs text-zinc-400">{config.description}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleMute(config.id)}
              title={`Mute ${config.label}`}
              aria-pressed={stemState.muted}
              className={`flex h-7 w-7 items-center justify-center rounded-md border text-xs font-bold transition ${
                stemState.muted
                  ? 'border-rose-500/60 bg-rose-500/20 text-rose-300'
                  : 'border-zinc-700/80 bg-zinc-800/80 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
              }`}
            >
              M
            </button>
            <button
              type="button"
              onClick={() => onToggleSolo(config.id)}
              title={`Solo ${config.label}`}
              aria-pressed={stemState.solo}
              className={`flex h-7 w-7 items-center justify-center rounded-md border text-xs font-bold transition ${
                stemState.solo
                  ? 'border-amber-400/70 bg-amber-400/20 text-amber-300'
                  : 'border-zinc-700/80 bg-zinc-800/80 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
              }`}
            >
              S
            </button>
          </div>
        </div>

        {/* Volume fader */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onToggleMute(config.id)}
            className="text-zinc-400 transition hover:text-zinc-200"
            title={stemState.muted ? 'Unmute' : 'Mute'}
          >
            {stemState.muted || stemState.volume === 0 ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-400" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </button>
          <input
            type="range"
            min="0"
            max="1.25"
            step="0.01"
            value={stemState.volume}
            onChange={(e) => onVolumeChange(config.id, parseFloat(e.target.value))}
            onDoubleClick={() => onVolumeChange(config.id, 1)}
            aria-label={`${config.label} volume`}
            title="Drag to adjust volume (double-click to reset to 100%)"
            className="stem-slider w-full"
          />
          <span className="w-10 text-right font-mono text-[11px] tabular-nums text-zinc-400">
            {volumePercent}%
          </span>
        </div>
      </div>

      {/* Right waveform display */}
      <div
        className={`relative min-h-[68px] flex-1 overflow-hidden rounded-lg border border-zinc-800/80 bg-zinc-950/70 px-2 py-1 transition-opacity ${
          isAudible ? 'opacity-100' : 'opacity-40'
        }`}
      >
        {!peaks ? (
          <div className="flex h-[68px] items-center justify-center text-xs text-zinc-500">
            Decoding waveform…
          </div>
        ) : (
          <div ref={containerRef} className="w-full cursor-pointer" />
        )}
      </div>
    </div>
  );
}
