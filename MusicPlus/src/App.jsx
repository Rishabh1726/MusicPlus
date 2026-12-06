import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioWaveform,
  Disc3,
  AlertCircle,
  Play,
  Pause,
  X,
} from 'lucide-react';
import { DEMO_TRACK, INITIAL_STEM_STATE, STEM_CONFIGS } from './constants/stems';
import { StemMixerEngine } from './audio/StemMixerEngine';
import { StemRow } from './components/StemRow';
import { TransportBar } from './components/TransportBar';
import { AudiusSearchBar } from './components/AudiusSearchBar';
import { TrackArtwork } from './components/TrackArtwork';
import { formatTrackDuration } from './services/audiusApi';

export default function App() {
  const engineRef = useRef(null);
  const previewAudioRef = useRef(null);

  const [track] = useState(DEMO_TRACK);
  const [previewTrack, setPreviewTrack] = useState(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);
  const [previewError, setPreviewError] = useState(null);
  const [stemStates, setStemStates] = useState(INITIAL_STEM_STATE);
  const [masterVolume, setMasterVolume] = useState(1);
  const [masterMuted, setMasterMuted] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadError, setLoadError] = useState(null);

  const [duration, setDuration] = useState(0);
  const [peaks, setPeaks] = useState({});
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [masterLevel, setMasterLevel] = useState(0);

  // Initialize audio engine once
  useEffect(() => {
    const engine = new StemMixerEngine();
    engine.onTimeUpdate = (t) => setCurrentTime(t);
    engine.onPlayStateChange = (playing) => {
      setIsPlaying(playing);
      if (!playing) setMasterLevel(0);
    };
    engine.onEnded = () => {
      setMasterLevel(0);
    };
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  // Initialize Audius preview audio element once
  useEffect(() => {
    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.preload = 'none';

    const onPlay = () => setIsPreviewPlaying(true);
    const onPause = () => setIsPreviewPlaying(false);
    const onEnded = () => {
      setIsPreviewPlaying(false);
      setPreviewTime(0);
    };
    const onTimeUpdate = () => setPreviewTime(audio.currentTime || 0);
    const onError = () => {
      setIsPreviewPlaying(false);
      setPreviewError('Failed to stream this Audius track. Try another track.');
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('error', onError);
    previewAudioRef.current = audio;

    return () => {
      audio.pause();
      audio.src = '';
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('error', onError);
      previewAudioRef.current = null;
    };
  }, []);

  // Load track stems whenever active track changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    let cancelled = false;
    setIsLoading(true);
    setLoadProgress(0);
    setLoadError(null);
    setPeaks({});
    setDuration(0);
    setCurrentTime(0);

    engine
      .loadStems(track.stems, (progress) => {
        if (!cancelled) setLoadProgress(progress);
      })
      .then((result) => {
        if (cancelled || !result) return;
        setDuration(result.duration);
        setPeaks(result.peaks);
        setIsLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err.message || 'Unable to decode audio stems.');
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [track]);

  // Sync mix state to Web Audio GainNodes
  useEffect(() => {
    engineRef.current?.applyMixState(stemStates, masterVolume, masterMuted);
  }, [stemStates, masterVolume, masterMuted]);

  // Update live output meter while playing
  useEffect(() => {
    if (!isPlaying) return;
    let frameId;
    const pollLevel = () => {
      if (engineRef.current) {
        setMasterLevel(engineRef.current.getMasterLevel());
      }
      frameId = requestAnimationFrame(pollLevel);
    };
    frameId = requestAnimationFrame(pollLevel);
    return () => cancelAnimationFrame(frameId);
  }, [isPlaying]);

  const handleTogglePlay = useCallback(() => {
    if (previewAudioRef.current && !previewAudioRef.current.paused) {
      previewAudioRef.current.pause();
    }
    engineRef.current?.togglePlay();
  }, []);

  const handleSelectAudiusTrack = useCallback((selectedTrack) => {
    const audio = previewAudioRef.current;
    if (!audio) return;

    setPreviewError(null);

    if (previewTrack?.id === selectedTrack.id) {
      if (audio.paused) {
        engineRef.current?.pause();
        audio.play().catch(() => {
          setPreviewError('Playback blocked or unavailable for this stream.');
        });
      } else {
        audio.pause();
      }
      return;
    }

    engineRef.current?.pause();
    setPreviewTrack(selectedTrack);
    setPreviewTime(0);
    audio.src = selectedTrack.streamUrl;
    audio.play().catch(() => {
      setPreviewError('Could not start Audius audio stream.');
    });
  }, [previewTrack]);

  const handleClosePreview = useCallback(() => {
    const audio = previewAudioRef.current;
    if (audio) {
      audio.pause();
      audio.src = '';
    }
    setPreviewTrack(null);
    setIsPreviewPlaying(false);
    setPreviewTime(0);
    setPreviewError(null);
  }, []);

  const handleStop = useCallback(() => {
    engineRef.current?.stop();
  }, []);

  const handleSeek = useCallback((time) => {
    engineRef.current?.seek(time);
  }, []);

  // Spacebar play/pause shortcut
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code !== 'Space') return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      e.preventDefault();
      handleTogglePlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay]);

  const handleToggleMute = useCallback((id) => {
    setStemStates((prev) => ({
      ...prev,
      [id]: { ...prev[id], muted: !prev[id].muted },
    }));
  }, []);

  const handleToggleSolo = useCallback((id) => {
    setStemStates((prev) => {
      const nextSolo = !prev[id].solo;
      return {
        ...prev,
        [id]: {
          ...prev[id],
          solo: nextSolo,
          muted: nextSolo ? false : prev[id].muted,
        },
      };
    });
  }, []);

  const handleVolumeChange = useCallback((id, volume) => {
    setStemStates((prev) => ({
      ...prev,
      [id]: { ...prev[id], volume },
    }));
  }, []);

  const handleResetMix = useCallback(() => {
    setStemStates(INITIAL_STEM_STATE);
    setMasterVolume(1);
    setMasterMuted(false);
  }, []);

  const anySolo = useMemo(
    () => Object.values(stemStates).some((s) => s.solo),
    [stemStates]
  );

  const hasCustomMix = useMemo(() => {
    if (masterVolume !== 1 || masterMuted) return true;
    return Object.values(stemStates).some(
      (s) => s.muted || s.solo || Math.abs(s.volume - 1) > 0.005
    );
  }, [stemStates, masterVolume, masterMuted]);

  const isReady = !isLoading && !loadError && duration > 0;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Subtle ambient background glow */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-gradient-to-b from-violet-600/10 via-sky-500/5 to-transparent" />

      <div className="relative mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-sky-500 text-white shadow-lg shadow-violet-500/20">
              <AudioWaveform className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">MusicPlus</h1>
                <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-300">
                  Phase 1 · Demo Mixer
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Sample-accurate 4-stem Web Audio mixer with synced waveforms
              </p>
            </div>
          </div>

          <AudiusSearchBar
            activePreviewId={previewTrack?.id ?? null}
            isPreviewPlaying={isPreviewPlaying}
            onSelectTrack={handleSelectAudiusTrack}
          />
        </header>

        {/* Active Audius Preview Strip (when user selects a worldwide track) */}
        {previewTrack && (
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-500/35 bg-violet-500/10 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-zinc-800">
                <TrackArtwork
                  src={previewTrack.artworkUrl}
                  alt={previewTrack.title}
                  iconClassName="h-4 w-4"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-300">
                    Audius Preview
                  </span>
                  <span className="truncate text-sm font-semibold text-zinc-100">
                    {previewTrack.title}
                  </span>
                </div>
                <p className="truncate text-xs text-zinc-400">
                  {previewTrack.artist} ·{' '}
                  <span className="font-mono">
                    {formatTrackDuration(previewTime)} / {formatTrackDuration(previewTrack.duration)}
                  </span>
                  <span className="hidden sm:inline">
                    {' '}· Stem splitting connects in Phase 3
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {previewError && (
                <span className="text-xs text-rose-300">{previewError}</span>
              )}
              <button
                type="button"
                onClick={() => handleSelectAudiusTrack(previewTrack)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-400"
              >
                {isPreviewPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5 fill-current" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Play
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleClosePreview}
                title="Close Audius preview"
                className="rounded-lg border border-zinc-700/80 bg-zinc-900/70 p-1.5 text-zinc-400 transition hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </section>
        )}

        {/* Active Track Banner */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/50 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-800 text-violet-400">
              <Disc3 className={`h-5 w-5 ${isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '4s' }} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">{track.title}</h2>
              <p className="text-xs text-zinc-400">{track.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {isLoading ? (
              <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-sky-300">
                Loading stems… {Math.round(loadProgress * 100)}%
              </span>
            ) : loadError ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-rose-300">
                <AlertCircle className="h-3.5 w-3.5" />
                Error loading stems
              </span>
            ) : (
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
                4 Stems Synced
              </span>
            )}
          </div>
        </section>

        {/* Master Transport */}
        <TransportBar
          isPlaying={isPlaying}
          isReady={isReady}
          currentTime={currentTime}
          duration={duration}
          masterVolume={masterVolume}
          masterMuted={masterMuted}
          masterLevel={masterLevel}
          hasCustomMix={hasCustomMix}
          onTogglePlay={handleTogglePlay}
          onStop={handleStop}
          onMasterVolumeChange={setMasterVolume}
          onToggleMasterMute={() => setMasterMuted((m) => !m)}
          onResetMix={handleResetMix}
        />

        {/* Error Banner */}
        {loadError && (
          <div className="flex items-center gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{loadError}</span>
          </div>
        )}

        {/* 4-Stem Mixer Lanes */}
        <main className="flex flex-col gap-3">
          {STEM_CONFIGS.map((config) => {
            const st = stemStates[config.id];
            const isAudible = anySolo ? st.solo && !st.muted : !st.muted;
            return (
              <StemRow
                key={config.id}
                config={config}
                stemState={st}
                isAudible={isAudible}
                peaks={peaks[config.id]}
                duration={duration}
                currentTime={currentTime}
                onToggleMute={handleToggleMute}
                onToggleSolo={handleToggleSolo}
                onVolumeChange={handleVolumeChange}
                onSeek={handleSeek}
              />
            );
          })}
        </main>
      </div>
    </div>
  );
}
