import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  Bookmark,
  Play,
  Pause,
  Loader2,
  TrendingUp,
} from 'lucide-react';
import { TrackArtwork } from './TrackArtwork';
import {
  fetchTrendingTracks,
  searchAudiusTracks,
  formatPlayCount,
  formatTrackDuration,
} from '../services/audiusApi';

const FILTER_TABS = [
  { id: 'trending', label: 'Trending', genre: '' },
  { id: 'electronic', label: 'Electronic', genre: 'Electronic' },
  { id: 'hiphop', label: 'Hip-Hop', genre: 'Hip-Hop/Rap' },
  { id: 'saved', label: 'Saved', genre: null },
];

const SAVED_STORAGE_KEY = 'musicplus_saved_audius_tracks_v1';

function loadSavedTracks() {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function AudiusSearchBar({
  activePreviewId,
  isPreviewPlaying,
  openTrigger = 0,
  onSelectTrack,
}) {
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState('trending');
  const [tracks, setTracks] = useState([]);
  const [savedTracks, setSavedTracks] = useState(loadSavedTracks);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Allow external trigger (e.g. "New song" button) to open and focus search
  useEffect(() => {
    if (openTrigger > 0) {
      setIsOpen(true);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [openTrigger]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        inputRef.current?.blur();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Persist saved tracks
  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedTracks));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedTracks]);

  const savedIds = useMemo(
    () => new Set(savedTracks.map((t) => t.id)),
    [savedTracks]
  );

  // Fetch Audius tracks when dropdown opens, tab changes, or query changes
  useEffect(() => {
    if (!isOpen) return;
    if (activeTab === 'saved' && !query.trim()) {
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    const delay = query.trim() ? 300 : 0;

    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        let data;
        if (query.trim()) {
          data = await searchAudiusTracks(query, { limit: 15, signal: controller.signal });
        } else {
          const tab = FILTER_TABS.find((t) => t.id === activeTab);
          data = await fetchTrendingTracks({
            genre: tab?.genre || '',
            limit: 15,
            signal: controller.signal,
          });
        }
        if (!controller.signal.aborted) {
          setTracks(data);
        }
      } catch (err) {
        if (err.name === 'AbortError') return;
        setError('Could not reach Audius catalog. Try again.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, activeTab, query]);

  const toggleSaveTrack = (e, track) => {
    e.stopPropagation();
    setSavedTracks((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      if (exists) {
        return prev.filter((t) => t.id !== track.id);
      }
      return [track, ...prev];
    });
  };

  const displayedTracks =
    activeTab === 'saved' && !query.trim() ? savedTracks : tracks;

  return (
    <div ref={containerRef} className="relative w-full sm:w-80">
      {/* Compact top-right search bar */}
      <div
        className={`flex items-center gap-2 rounded-full border px-3.5 py-2 transition ${
          isOpen
            ? 'border-[#D8FF48]/70 bg-[#121614] ring-2 ring-[#D8FF48]/20'
            : 'border-white/15 bg-[#121614] hover:border-white/30'
        }`}
      >
        <Search className="h-4 w-4 shrink-0 text-zinc-400" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          placeholder="Search..."
          aria-label="Search worldwide music on Audius"
          className="w-full bg-transparent text-sm text-[#F2F4F0] placeholder-zinc-500 focus:outline-none"
        />
        {loading ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#D8FF48]" />
        ) : query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="rounded-full p-0.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span className="hidden shrink-0 rounded-full border border-white/15 bg-[#191E1C] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 sm:inline-block">
            Audius
          </span>
        )}
      </div>

      {/* Dropdown track picker */}
      {isOpen && (
        <div className="absolute right-0 top-full z-50 mt-2 w-full min-w-[320px] overflow-hidden rounded-2xl border border-white/15 bg-[#111513]/95 shadow-2xl shadow-black/80 backdrop-blur-xl sm:w-[400px]">
          {/* Filter pill tabs */}
          <div className="flex items-center gap-1.5 border-b border-white/10 px-3.5 py-2.5">
            {FILTER_TABS.map((tab) => {
              const isSelected = activeTab === tab.id && !query.trim();
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setActiveTab(tab.id);
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    isSelected
                      ? 'bg-[#D8FF48] text-[#0A0D0C]'
                      : 'border border-white/10 bg-[#181D1A] text-zinc-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {tab.label}
                  {tab.id === 'saved' && savedTracks.length > 0 && (
                    <span className="ml-1 opacity-70">({savedTracks.length})</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Scrollable track list */}
          <div className="max-h-[390px] overflow-y-auto p-2">
            {error ? (
              <div className="px-4 py-8 text-center text-xs text-rose-300">
                {error}
              </div>
            ) : loading && displayedTracks.length === 0 ? (
              <div className="flex items-center justify-center gap-2 px-4 py-10 text-xs text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin text-[#D8FF48]" />
                <span>Loading worldwide tracks…</span>
              </div>
            ) : displayedTracks.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-zinc-500">
                {activeTab === 'saved' && !query.trim()
                  ? 'No saved tracks yet. Tap the bookmark icon on any track.'
                  : 'No matching tracks found on Audius.'}
              </div>
            ) : (
              <div className="flex flex-col gap-0.5">
                {displayedTracks.map((track) => {
                  const isActive = activePreviewId === track.id;
                  const isTrackPlaying = isActive && isPreviewPlaying;
                  const isSaved = savedIds.has(track.id);

                  return (
                    <div
                      key={track.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        onSelectTrack(track);
                        setIsOpen(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectTrack(track);
                        }
                      }}
                      className={`group flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition ${
                        isActive
                          ? 'bg-[#D8FF48]/12 ring-1 ring-[#D8FF48]/40'
                          : 'hover:bg-white/5'
                      }`}
                    >
                      {/* Square cover art with play/pause overlay */}
                      <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-zinc-800">
                        <TrackArtwork src={track.artworkUrl} alt={track.title} />
                        <div
                          className={`absolute inset-0 flex items-center justify-center bg-black/50 transition-opacity ${
                            isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          {isTrackPlaying ? (
                            <Pause className="h-4 w-4 fill-white text-white" />
                          ) : (
                            <Play className="ml-0.5 h-4 w-4 fill-white text-white" />
                          )}
                        </div>
                      </div>

                      {/* Title + Artist/Stats/Duration */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`truncate text-sm font-semibold ${
                              isActive ? 'text-[#D8FF48]' : 'text-[#F2F4F0]'
                            }`}
                          >
                            {track.title}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 truncate text-xs text-zinc-400">
                          {activeTab === 'trending' && !query.trim() && (
                            <TrendingUp className="h-3 w-3 shrink-0 text-zinc-500" />
                          )}
                          <span className="truncate">{track.artist}</span>
                          <span>·</span>
                          <span className="shrink-0">{formatPlayCount(track.playCount)}</span>
                          <span>·</span>
                          <span className="shrink-0 font-mono text-[11px]">
                            {formatTrackDuration(track.duration)}
                          </span>
                        </div>
                      </div>

                      {/* Bookmark button */}
                      <button
                        type="button"
                        onClick={(e) => toggleSaveTrack(e, track)}
                        aria-label={isSaved ? `Unsave ${track.title}` : `Save ${track.title}`}
                        title={isSaved ? 'Remove from Saved' : 'Save track'}
                        className={`shrink-0 rounded-lg p-1.5 transition ${
                          isSaved
                            ? 'text-zinc-100 hover:bg-zinc-700/60'
                            : 'text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200'
                        }`}
                      >
                        <Bookmark
                          className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
