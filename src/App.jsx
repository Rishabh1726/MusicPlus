import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Disc3,
  AlertCircle,
  Loader2,
  Upload,
} from 'lucide-react';
import { MusicPlusLogo } from './components/MusicPlusLogo';
import {
  INITIAL_STEM_STATE,
  STEM_CONFIGS,
  TWO_STEM_CONFIGS,
} from './constants/stems';
import { StemMixerEngine, extractWaveformPeaks } from './audio/StemMixerEngine';
import { triggerBlobDownload } from './audio/wavEncoder';
import { StemRow } from './components/StemRow';
import { TransportBar } from './components/TransportBar';
import { AudiusSearchBar } from './components/AudiusSearchBar';
import { ClipSelectorPanel } from './components/ClipSelectorPanel';
import { SeparationModeSelector } from './components/SeparationModeSelector';
import { VideoUploadPanel } from './components/VideoUploadPanel';
import { VideoPreviewSync } from './components/VideoPreviewSync';
import {
  remuxVideoWithAudio,
  transcodeWavBlobToMp3,
} from './services/ffmpegExtractor';
import { fetchLyricsForTrack } from './services/lyricsApi';
import { separateAudioToStems } from './services/stemSeparator';

function combinePeakChannels(channelSets) {
  const validSets = channelSets.filter((ch) => ch && ch.length > 0);
  if (validSets.length === 0) return null;
  const numChannels = Math.min(2, validSets[0].length);
  const len = validSets[0][0].length;
  return Array.from({ length: numChannels }, (_, chIdx) => {
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      let sum = 0;
      for (const set of validSets) {
        sum += set[chIdx]?.[i] ?? set[0]?.[i] ?? 0;
      }
      out[i] = Math.max(-1, Math.min(1, sum / validSets.length));
    }
    return out;
  });
}

const DEFAULT_ALL_STEM_STATE = {
  ...INITIAL_STEM_STATE,
  instrumental: { volume: 1, muted: false, solo: false },
};

export default function App() {
  const engineRef = useRef(null);
  const previewAudioRef = useRef(null);

  const [previewTrack, setPreviewTrack] = useState(null);
  const [extractedAudio, setExtractedAudio] = useState(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);
  const [previewError, setPreviewError] = useState(null);

  const [clipStart, setClipStart] = useState(0);
  const [clipDuration, setClipDuration] = useState(30);
  const [appliedClip, setAppliedClip] = useState(null);
  const [searchOpenTrigger, setSearchOpenTrigger] = useState(0);
  const [lyricsState, setLyricsState] = useState({
    type: 'none',
    lines: [],
    loading: false,
  });

  const clipBoundsRef = useRef({ start: 0, end: 30, loopMixer: false });

  // Stem separation & mixer state
  const [separationMode, setSeparationMode] = useState('4-stems');
  const [separatedTrack, setSeparatedTrack] = useState(null);
  const [isSeparating, setIsSeparating] = useState(false);
  const [separationStatus, setSeparationStatus] = useState('');
  const [separationProgress, setSeparationProgress] = useState(0);
  const [separationError, setSeparationError] = useState(null);

  const [stemStates, setStemStates] = useState(DEFAULT_ALL_STEM_STATE);
  const [masterVolume, setMasterVolume] = useState(1);
  const [masterMuted, setMasterMuted] = useState(false);

  const [isDecodingStems, setIsDecodingStems] = useState(false);
  const [decodeProgress, setDecodeProgress] = useState(0);
  const [decodeError, setDecodeError] = useState(null);
  const [downloadingStemId, setDownloadingStemId] = useState(null);
  const [isExportingMix, setIsExportingMix] = useState(false);
  const [isExportingVideo, setIsExportingVideo] = useState(false);

  const [duration, setDuration] = useState(0);
  const [peaks, setPeaks] = useState({});
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [masterLevel, setMasterLevel] = useState(0);

  // Initialize audio engine once
  useEffect(() => {
    const engine = new StemMixerEngine();
    engine.onTimeUpdate = (t) => {
      setCurrentTime(t);
      const bounds = clipBoundsRef.current;
      if (bounds.loopMixer && engine.isPlaying && t >= bounds.end - 0.03) {
        engine.seek(bounds.start);
      }
    };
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

  // Initialize single-track preview audio element once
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
    const onTimeUpdate = () => {
      const t = audio.currentTime || 0;
      const bounds = clipBoundsRef.current;
      if (!audio.paused && bounds.end > bounds.start && t >= bounds.end) {
        audio.currentTime = bounds.start;
        setPreviewTime(bounds.start);
        return;
      }
      setPreviewTime(t);
    };
    const onError = () => {
      setIsPreviewPlaying(false);
      setPreviewError('Failed to play this audio source.');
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

  // Load separated stem URLs into Web Audio mixer whenever separatedTrack changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    if (!separatedTrack?.stems) {
      engine.stop();
      setPeaks({});
      setDuration(0);
      setCurrentTime(0);
      setIsDecodingStems(false);
      setDecodeError(null);
      return;
    }

    let cancelled = false;
    setIsDecodingStems(true);
    setDecodeProgress(0);
    setDecodeError(null);
    setPeaks({});
    setDuration(0);
    setCurrentTime(0);

    engine
      .loadStems(separatedTrack.stems, (progress) => {
        if (!cancelled) setDecodeProgress(progress);
      })
      .then((result) => {
        if (cancelled || !result) return;
        setDuration(result.duration);
        setPeaks(result.peaks);
        setIsDecodingStems(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setDecodeError(err.message || 'Unable to decode separated stems.');
        setIsDecodingStems(false);
      });

    return () => {
      cancelled = true;
    };
  }, [separatedTrack]);

  // Fetch synced lyrics whenever active song changes
  useEffect(() => {
    if (!previewTrack) {
      setLyricsState({ type: 'none', lines: [], loading: false });
      return;
    }

    const controller = new AbortController();
    setLyricsState({ type: 'none', lines: [], loading: true });

    fetchLyricsForTrack({
      title: previewTrack.title,
      artist: previewTrack.artist,
      duration: previewTrack.duration,
      signal: controller.signal,
    })
      .then((res) => {
        if (!controller.signal.aborted) {
          setLyricsState({ ...res, loading: false });
        }
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setLyricsState({ type: 'none', lines: [], loading: false });
      });

    return () => controller.abort();
  }, [previewTrack]);

  // Revoke extracted audio and video blob URLs on unmount or replacement
  useEffect(() => {
    const audioUrl = extractedAudio?.audioUrl;
    const videoUrl = extractedAudio?.videoUrl;
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [extractedAudio?.audioUrl, extractedAudio?.videoUrl]);

  const hasSingleAudio = Boolean(previewTrack || extractedAudio);

  const activeTotalDuration = extractedAudio
    ? Math.max(1, extractedAudio.duration || 16)
    : previewTrack
      ? Math.max(1, previewTrack.duration || 180)
      : Math.max(1, duration || 16);
  const effectiveClipDuration = Math.min(clipDuration, activeTotalDuration);
  const clampedClipStart = Math.max(
    0,
    Math.min(clipStart, Math.max(0, activeTotalDuration - effectiveClipDuration))
  );
  const clipEnd = Math.min(activeTotalDuration, clampedClipStart + effectiveClipDuration);

  useEffect(() => {
    clipBoundsRef.current = {
      start: clampedClipStart,
      end: clipEnd,
      loopMixer: Boolean(
        separatedTrack && appliedClip && appliedClip.trackId === separatedTrack.id
      ),
    };
  }, [clampedClipStart, clipEnd, appliedClip, separatedTrack]);

  // Sync mix state to Web Audio GainNodes
  useEffect(() => {
    engineRef.current?.applyMixState(
      stemStates,
      masterVolume,
      masterMuted,
      false,
      separationMode
    );
  }, [stemStates, masterVolume, masterMuted, separationMode]);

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
    clipBoundsRef.current.loopMixer = Boolean(
      separatedTrack && appliedClip && appliedClip.trackId === separatedTrack.id
    );
    engineRef.current?.togglePlay();
  }, [appliedClip, separatedTrack]);

  const handleSelectAudiusTrack = useCallback(
    (selectedTrack) => {
      const audio = previewAudioRef.current;
      if (!audio) return;

      setPreviewError(null);
      setSeparationError(null);

      if (previewTrack?.id === selectedTrack.id) {
        if (audio.paused) {
          engineRef.current?.pause();
          if (audio.currentTime < clampedClipStart || audio.currentTime >= clipEnd) {
            audio.currentTime = clampedClipStart;
          }
          audio.play().catch(() => {
            setPreviewError('Playback blocked or unavailable for this stream.');
          });
        } else {
          audio.pause();
        }
        return;
      }

      const nextDur = Math.min(30, selectedTrack.duration || 30);
      engineRef.current?.pause();
      setExtractedAudio(null);
      setPreviewTrack(selectedTrack);
      setClipStart(0);
      setClipDuration(nextDur);
      setAppliedClip(null);
      setPreviewTime(0);
      audio.src = selectedTrack.streamUrl;
      audio.play().catch(() => {
        setPreviewError('Could not start Audius audio stream.');
      });
    },
    [previewTrack, clampedClipStart, clipEnd]
  );

  const handleVideoExtracted = useCallback(async (result) => {
    const audio = previewAudioRef.current;
    engineRef.current?.stop();
    setSeparatedTrack(null);
    setSeparationError(null);
    setPreviewTrack(null);
    setPreviewError(null);
    setAppliedClip(null);
    setClipStart(0);

    const nextDur =
      result.duration <= 20
        ? Math.min(8, Math.max(4, Math.round(result.duration)))
        : Math.min(30, Math.round(result.duration));
    setClipDuration(nextDur);
    setPreviewTime(0);

    let extractedPeaks = null;
    try {
      const ctx = engineRef.current?.ensureContext();
      const sourceBlob = result.wavBlob || result.audioBlob;
      if (ctx && sourceBlob) {
        const arrayBuf = await sourceBlob.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf);
        extractedPeaks = extractWaveformPeaks(decoded);
        if (!result.duration && decoded.duration) {
          result.duration = decoded.duration;
        }
      }
    } catch {
      extractedPeaks = null;
    }

    setExtractedAudio({ ...result, peaks: extractedPeaks });

    if (audio && result.audioUrl) {
      audio.pause();
      audio.src = result.audioUrl;
      audio.currentTime = 0;
    }
  }, []);

  const handleClearMedia = useCallback(() => {
    const audio = previewAudioRef.current;
    if (audio) {
      audio.pause();
      audio.src = '';
    }
    engineRef.current?.stop();
    setPreviewTrack(null);
    setExtractedAudio(null);
    setSeparatedTrack(null);
    setSeparationError(null);
    setIsPreviewPlaying(false);
    setPreviewTime(0);
    setPreviewError(null);
    setClipStart(0);
    setClipDuration(30);
    setAppliedClip(null);
  }, []);

  const handleSeparateStems = useCallback(async () => {
    if (isSeparating) return;
    if (!extractedAudio && !previewTrack) return;

    setSeparationError(null);
    setIsSeparating(true);
    setSeparationStatus('Preparing audio for Demucs AI…');
    setSeparationProgress(0.1);

    try {
      if (previewAudioRef.current && !previewAudioRef.current.paused) {
        previewAudioRef.current.pause();
      }
      engineRef.current?.stop();

      const stems = await separateAudioToStems({
        audioBlob: extractedAudio?.audioBlob || extractedAudio?.wavBlob || null,
        audioUrl: previewTrack?.streamUrl || null,
        onStatus: (msg, pct) => {
          setSeparationStatus(msg);
          setSeparationProgress(pct);
        },
      });

      setSeparationStatus('Loading separated stems into mixer…');
      setSeparationProgress(0.92);

      const title = extractedAudio
        ? extractedAudio.baseName
        : previewTrack.title;
      const subtitle = extractedAudio
        ? `Separated from ${extractedAudio.sourceName}`
        : `Separated from Audius · ${previewTrack.artist}`;

      setStemStates(DEFAULT_ALL_STEM_STATE);
      setSeparatedTrack({
        id: `sep_${Date.now()}`,
        title,
        subtitle,
        stems,
      });
    } catch (err) {
      setSeparationError(
        err?.message || 'Stem separation failed. Please try again.'
      );
    } finally {
      setIsSeparating(false);
      setSeparationStatus('');
      setSeparationProgress(0);
    }
  }, [isSeparating, extractedAudio, previewTrack]);

  const handleClipStartChange = useCallback(
    (nextStart) => {
      setClipStart(nextStart);
      if (hasSingleAudio) {
        const audio = previewAudioRef.current;
        if (audio) {
          const nextEnd = nextStart + effectiveClipDuration;
          if (
            !isPreviewPlaying ||
            audio.currentTime < nextStart ||
            audio.currentTime > nextEnd
          ) {
            audio.currentTime = nextStart;
            setPreviewTime(nextStart);
          }
        }
      } else {
        const engine = engineRef.current;
        if (engine) {
          const nextEnd = nextStart + effectiveClipDuration;
          const now = engine.getCurrentTime();
          if (!engine.isPlaying || now < nextStart || now > nextEnd) {
            engine.seek(nextStart);
          }
        }
      }
    },
    [hasSingleAudio, effectiveClipDuration, isPreviewPlaying]
  );

  const handleClipDurationChange = useCallback(
    (nextDur) => {
      setClipDuration(nextDur);
      const maxStart = Math.max(
        0,
        activeTotalDuration - Math.min(nextDur, activeTotalDuration)
      );
      if (clipStart > maxStart) {
        setClipStart(maxStart);
      }
    },
    [activeTotalDuration, clipStart]
  );

  const handleClipTogglePlay = useCallback(() => {
    if (hasSingleAudio) {
      const audio = previewAudioRef.current;
      if (!audio) return;
      if (audio.paused) {
        engineRef.current?.pause();
        if (audio.currentTime < clampedClipStart || audio.currentTime >= clipEnd) {
          audio.currentTime = clampedClipStart;
        }
        audio.play().catch(() => {
          setPreviewError('Playback blocked or unavailable for this audio.');
        });
      } else {
        audio.pause();
      }
      return;
    }
    if (previewAudioRef.current && !previewAudioRef.current.paused) {
      previewAudioRef.current.pause();
    }
    const engine = engineRef.current;
    if (!engine) return;
    clipBoundsRef.current.loopMixer = true;
    if (!engine.isPlaying) {
      const t = engine.getCurrentTime();
      if (t < clampedClipStart || t >= clipEnd - 0.05) {
        engine.seek(clampedClipStart);
      }
    }
    engine.togglePlay();
  }, [hasSingleAudio, clampedClipStart, clipEnd]);

  const handleConfirmClip = useCallback(
    (clip) => {
      setAppliedClip(clip);
      if (hasSingleAudio) {
        const audio = previewAudioRef.current;
        if (audio) {
          audio.currentTime = clip.start;
          setPreviewTime(clip.start);
        }
      } else {
        engineRef.current?.seek(clip.start);
      }
    },
    [hasSingleAudio]
  );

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
      if (separatedTrack && duration > 0) {
        handleTogglePlay();
      } else if (hasSingleAudio) {
        handleClipTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    separatedTrack,
    duration,
    hasSingleAudio,
    handleTogglePlay,
    handleClipTogglePlay,
  ]);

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
    setStemStates(DEFAULT_ALL_STEM_STATE);
    setMasterVolume(1);
    setMasterMuted(false);
  }, []);

  const exportWavOrMp3 = useCallback(
    async (renderWavFn, suffix, format) => {
      const baseTitle = (separatedTrack?.title || 'musicplus')
        .replace(/[^a-z0-9_-]+/gi, '_')
        .replace(/^_+|_+$/g, '') || 'musicplus';
      const wavBlob = await renderWavFn();
      const outBlob =
        format === 'mp3' ? await transcodeWavBlobToMp3(wavBlob) : wavBlob;
      triggerBlobDownload(outBlob, `${baseTitle}_${suffix}.${format}`);
    },
    [separatedTrack?.title]
  );

  const handleDownloadStem = useCallback(
    async (stemId, format = 'wav') => {
      const engine = engineRef.current;
      if (!engine || downloadingStemId) return;
      setDecodeError(null);
      setDownloadingStemId(stemId);
      try {
        await exportWavOrMp3(
          () => engine.renderStemToWavBlob(stemId),
          stemId,
          format
        );
      } catch (err) {
        setDecodeError(err?.message || `Failed to export ${stemId} stem.`);
      } finally {
        setDownloadingStemId(null);
      }
    },
    [downloadingStemId, exportWavOrMp3]
  );

  const handleExportMix = useCallback(
    async (format = 'wav') => {
      const engine = engineRef.current;
      if (!engine || isExportingMix) return;
      setDecodeError(null);
      setIsExportingMix(true);
      try {
        await exportWavOrMp3(() => engine.renderMixToWavBlob(), 'mix', format);
      } catch (err) {
        setDecodeError(err?.message || 'Failed to export custom mix.');
      } finally {
        setIsExportingMix(false);
      }
    },
    [isExportingMix, exportWavOrMp3]
  );

  const handleExportVideo = useCallback(async () => {
    const engine = engineRef.current;
    const videoFile = extractedAudio?.videoFile;
    if (!engine || !videoFile || isExportingVideo) return;

    setDecodeError(null);
    setIsExportingVideo(true);
    try {
      const mixWavBlob = await engine.renderMixToWavBlob();
      const { blob, ext } = await remuxVideoWithAudio(videoFile, mixWavBlob);
      const baseTitle =
        (separatedTrack?.title || extractedAudio.baseName || 'musicplus')
          .replace(/[^a-z0-9_-]+/gi, '_')
          .replace(/^_+|_+$/g, '') || 'musicplus';
      triggerBlobDownload(blob, `${baseTitle}_remixed.${ext}`);
    } catch (err) {
      setDecodeError(err?.message || 'Failed to export remixed video.');
    } finally {
      setIsExportingVideo(false);
    }
  }, [extractedAudio, isExportingVideo, separatedTrack?.title]);

  const activeStemConfigs = useMemo(
    () => (separationMode === '2-stems' ? TWO_STEM_CONFIGS : STEM_CONFIGS),
    [separationMode]
  );

  const anySolo = useMemo(
    () => activeStemConfigs.some((cfg) => stemStates[cfg.id]?.solo),
    [activeStemConfigs, stemStates]
  );

  const hasCustomMix = useMemo(() => {
    if (masterVolume !== 1 || masterMuted) return true;
    return activeStemConfigs.some((cfg) => {
      const s = stemStates[cfg.id];
      return s && (s.muted || s.solo || Math.abs(s.volume - 1) > 0.005);
    });
  }, [activeStemConfigs, stemStates, masterVolume, masterMuted]);

  const instrumentalPeaks = useMemo(
    () => combinePeakChannels([peaks.drums, peaks.bass, peaks.other]),
    [peaks]
  );

  const separatedMixPeaks = useMemo(
    () => combinePeakChannels([peaks.vocals, peaks.drums, peaks.bass, peaks.other]),
    [peaks]
  );

  const activeClipSong = useMemo(() => {
    if (extractedAudio) {
      return {
        id: `extracted-${extractedAudio.baseName}`,
        title: extractedAudio.baseName,
        artist: extractedAudio.isExtractedFromVideo
          ? 'Extracted Video Audio · WAV'
          : 'Uploaded Audio File',
        duration: extractedAudio.duration || 16,
        artworkUrl: null,
        isDemo: false,
      };
    }
    if (previewTrack) {
      return {
        id: previewTrack.id,
        title: previewTrack.title,
        artist: previewTrack.artist,
        duration: previewTrack.duration || 180,
        artworkUrl: previewTrack.artworkUrl,
        isDemo: false,
      };
    }
    return null;
  }, [extractedAudio, previewTrack]);

  const isMixerReady = Boolean(separatedTrack) && !isDecodingStems && !decodeError && duration > 0;

  return (
    <div className="poster-grid-bg min-h-screen bg-[#0A0D0C] text-[#F2F4F0]">
      {/* Subtle acid-lime & teal ambient glow */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-gradient-to-b from-[#D8FF48]/7 via-[#16C4B6]/4 to-transparent" />

      <div className="relative mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/12 pb-5">
          <MusicPlusLogo />

          <AudiusSearchBar
            activePreviewId={previewTrack?.id ?? null}
            isPreviewPlaying={isPreviewPlaying}
            openTrigger={searchOpenTrigger}
            onSelectTrack={handleSelectAudiusTrack}
          />
        </header>

        {/* Upload Video or Audio */}
        <VideoUploadPanel
          extractedAudio={extractedAudio}
          isSeparating={isSeparating}
          onExtracted={handleVideoExtracted}
          onClearExtracted={handleClearMedia}
        />

        {/* Separation Error Banner */}
        {separationError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{separationError}</span>
            </div>
            <button
              type="button"
              onClick={() => setSeparationError(null)}
              className="rounded-full border border-rose-400/30 px-2.5 py-0.5 text-[11px] font-medium hover:bg-rose-500/20"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Clip Selector + Right-Side Lyrics Panel (shown when user uploads media or picks a track) */}
        {activeClipSong && (
          <div className="flex flex-col gap-2">
            {previewError && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{previewError}</span>
              </div>
            )}

            <ClipSelectorPanel
              activeSong={activeClipSong}
              audioPeaks={
                extractedAudio?.peaks ||
                (separatedTrack ? separatedMixPeaks : null)
              }
              clipStart={clampedClipStart}
              clipDuration={effectiveClipDuration}
              currentTime={hasSingleAudio ? previewTime : currentTime}
              isPlaying={hasSingleAudio ? isPreviewPlaying : isPlaying}
              lyricsState={lyricsState}
              separationMode={separationMode}
              isSeparating={isSeparating}
              hasSeparatedStems={Boolean(separatedTrack)}
              onLyricsUpdate={(next) => setLyricsState({ ...next, loading: false })}
              onClipStartChange={handleClipStartChange}
              onClipDurationChange={handleClipDurationChange}
              onTogglePlay={handleClipTogglePlay}
              onOpenNewSong={() => setSearchOpenTrigger((n) => n + 1)}
              onSeparateStems={handleSeparateStems}
              onClearTrack={previewTrack && !extractedAudio ? handleClearMedia : null}
            />

            {isSeparating && (
              <div className="flex flex-col gap-2 rounded-xl border border-[#D8FF48]/30 bg-[#111513] px-4 py-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-medium text-[#D8FF48]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {separationStatus || 'Separating stems with Demucs AI…'}
                  </span>
                  <span className="font-mono text-zinc-300">
                    {Math.round((separationProgress || 0.2) * 100)}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#D8FF48] to-[#16C4B6] transition-[width] duration-300"
                    style={{
                      width: `${Math.max(10, Math.round((separationProgress || 0.2) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* 4-Part vs 2-Part Separation Mode Selector */}
        <SeparationModeSelector
          mode={separationMode}
          onChange={setSeparationMode}
        />

        {/* Stem Mixer Section */}
        {separatedTrack ? (
          <>
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-[#111513] px-4 py-3">
              <div className="flex items-center gap-3.5">
                <div className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#0A0D0C] text-[#D8FF48]">
                  <Disc3
                    className={`h-6 w-6 ${isPlaying ? 'animate-spin' : ''}`}
                    style={{ animationDuration: '4s' }}
                  />
                </div>
                <div>
                  <h2 className="font-display text-sm font-bold uppercase tracking-wide text-[#F2F4F0]">
                    {separatedTrack.title}
                  </h2>
                  <p className="text-xs text-zinc-400">{separatedTrack.subtitle}</p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs">
                {isDecodingStems ? (
                  <span className="rounded-full border border-[#16C4B6]/40 bg-[#16C4B6]/10 px-3 py-1 font-mono text-[11px] text-[#16C4B6]">
                    Decoding stems… {Math.round(decodeProgress * 100)}%
                  </span>
                ) : decodeError ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/10 px-3 py-1 text-rose-300">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Error decoding stems
                  </span>
                ) : (
                  <span className="rounded-full border border-[#D8FF48]/40 bg-[#D8FF48]/10 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#D8FF48]">
                    ● {separationMode === '2-stems' ? '2 Stems Synced' : '4 Stems Synced'}
                  </span>
                )}
              </div>
            </section>

            <TransportBar
              isPlaying={isPlaying}
              isReady={isMixerReady}
              currentTime={currentTime}
              duration={duration}
              masterVolume={masterVolume}
              masterMuted={masterMuted}
              masterLevel={masterLevel}
              hasCustomMix={hasCustomMix}
              hasVideo={Boolean(extractedAudio?.videoFile)}
              isExportingMix={isExportingMix}
              isExportingVideo={isExportingVideo}
              onTogglePlay={handleTogglePlay}
              onStop={handleStop}
              onMasterVolumeChange={setMasterVolume}
              onToggleMasterMute={() => setMasterMuted((m) => !m)}
              onResetMix={handleResetMix}
              onExportMix={handleExportMix}
              onExportVideo={handleExportVideo}
            />

            {extractedAudio?.videoUrl && isMixerReady && (
              <VideoPreviewSync
                videoUrl={extractedAudio.videoUrl}
                title={separatedTrack.title}
                isPlaying={isPlaying}
                currentTime={currentTime}
                onTogglePlay={handleTogglePlay}
              />
            )}

            {decodeError && (
              <div className="flex items-center gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{decodeError}</span>
              </div>
            )}

            <main className="flex flex-col gap-3">
              {activeStemConfigs.map((config) => {
                const st = stemStates[config.id];
                const isAudible = anySolo ? st.solo && !st.muted : !st.muted;
                const rowPeaks =
                  config.id === 'instrumental' ? instrumentalPeaks : peaks[config.id];
                return (
                  <StemRow
                    key={config.id}
                    config={config}
                    stemState={st}
                    isAudible={isAudible}
                    peaks={rowPeaks}
                    duration={duration}
                    currentTime={currentTime}
                    isDownloading={downloadingStemId === config.id}
                    onToggleMute={handleToggleMute}
                    onToggleSolo={handleToggleSolo}
                    onVolumeChange={handleVolumeChange}
                    onSeek={handleSeek}
                    onDownloadStem={handleDownloadStem}
                  />
                );
              })}
            </main>
          </>
        ) : (
          <section className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#111513]/70 px-6 py-10 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/12 bg-[#161B19] text-[#D8FF48]">
              <Upload className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[#F2F4F0]">
                {hasSingleAudio
                  ? 'Ready to Separate Stems'
                  : 'Upload Your Video or Audio to Mix'}
              </h2>
              <p className="mt-1 max-w-md text-xs text-zinc-400">
                {hasSingleAudio
                  ? 'Click the acid-lime Separate button above to split your track into isolated stems and load the multi-track mixer.'
                  : 'Drop an MP4, MOV, WebM, MP3, or WAV file above (or search Audius top-right), then separate it into 4 or 2 synced stems.'}
              </p>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
