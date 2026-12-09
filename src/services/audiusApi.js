const AUDIUS_BASE = 'https://api.audius.co/v1';
const APP_NAME = 'MusicPlus';

function normalizeTrack(raw) {
  if (!raw || !raw.id) return null;
  return {
    id: raw.id,
    title: raw.title || 'Untitled Track',
    artist: raw.user?.name || raw.user?.handle || 'Unknown Artist',
    handle: raw.user?.handle || '',
    duration: Number(raw.duration) || 0,
    genre: raw.genre || '',
    playCount: Number(raw.play_count) || 0,
    artworkUrl:
      raw.artwork?.['150x150'] ||
      raw.artwork?.['480x480'] ||
      raw.user?.profile_picture?.['150x150'] ||
      null,
    streamUrl: `${AUDIUS_BASE}/tracks/${encodeURIComponent(raw.id)}/stream?app_name=${APP_NAME}`,
  };
}

export async function fetchTrendingTracks({ genre = '', limit = 15, signal } = {}) {
  const params = new URLSearchParams({
    app_name: APP_NAME,
    limit: String(limit),
  });
  if (genre) {
    params.set('genre', genre);
  }
  const res = await fetch(`${AUDIUS_BASE}/tracks/trending?${params.toString()}`, { signal });
  if (!res.ok) {
    throw new Error(`Audius API error (${res.status})`);
  }
  const json = await res.json();
  return (json.data || []).map(normalizeTrack).filter(Boolean);
}

export async function searchAudiusTracks(query, { limit = 15, signal } = {}) {
  const trimmed = query.trim();
  if (!trimmed) {
    return fetchTrendingTracks({ limit, signal });
  }
  const params = new URLSearchParams({
    query: trimmed,
    app_name: APP_NAME,
    limit: String(limit),
  });
  const res = await fetch(`${AUDIUS_BASE}/tracks/search?${params.toString()}`, { signal });
  if (!res.ok) {
    throw new Error(`Audius search error (${res.status})`);
  }
  const json = await res.json();
  return (json.data || []).map(normalizeTrack).filter(Boolean);
}

export function formatPlayCount(count) {
  if (!count || count < 1) return 'New';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M plays`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K plays`;
  return `${count} plays`;
}

export function formatTrackDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
