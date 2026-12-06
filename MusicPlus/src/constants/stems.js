export const STEM_CONFIGS = [
  {
    id: 'vocals',
    label: 'Vocals',
    description: 'Lead and backing vocal melodies',
    waveColor: 'rgba(168, 85, 247, 0.38)',
    progressColor: '#a855f7',
    accentText: 'text-purple-400',
    accentBg: 'bg-purple-500/15',
    accentBorder: 'border-purple-500/35',
    dotColor: 'bg-purple-400',
  },
  {
    id: 'drums',
    label: 'Drums',
    description: 'Kick, snare, hats, and percussion',
    waveColor: 'rgba(56, 189, 248, 0.38)',
    progressColor: '#38bdf8',
    accentText: 'text-sky-400',
    accentBg: 'bg-sky-500/15',
    accentBorder: 'border-sky-500/35',
    dotColor: 'bg-sky-400',
  },
  {
    id: 'bass',
    label: 'Bass',
    description: 'Sub bass and low-end groove',
    waveColor: 'rgba(52, 211, 153, 0.38)',
    progressColor: '#34d399',
    accentText: 'text-emerald-400',
    accentBg: 'bg-emerald-500/15',
    accentBorder: 'border-emerald-500/35',
    dotColor: 'bg-emerald-400',
  },
  {
    id: 'other',
    label: 'Other',
    description: 'Chords, synths, keys, and guitars',
    waveColor: 'rgba(251, 191, 36, 0.38)',
    progressColor: '#fbbf24',
    accentText: 'text-amber-400',
    accentBg: 'bg-amber-500/15',
    accentBorder: 'border-amber-500/35',
    dotColor: 'bg-amber-400',
  },
];

export const DEMO_TRACK = {
  id: 'demo-midnight-pulse',
  title: 'Midnight Pulse (Demo)',
  subtitle: '4-Stem Synthesized Loop · 120 BPM · A Minor',
  isDemo: true,
  stems: {
    vocals: '/stems/vocals.wav',
    drums: '/stems/drums.wav',
    bass: '/stems/bass.wav',
    other: '/stems/other.wav',
  },
};

export const INITIAL_STEM_STATE = STEM_CONFIGS.reduce((acc, stem) => {
  acc[stem.id] = {
    volume: 1,
    muted: false,
    solo: false,
  };
  return acc;
}, {});
