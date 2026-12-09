import { useEffect, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';
import {
  Mic,
  Drum,
  Guitar,
  Sparkles,
  Music,
  Volume2,
  VolumeX,
  Download,
  Loader2,
} from 'lucide-react';

const STEM_ICONS = {
  vocals: Mic,
  drums: Drum,
  bass: Guitar,
  other: Sparkles,
  instrumental: Music,
};

export function StemRow({
  config,
  stemState,
  isAudible,
  peaks,
  duration,
  currentTime,
  isDownloading = false,
  onToggleMute,
  onToggleSolo,
  onVolumeChange,
  onSeek,
  onDownloadStem,
}) {
  const containerRef = useRef(null);
  const wsRef = useRef(null);
  const downloadMenuRef = useRef(null);
  const onSeekRef = useRef(onSeek);
  onSeekRef.current = onSeek;

  const [menuOpen, setMenuOpen] = useState(false);

  const Icon = STEM_ICONS[config.id] || Sparkles;

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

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
      cursorColor: '#d8ff48',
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
      className={`group flex flex-col gap-3 rounded-2xl border p-3.5 transition-colors sm:flex-row sm:items-center sm:gap-4 ${
        isAudible
          ? 'border-white/12 bg-[#111513] hover:border-white/25'
          : 'border-white/5 bg-[#0D100F]'
      }`}
    >
      {/* Left stem control strip */}
      <div className="flex w-full shrink-0 flex-col gap-2.5 sm:w-64">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${config.accentBg} ${config.accentBorder} ${config.accentText}`}
            >
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display truncate text-sm font-bold uppercase tracking-wide text-[#F2F4F0]">
                  {config.label}
                </span>
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full transition-opacity ${config.dotColor} ${
                    isAudible ? 'opacity-100' : 'opacity-25'
                  }`}
                />
              </div>
              <p className="truncate text-xs text-zinc-400">{config.description}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleMute(config.id)}
              title={`Mute ${config.label}`}
              aria-pressed={stemState.muted}
              className={`flex h-7 w-7 items-center justify-center rounded-md border text-xs font-bold transition ${
                stemState.muted
                  ? 'border-rose-400/70 bg-rose-500/20 text-rose-300'
                  : 'border-white/15 bg-[#181D1A] text-zinc-400 hover:border-white/30 hover:text-zinc-100'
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
                  ? 'border-[#D8FF48] bg-[#D8FF48] text-[#0A0D0C]'
                  : 'border-white/15 bg-[#181D1A] text-zinc-400 hover:border-white/30 hover:text-zinc-100'
              }`}
            >
              S
            </button>

            {/* Per-stem Download logo + WAV/MP3 format menu */}
            <div ref={downloadMenuRef} className="relative">
              <button
                type="button"
                disabled={!peaks || isDownloading}
                onClick={() => setMenuOpen((o) => !o)}
                title={`Download ${config.label}`}
                aria-label={`Download ${config.label} stem`}
                aria-expanded={menuOpen}
                className={`flex h-7 w-7 items-center justify-center rounded-md border transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  menuOpen
                    ? 'border-[#D8FF48] bg-[#D8FF48]/15 text-[#D8FF48]'
                    : 'border-white/15 bg-[#181D1A] text-zinc-300 hover:border-[#D8FF48]/60 hover:text-[#D8FF48]'
                }`}
              >
                {isDownloading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D8FF48]" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-full z-40 mt-1.5 flex items-center gap-1 rounded-xl border border-white/15 bg-[#111513]/95 p-1 shadow-xl shadow-black/70 backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onDownloadStem?.(config.id, 'wav');
                    }}
                    className="rounded-lg bg-[#D8FF48] px-2.5 py-1 font-mono text-[11px] font-bold text-[#0A0D0C] transition hover:bg-[#e5ff78]"
                  >
                    WAV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onDownloadStem?.(config.id, 'mp3');
                    }}
                    className="rounded-lg border border-white/12 bg-[#181D1A] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#EAECE8] transition hover:border-[#16C4B6]/60 hover:text-[#16C4B6]"
                  >
                    MP3
                  </button>
                </div>
              )}
            </div>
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
        className={`relative min-h-[68px] flex-1 overflow-hidden rounded-xl border border-white/10 bg-[#0A0D0C]/90 px-2 py-1 transition-opacity ${
          isAudible ? 'opacity-100' : 'opacity-35'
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
