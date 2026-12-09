export const STEM_CONFIGS = [
  {
    id: 'vocals',
    label: 'Vocals',
    description: 'Lead & backing vocals',
    waveColor: 'rgba(216, 255, 72, 0.30)',
    progressColor: '#d8ff48',
    accentText: 'text-[#D8FF48]',
    accentBg: 'bg-[#D8FF48]/10',
    accentBorder: 'border-[#D8FF48]/35',
    dotColor: 'bg-[#D8FF48]',
  },
  {
    id: 'drums',
    label: 'Drums',
    description: 'Kick, snare, hats & rhythm',
    waveColor: 'rgba(22, 196, 182, 0.32)',
    progressColor: '#16c4b6',
    accentText: 'text-[#16C4B6]',
    accentBg: 'bg-[#16C4B6]/10',
    accentBorder: 'border-[#16C4B6]/35',
    dotColor: 'bg-[#16C4B6]',
  },
  {
    id: 'bass',
    label: 'Bass',
    description: 'Sub bass & low-end groove',
    waveColor: 'rgba(234, 236, 232, 0.28)',
    progressColor: '#eaece8',
    accentText: 'text-[#EAECE8]',
    accentBg: 'bg-white/10',
    accentBorder: 'border-white/25',
    dotColor: 'bg-[#EAECE8]',
  },
  {
    id: 'other',
    label: 'Other',
    description: 'Chords, synths & textures',
    waveColor: 'rgba(250, 204, 21, 0.28)',
    progressColor: '#facc15',
    accentText: 'text-yellow-300',
    accentBg: 'bg-yellow-400/10',
    accentBorder: 'border-yellow-400/30',
    dotColor: 'bg-yellow-300',
  },
];

export const TWO_STEM_CONFIGS = [
  STEM_CONFIGS[0],
  {
    id: 'instrumental',
    label: 'Instrumental',
    description: 'Drums, bass & all backing instruments',
    waveColor: 'rgba(22, 196, 182, 0.32)',
    progressColor: '#16c4b6',
    accentText: 'text-[#16C4B6]',
    accentBg: 'bg-[#16C4B6]/10',
    accentBorder: 'border-[#16C4B6]/35',
    dotColor: 'bg-[#16C4B6]',
  },
];

export function createInitialStemState(configs = STEM_CONFIGS) {
  return configs.reduce((acc, stem) => {
    acc[stem.id] = {
      volume: 1,
      muted: false,
      solo: false,
    };
    return acc;
  }, {});
}

export const INITIAL_STEM_STATE = createInitialStemState(STEM_CONFIGS);
export const INITIAL_TWO_STEM_STATE = createInitialStemState(TWO_STEM_CONFIGS);
