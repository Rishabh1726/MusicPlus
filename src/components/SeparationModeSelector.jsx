import { Check, GitFork } from 'lucide-react';

const SEPARATION_OPTIONS = [
  {
    id: '4-stems',
    title: 'Vocals, Drums, Bass, Other',
    subtitle: '4 Tracks',
  },
  {
    id: '2-stems',
    title: 'Vocals, Instrumental',
    subtitle: '2 Tracks',
  },
];

export function SeparationModeSelector({ mode, onChange }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between px-1">
        <h3 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-zinc-300">
          Basic separation
        </h3>
        <span className="font-mono text-[11px] text-zinc-500">
          {mode === '4-stems' ? '4-part mix' : '2-part mix'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {SEPARATION_OPTIONS.map((option) => {
          const isSelected = mode === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onChange(option.id)}
              aria-pressed={isSelected}
              className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                isSelected
                  ? 'border-[#EAECE8] bg-[#EAECE8] text-[#0A0D0C] shadow-[0_0_24px_rgba(234,236,232,0.12)]'
                  : 'border-white/12 bg-[#111513] text-[#F2F4F0] hover:border-white/25 hover:bg-[#161B19]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isSelected
                      ? 'bg-[#0A0D0C]/10 text-[#0A0D0C]'
                      : 'bg-white/5 text-[#D8FF48]'
                  }`}
                >
                  <GitFork className="h-4 w-4 rotate-90" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">
                    {option.title}
                  </div>
                  <div
                    className={`text-xs ${
                      isSelected ? 'text-[#0A0D0C]/65' : 'text-zinc-400'
                    }`}
                  >
                    {option.subtitle}
                  </div>
                </div>
              </div>

              <div
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition ${
                  isSelected
                    ? 'bg-[#D8FF48] text-[#0A0D0C]'
                    : 'border border-white/15 bg-transparent text-transparent'
                }`}
              >
                <Check className="h-3.5 w-3.5 stroke-[2.75]" />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
