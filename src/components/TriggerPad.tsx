import { Flame, PauseOctagon, ShieldCheck, Square } from 'lucide-react';
import type { VfxTriggerType } from '../raid/types/kabaddi';

type PrimaryTriggerType = Extract<VfxTriggerType, 'do_or_die' | 'super_tackle' | 'timeout'>;

interface TriggerPadProps {
  type: PrimaryTriggerType;
  hotkey: string;
  isActive: boolean;
  durationSec: number;
  durationOptions: { label: string; value: number }[];
  remainingSec: number;
  obsBoundSummary?: string;
  onTrigger: (type: PrimaryTriggerType) => void;
  onClear: () => void;
  onDurationChange: (type: PrimaryTriggerType, duration: number) => void;
}

const PAD_META: Record<
  PrimaryTriggerType,
  {
    title: string;
    subtitle: string;
    activeGlow: string;
    activeSurface: string;
    crestBg: string;
    progressBar: string;
    topAccent: string;
  }
> = {
  do_or_die: {
    title: 'Do or Die',
    subtitle: '3rd Raid overlay',
    activeGlow: 'border-red-500/80 shadow-[0_0_28px_rgba(220,38,38,0.28)]',
    activeSurface: 'bg-gradient-to-r from-red-950/50 via-[#150D12] to-[#111622]',
    crestBg: 'bg-gradient-to-br from-red-500/25 to-amber-500/10 text-amber-300 border-red-500/45',
    progressBar: 'bg-gradient-to-r from-yellow-300 via-amber-400 to-red-500',
    topAccent: 'from-red-600 via-amber-400 to-red-600',
  },
  super_tackle: {
    title: 'Super Tackle',
    subtitle: '+2 Bonus points overlay',
    activeGlow: 'border-yellow-400/80 shadow-[0_0_28px_rgba(250,204,21,0.24)]',
    activeSurface: 'bg-gradient-to-r from-blue-950/50 via-[#121628] to-[#111622]',
    crestBg: 'bg-gradient-to-br from-yellow-400/25 to-blue-600/20 text-yellow-300 border-yellow-400/50',
    progressBar: 'bg-gradient-to-r from-sky-400 via-yellow-400 to-amber-400',
    topAccent: 'from-blue-600 via-yellow-400 to-blue-600',
  },
  timeout: {
    title: 'Time Out',
    subtitle: 'Countdown overlay',
    activeGlow: 'border-emerald-400/75 shadow-[0_0_28px_rgba(16,185,129,0.24)]',
    activeSurface: 'bg-gradient-to-r from-emerald-950/45 via-[#0B181C] to-[#111622]',
    crestBg: 'bg-gradient-to-br from-emerald-500/25 to-teal-500/10 text-emerald-300 border-emerald-400/45',
    progressBar: 'bg-gradient-to-r from-emerald-300 via-teal-400 to-cyan-300',
    topAccent: 'from-emerald-600 via-teal-300 to-emerald-600',
  },
};

export function TriggerPad({
  type,
  hotkey,
  isActive,
  durationSec,
  durationOptions,
  remainingSec,
  obsBoundSummary,
  onTrigger,
  onClear,
  onDurationChange,
}: TriggerPadProps) {
  const meta = PAD_META[type];
  const progressPct =
    isActive && durationSec > 0
      ? Math.max(0, Math.min(100, (remainingSec / durationSec) * 100))
      : 0;

  const Icon =
    type === 'do_or_die' ? Flame : type === 'super_tackle' ? ShieldCheck : PauseOctagon;

  return (
    <div
      data-active={isActive}
      className={`raid-trigger-card relative overflow-hidden border clip-chamfer-sm carbon-texture transition-all duration-150 ${
        isActive
          ? `${meta.activeGlow} ${meta.activeSurface}`
          : 'border-slate-800 bg-[#111622] hover:border-slate-700'
      }`}
    >
      {/* Top gradient energy rail */}
      <div className={`h-0.5 w-full bg-gradient-to-r ${meta.topAccent} ${isActive ? 'opacity-100' : 'opacity-45'}`} />

      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => (isActive ? onClear() : onTrigger(type))}
            className="group flex flex-1 cursor-pointer items-center gap-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 rounded-lg"
          >
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center border clip-hex-badge transition-transform duration-150 group-active:scale-95 ${meta.crestBg}`}
            >
              <Icon className="h-5 w-5" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2.5">
                <span className="font-display text-2xl leading-none font-extrabold tracking-wide text-slate-50">
                  {meta.title}
                </span>
                {isActive && (
                  <span className="font-mono-tabular text-xs font-semibold text-amber-300">
                    {durationSec > 0 ? `${Math.ceil(remainingSec)}s` : 'LIVE'}
                  </span>
                )}
              </div>
              <p className="mt-1 truncate text-xs text-slate-400">{meta.subtitle}</p>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-2">
            <span
              title={`Keyboard shortcut ${hotkey}`}
              className="font-mono-tabular inline-flex h-8 min-w-8 items-center justify-center rounded border border-slate-700/80 bg-[#090C12] px-2 text-xs font-semibold text-slate-300"
            >
              {hotkey}
            </span>
            <button
              type="button"
              onClick={() => (isActive ? onClear() : onTrigger(type))}
              data-active={isActive}
              className={`raid-trigger-action inline-flex h-9 cursor-pointer items-center gap-1.5 px-4 text-xs font-bold whitespace-nowrap shrink-0 clip-tag-skew transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                isActive
                  ? 'bg-slate-100 text-slate-950 hover:bg-white'
                  : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
              }`}
            >
              {isActive ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Stop
                </>
              ) : (
                'Fire VFX'
              )}
            </button>
          </div>
        </div>

        {/* Duration presets & optional OBS link summary */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
          <div className="flex items-center gap-1 rounded-md bg-[#090C12] p-1">
            {durationOptions.map((opt) => {
              const selected = durationSec === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onDurationChange(type, opt.value)}
                  className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    selected
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {obsBoundSummary && (
            <span className="truncate text-xs text-slate-400 max-w-[180px]" title={obsBoundSummary}>
              OBS · {obsBoundSummary}
            </span>
          )}
        </div>
      </div>

      {/* Active timer progress strip */}
      <div className="h-1 w-full bg-[#090C12]">
        {isActive && durationSec > 0 && (
          <div
            className={`h-full transition-[width] duration-100 ease-linear ${meta.progressBar}`}
            style={{ width: `${progressPct}%` }}
          />
        )}
        {isActive && durationSec === 0 && (
          <div className={`h-full w-full ${meta.progressBar}`} />
        )}
      </div>
    </div>
  );
}
