const LRCLIB_BASE = 'https://lrclib.net/api';

export const DEMO_LYRIC_CUES = [
  { time: 0.0, text: '♪ Intro groove — Kick, sub bass & Am9 pad' },
  { time: 2.0, text: 'Lead vocal phrase I — Rising melody (Am9 → Fmaj7)' },
  { time: 4.0, text: 'Warm chorus chords settle over tight hi-hats' },
  { time: 6.0, text: 'Vocal cadence — Soft vibrato resolve' },
  { time: 8.0, text: '♪ Midpoint lift — Cmaj7 to G6 harmonic shift' },
  { time: 10.0, text: 'Lead vocal phrase II — Peak octave hook' },
  { time: 12.0, text: 'Syncopated bass & snare ghost-note pocket' },
  { time: 14.0, text: 'Final resolution — C5 sustain into loop' },
];

export function parseLrc(syncedLyrics) {
  if (!syncedLyrics || typeof syncedLyrics !== 'string') return [];
  const lines = [];
  const tagRegex = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const rawLine of syncedLyrics.split(/\r?\n/)) {
    const timestamps = [];
    let match;
    tagRegex.lastIndex = 0;
    while ((match = tagRegex.exec(rawLine)) !== null) {
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const fracStr = match[3] || '0';
      const frac = Number(fracStr) / Math.pow(10, fracStr.length);
      timestamps.push(mins * 60 + secs + frac);
    }
    const text = rawLine.replace(tagRegex, '').trim();
    if (!text || timestamps.length === 0) continue;
    for (const time of timestamps) {
      lines.push({ time, text });
    }
  }

  lines.sort((a, b) => a.time - b.time);
  return lines;
}

export function cleanTrackTitle(title = '') {
  return title
    .replace(/\((?:feat\.|ft\.|audius exclusive|original mix|official.*|remix|prod\..*?)\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+-\s+.*$/, '')
    .trim();
}

function normalizeLrclibRecord(record) {
  if (!record) return null;
  if (record.syncedLyrics) {
    const lines = parseLrc(record.syncedLyrics);
    if (lines.length > 0) {
      return {
        type: 'synced',
        lines,
        trackName: record.trackName,
        artistName: record.artistName,
      };
    }
  }
  if (record.plainLyrics) {
    const lines = record.plainLyrics
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((text, idx) => ({ time: null, id: idx, text }));
    if (lines.length > 0) {
      return {
        type: 'plain',
        lines,
        trackName: record.trackName,
        artistName: record.artistName,
      };
    }
  }
  return null;
}

export async function fetchLyricsForTrack({ title, artist, duration, signal }) {
  const headers = {
    'Lrclib-Client': 'MusicPlus/0.1 (https://github.com/Rishabh1726/MusicPlus)',
  };

  const cleanedTitle = cleanTrackTitle(title) || title;

  // 1. Try precise /api/get when both title & artist exist
  if (cleanedTitle && artist) {
    const params = new URLSearchParams({
      track_name: cleanedTitle,
      artist_name: artist,
    });
    if (duration > 0) {
      params.set('duration', String(Math.round(duration)));
    }
    try {
      const res = await fetch(`${LRCLIB_BASE}/get?${params.toString()}`, {
        headers,
        signal,
      });
      if (res.ok) {
        const data = await res.json();
        const normalized = normalizeLrclibRecord(data);
        if (normalized) return normalized;
      }
    } catch (err) {
      if (err.name === 'AbortError') throw err;
    }
  }

  // 2. Fallback to fuzzy /api/search
  const query = [cleanedTitle, artist].filter(Boolean).join(' ').trim();
  if (!query) return { type: 'none', lines: [] };

  const searchRes = await fetch(
    `${LRCLIB_BASE}/search?q=${encodeURIComponent(query)}`,
    { headers, signal }
  );
  if (!searchRes.ok) {
    return { type: 'none', lines: [] };
  }
  const results = await searchRes.json();
  if (!Array.isArray(results) || results.length === 0) {
    return { type: 'none', lines: [] };
  }

  const syncedMatch = results.find((r) => r.syncedLyrics);
  const plainMatch = results.find((r) => r.plainLyrics);
  return (
    normalizeLrclibRecord(syncedMatch || plainMatch) || {
      type: 'none',
      lines: [],
    }
  );
}

export async function searchLyricsByQuery(query, signal) {
  const trimmed = query.trim();
  if (!trimmed) return { type: 'none', lines: [] };

  const res = await fetch(
    `${LRCLIB_BASE}/search?q=${encodeURIComponent(trimmed)}`,
    {
      headers: {
        'Lrclib-Client': 'MusicPlus/0.1 (https://github.com/Rishabh1726/MusicPlus)',
      },
      signal,
    }
  );
  if (!res.ok) return { type: 'none', lines: [] };
  const results = await res.json();
  if (!Array.isArray(results) || results.length === 0) {
    return { type: 'none', lines: [] };
  }
  const syncedMatch = results.find((r) => r.syncedLyrics);
  const plainMatch = results.find((r) => r.plainLyrics);
  return (
    normalizeLrclibRecord(syncedMatch || plainMatch) || {
      type: 'none',
      lines: [],
    }
  );
}
