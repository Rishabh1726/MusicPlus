import { useEffect, useRef } from 'react';
import { Film, VolumeX } from 'lucide-react';
import { formatTime } from '../utils/formatTime';

/**
 * Muted video preview synchronized tightly to the multi-stem Web Audio clock.
 */
export function VideoPreviewSync({
  videoUrl,
  title,
  isPlaying,
  currentTime,
  onTogglePlay,
}) {
  const videoRef = useRef(null);

  // Sync play/pause transitions
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (isPlaying) {
      if (Math.abs(video.currentTime - currentTime) > 0.12) {
        video.currentTime = currentTime;
      }
      video.play().catch(() => {});
    } else {
      video.pause();
      if (Math.abs(video.currentTime - currentTime) > 0.06) {
        video.currentTime = currentTime;
      }
    }
  }, [isPlaying]);

  // Sync manual seeks and correct any gradual drift during playback
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const drift = Math.abs(video.currentTime - currentTime);
    const threshold = isPlaying ? 0.22 : 0.05;
    if (drift > threshold) {
      video.currentTime = currentTime;
    }
  }, [currentTime, isPlaying]);

  if (!videoUrl) return null;

  return (
    <section className="flex flex-col gap-2.5 rounded-2xl border border-white/12 bg-[#111513] p-3.5 shadow-lg shadow-black/40 sm:flex-row sm:items-center sm:gap-4">
      <div
        onClick={onTogglePlay}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onTogglePlay?.();
          }
        }}
        title="Click to play/pause video with your custom stem mix"
        className="relative aspect-video w-full shrink-0 cursor-pointer overflow-hidden rounded-xl border border-white/12 bg-black sm:w-64"
      >
        <video
          ref={videoRef}
          src={videoUrl}
          muted
          playsInline
          preload="auto"
          className="h-full w-full object-contain"
        />
        <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/75 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#D8FF48] backdrop-blur-sm">
          <VolumeX className="h-3 w-3" />
          MUTED VIDEO
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <Film className="h-4 w-4 shrink-0 text-[#16C4B6]" />
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#16C4B6]">
            Video-Synced Preview
          </span>
        </div>
        <h3 className="font-display truncate text-sm font-bold uppercase tracking-wide text-[#F2F4F0]">
          {title}
        </h3>
        <p className="text-xs text-zinc-400">
          Playing original video muted in lockstep with your active stem mix (
          <span className="font-mono text-zinc-200">{formatTime(currentTime)}</span>
          ). Mute Vocals or solo Drums below to preview your remix, then use{' '}
          <span className="text-[#D8FF48]">Export Video</span>.
        </p>
      </div>
    </section>
  );
}
