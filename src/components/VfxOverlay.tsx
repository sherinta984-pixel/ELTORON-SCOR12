import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { ActiveVfxEvent, OverlayPosition, VfxTriggerType } from '../raid/types/kabaddi';
import { ThreeVfxCanvas } from './ThreeVfxCanvas';

type LastMinuteKey = Extract<
  VfxTriggerType,
  'last_5_min' | 'last_4_min' | 'last_3_min' | 'last_2_min' | 'last_1_min'
>;

interface DoOrDieTheme {
  accentHex: string;
  tileGradient: string;
  tileTextColor: string;
  underlayGradient: string;
  wipeColor: string;
  hairlineGradient: string;
  barGradient: string;
}

const DO_OR_DIE_THEMES: DoOrDieTheme[] = [
  {
    // Acid Volt / Cyber Lime
    accentHex: '#bef264',
    tileGradient: 'linear-gradient(150deg, #ecfccb 0%, #bef264 45%, #84cc16 100%)',
    tileTextColor: '#09090b',
    underlayGradient: 'linear-gradient(135deg, #bef264 0%, #65a30d 100%)',
    wipeColor: 'rgba(163, 230, 53, 0.18)',
    hairlineGradient: 'linear-gradient(90deg, rgba(190,242,100,0.85) 0%, rgba(132,204,22,0.12) 100%)',
    barGradient: 'from-lime-400 via-lime-300 to-white',
  },
  {
    // Electric Cyan / Ice Pulse
    accentHex: '#38bdf8',
    tileGradient: 'linear-gradient(150deg, #e0f2fe 0%, #67e8f9 45%, #0284c7 100%)',
    tileTextColor: '#09090b',
    underlayGradient: 'linear-gradient(135deg, #67e8f9 0%, #0284c7 100%)',
    wipeColor: 'rgba(56, 189, 248, 0.18)',
    hairlineGradient: 'linear-gradient(90deg, rgba(103,232,249,0.85) 0%, rgba(2,132,199,0.12) 100%)',
    barGradient: 'from-cyan-400 via-sky-300 to-white',
  },
  {
    // Hot Berry / Electric Magenta
    accentHex: '#fb7185',
    tileGradient: 'linear-gradient(150deg, #fbcfe8 0%, #f472b6 45%, #e11d48 100%)',
    tileTextColor: '#ffffff',
    underlayGradient: 'linear-gradient(135deg, #f472b6 0%, #e11d48 100%)',
    wipeColor: 'rgba(244, 63, 94, 0.2)',
    hairlineGradient: 'linear-gradient(90deg, rgba(244,114,182,0.85) 0%, rgba(225,29,72,0.12) 100%)',
    barGradient: 'from-pink-500 via-rose-300 to-white',
  },
  {
    // Solar Tangerine / Mango Blaze
    accentHex: '#fb923c',
    tileGradient: 'linear-gradient(150deg, #fef08a 0%, #fdba74 45%, #ea580c 100%)',
    tileTextColor: '#09090b',
    underlayGradient: 'linear-gradient(135deg, #fdba74 0%, #ea580c 100%)',
    wipeColor: 'rgba(249, 115, 22, 0.2)',
    hairlineGradient: 'linear-gradient(90deg, rgba(253,186,116,0.85) 0%, rgba(234,88,12,0.12) 100%)',
    barGradient: 'from-orange-500 via-amber-300 to-white',
  },
  {
    // Neon Grape / Cyber Violet
    accentHex: '#c084fc',
    tileGradient: 'linear-gradient(150deg, #f3e8ff 0%, #c084fc 45%, #7c3aed 100%)',
    tileTextColor: '#ffffff',
    underlayGradient: 'linear-gradient(135deg, #c084fc 0%, #7c3aed 100%)',
    wipeColor: 'rgba(168, 85, 247, 0.2)',
    hairlineGradient: 'linear-gradient(90deg, rgba(192,132,252,0.85) 0%, rgba(124,58,237,0.12) 100%)',
    barGradient: 'from-violet-500 via-purple-300 to-white',
  },
  {
    // Signal Crimson / Cherry Pop
    accentHex: '#ff5c6c',
    tileGradient: 'linear-gradient(150deg, #ff8a3d 0%, #ff3d54 55%, #dc2626 100%)',
    tileTextColor: '#ffffff',
    underlayGradient: 'linear-gradient(135deg, #ff6b6b 0%, #dc2626 100%)',
    wipeColor: 'rgba(255, 61, 84, 0.2)',
    hairlineGradient: 'linear-gradient(90deg, rgba(255,107,107,0.85) 0%, rgba(220,38,38,0.12) 100%)',
    barGradient: 'from-red-500 via-rose-300 to-white',
  },
];

function resolveDoOrDieIndex(event: ActiveVfxEvent | null): number {
  if (!event) return 0;
  if (typeof event.colorIndex === 'number' && Number.isFinite(event.colorIndex)) {
    return Math.abs(Math.floor(event.colorIndex)) % DO_OR_DIE_THEMES.length;
  }
  let hash = 0;
  for (let i = 0; i < event.id.length; i++) {
    hash = (hash * 31 + event.id.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % DO_OR_DIE_THEMES.length;
}

const LAST_MINUTE_META: Record<
  LastMinuteKey,
  {
    numeral: string;
    unit: string;
    accentHex: string;
    tileGradient: string;
    numeralColor: string;
    underlayGradient: string;
    wipeColor: string;
    barGradient: string;
  }
> = {
  last_5_min: {
    numeral: '5',
    unit: 'MINUTES',
    accentHex: '#a3e635',
    tileGradient: 'linear-gradient(155deg, #ecfccb 0%, #bef264 42%, #84cc16 100%)',
    numeralColor: '#09090b',
    underlayGradient: 'linear-gradient(135deg, #bef264 0%, #65a30d 100%)',
    wipeColor: 'rgba(163, 230, 53, 0.18)',
    barGradient: 'from-lime-400 via-lime-300 to-white',
  },
  last_4_min: {
    numeral: '4',
    unit: 'MINUTES',
    accentHex: '#22d3ee',
    tileGradient: 'linear-gradient(155deg, #cffafe 0%, #67e8f9 42%, #06b6d4 100%)',
    numeralColor: '#09090b',
    underlayGradient: 'linear-gradient(135deg, #67e8f9 0%, #0891b2 100%)',
    wipeColor: 'rgba(34, 211, 238, 0.18)',
    barGradient: 'from-cyan-400 via-sky-300 to-white',
  },
  last_3_min: {
    numeral: '3',
    unit: 'MINUTES',
    accentHex: '#fb923c',
    tileGradient: 'linear-gradient(155deg, #ffedd5 0%, #fdba74 42%, #f97316 100%)',
    numeralColor: '#09090b',
    underlayGradient: 'linear-gradient(135deg, #fdba74 0%, #ea580c 100%)',
    wipeColor: 'rgba(251, 146, 60, 0.2)',
    barGradient: 'from-orange-500 via-amber-300 to-white',
  },
  last_2_min: {
    numeral: '2',
    unit: 'MINUTES',
    accentHex: '#fb7185',
    tileGradient: 'linear-gradient(155deg, #ffe4e6 0%, #fda4af 42%, #f43f5e 100%)',
    numeralColor: '#09090b',
    underlayGradient: 'linear-gradient(135deg, #fda4af 0%, #e11d48 100%)',
    wipeColor: 'rgba(244, 63, 94, 0.2)',
    barGradient: 'from-rose-500 via-pink-300 to-white',
  },
  last_1_min: {
    numeral: '1',
    unit: 'MINUTE',
    accentHex: '#ef4444',
    tileGradient: 'linear-gradient(155deg, #ff4d6d 0%, #ef4444 48%, #dc2626 100%)',
    numeralColor: '#ffffff',
    underlayGradient: 'linear-gradient(135deg, #f87171 0%, #b91c1c 100%)',
    wipeColor: 'rgba(239, 68, 68, 0.24)',
    barGradient: 'from-red-500 via-rose-300 to-white',
  },
};

function isLastMinuteType(type: VfxTriggerType): type is LastMinuteKey {
  return (
    type === 'last_5_min' ||
    type === 'last_4_min' ||
    type === 'last_3_min' ||
    type === 'last_2_min' ||
    type === 'last_1_min'
  );
}

interface VfxOverlayProps {
  activeEvent: ActiveVfxEvent | null;
  position: OverlayPosition;
  scale: number;
}

function getPositionClasses(position: OverlayPosition): string {
  switch (position) {
    case 'top-center':
      return 'top-[5%] left-1/2 -translate-x-1/2 items-start justify-center';
    case 'bottom-left':
      return 'bottom-[5%] left-[4%] items-end justify-start';
    case 'bottom-right':
      return 'bottom-[5%] right-[4%] items-end justify-end';
    case 'bottom-center':
    default:
      return 'bottom-[5%] left-1/2 -translate-x-1/2 items-end justify-center';
  }
}

function getTransformOrigin(position: OverlayPosition): string {
  switch (position) {
    case 'top-center':
      return 'top center';
    case 'bottom-left':
      return 'bottom left';
    case 'bottom-right':
      return 'bottom right';
    case 'bottom-center':
    default:
      return 'bottom center';
  }
}

export function VfxOverlay({ activeEvent, position, scale }: VfxOverlayProps) {
  const [remainingSec, setRemainingSec] = useState<number>(0);

  useEffect(() => {
    if (!activeEvent || activeEvent.durationSec <= 0) {
      setRemainingSec(0);
      return;
    }

    const update = () => {
      const elapsed = (Date.now() - activeEvent.triggeredAt) / 1000;
      const left = Math.max(0, activeEvent.durationSec - elapsed);
      setRemainingSec(left);
    };

    update();
    const interval = setInterval(update, 50);
    return () => clearInterval(interval);
  }, [activeEvent]);

  const positionClass = getPositionClasses(position);
  const transformOrigin = getTransformOrigin(position);

  const progressRatio =
    activeEvent && activeEvent.durationSec > 0
      ? Math.max(0, Math.min(1, remainingSec / activeEvent.durationSec))
      : 1;

  const isLastMinuteActive = Boolean(activeEvent && isLastMinuteType(activeEvent.type));
  const mainEventKey = activeEvent && !isLastMinuteActive ? activeEvent.id : null;
  const mainTriggerType =
    activeEvent && !isLastMinuteActive ? activeEvent.type : 'do_or_die';
  const mainColorIndex =
    activeEvent?.type === 'do_or_die' ? resolveDoOrDieIndex(activeEvent) : undefined;
  const doOrDieTheme = DO_OR_DIE_THEMES[mainColorIndex ?? 0];
  const addonEventKey = activeEvent && isLastMinuteActive ? activeEvent.id : null;
  const addonTriggerType =
    activeEvent && isLastMinuteActive ? activeEvent.type : 'last_5_min';

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      aria-live="polite"
    >
      <div
        className={`absolute flex ${positionClass}`}
        style={{
          width: '55cqw',
          transform: `scale(${scale / 100})`,
          transformOrigin,
        }}
      >
        <div className="relative w-full aspect-[960/320] flex items-center justify-center">
          {/* Persistent Zero-Lag 3D Shockwave & Shard Engine for Primary Overlays */}
          <div className="pointer-events-none absolute -inset-x-[5%] -inset-y-[12%] z-10">
            <ThreeVfxCanvas
              eventKey={mainEventKey}
              triggerType={mainTriggerType}
              colorIndex={mainColorIndex}
            />
          </div>

          <AnimatePresence>
            {/* =========================================================
                1. DO OR DIE — SLEEK GEN-Z CORAL & JET-INK SPLIT-PLATE
                ========================================================= */}
            {activeEvent?.type === 'do_or_die' && (
              <motion.div
                key={activeEvent.id}
                initial={{ x: '36%', opacity: 0, rotate: 2, scale: 0.94 }}
                animate={{
                  x: '0%',
                  opacity: 1,
                  rotate: 0,
                  scale: 1,
                  transition: { duration: 0.36, ease: [0.22, 1, 0.36, 1] },
                }}
                exit={{
                  x: '36%',
                  opacity: 0,
                  scale: 0.94,
                  transition: { duration: 0.22, ease: [0.55, 0, 1, 0.45] },
                }}
                className="absolute inset-0 z-20 flex items-center justify-center"
              >
                <div className="relative w-[74%]">
                  {/* Layer 1: Hard-Edge Offset Gen-Z Accent Backing */}
                  <div
                    className="anim-genz-offset-lock clip-genz-wing pointer-events-none absolute inset-0"
                    style={{
                      background: doOrDieTheme.underlayGradient,
                    }}
                  />

                  {/* Layer 2: Crisp White Micro-Rim Framing the Ink Chassis */}
                  <div
                    className="clip-genz-wing relative p-[0.13cqw]"
                    style={{
                      background:
                        'linear-gradient(135deg, rgba(255,255,255,0.48) 0%, rgba(255,255,255,0.14) 58%, rgba(255,255,255,0.34) 100%)',
                    }}
                  >
                    {/* Matte Jet-Ink Body */}
                    <div
                      className="clip-genz-wing relative flex items-stretch gap-[1.5cqw] overflow-hidden p-[0.65cqw] pr-[2cqw]"
                      style={{
                        background: 'linear-gradient(145deg, #12141c 0%, #090a0f 100%)',
                      }}
                    >
                      {/* Clean Subtle Editorial Halftone Texture */}
                      <div className="texture-hud-dots pointer-events-none absolute inset-y-0 right-0 w-[55%] opacity-25" />

                      {/* 60fps Time-Reducing Smooth Wash Curtain */}
                      <div className="pointer-events-none absolute inset-0 overflow-hidden">
                        <div
                          key={activeEvent.id}
                          className={`relative h-full w-full ${
                            activeEvent.durationSec > 0 ? 'anim-drain-left' : ''
                          }`}
                          style={{
                            background: `linear-gradient(90deg, transparent 30%, ${doOrDieTheme.wipeColor} 100%)`,
                            ...(activeEvent.durationSec > 0
                              ? { animationDuration: `${activeEvent.durationSec}s` }
                              : {}),
                          }}
                        >
                          <div
                            className="absolute inset-y-0 right-0 w-[0.16cqw]"
                            style={{ backgroundColor: doOrDieTheme.accentHex }}
                          />
                        </div>
                      </div>

                      {/* Left Dynamic Gen-Z Pop Block: 3RD RAID */}
                      <div
                        className="clip-genz-numeral relative z-10 flex w-[10.4cqw] shrink-0 flex-col items-center justify-center overflow-hidden px-[0.65cqw] py-[0.8cqw]"
                        style={{
                          background: doOrDieTheme.tileGradient,
                        }}
                      >
                        <div
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background:
                              'linear-gradient(135deg, rgba(255,255,255,0.32) 0%, transparent 48%)',
                          }}
                        />
                        <div className="pointer-events-none absolute inset-0 overflow-hidden">
                          <div className="h-full w-[5.5cqw] bg-gradient-to-r from-transparent via-white/35 to-transparent animate-sheen" />
                        </div>

                        <div
                          className="anim-genz-slot-down flex flex-col items-center text-center"
                          style={{ color: doOrDieTheme.tileTextColor }}
                        >
                          <span className="font-display tabular-nums block text-[3.45cqw] leading-[0.88] font-black italic">
                            3RD
                          </span>
                          <span className="font-display mt-[0.18cqw] block text-[1.32cqw] leading-none font-extrabold tracking-[0.22em] uppercase opacity-90">
                            RAID
                          </span>
                        </div>
                      </div>

                      {/* Right Typography + Kinetic Step Meter */}
                      <div className="relative z-10 flex flex-1 flex-col justify-center gap-[0.42cqw] py-[0.25cqw]">
                        {/* Top Accent Hairline + 5 Crisp Time-Reducing Geometric Bars */}
                        <div className="flex items-center justify-between gap-[0.8cqw]">
                          <div
                            className="h-[0.14cqw] flex-1"
                            style={{
                              background: doOrDieTheme.hairlineGradient,
                            }}
                          />
                          <div className="flex items-center gap-[0.28cqw]">
                            {Array.from({ length: 5 }).map((_, idx) => {
                              const isLit =
                                activeEvent.durationSec <= 0 || progressRatio > idx / 5;
                              return (
                                <div
                                  key={idx}
                                  className="h-[0.78cqw] w-[0.58cqw] -skew-x-[18deg] transition-all duration-100"
                                  style={{
                                    backgroundColor: isLit
                                      ? doOrDieTheme.accentHex
                                      : 'rgba(255,255,255,0.14)',
                                    opacity: isLit ? 1 : 0.35,
                                    transform: `skewX(-18deg) scaleY(${isLit ? 1 : 0.58})`,
                                  }}
                                />
                              );
                            })}
                          </div>
                        </div>

                        {/* Main Sharp Headline: DO OR DIE */}
                        <div className="flex items-baseline justify-between font-display text-[5.45cqw] leading-[0.92] font-black italic tracking-tight uppercase pr-[0.2cqw]">
                          <div className="overflow-hidden px-[0.25cqw] py-[0.08cqw]">
                            <span className="anim-genz-slot-up-1 block text-white">
                              DO
                            </span>
                          </div>
                          <div className="overflow-hidden px-[0.25cqw] py-[0.08cqw]">
                            <span
                              className="anim-genz-slot-up-2 block"
                              style={{ color: doOrDieTheme.accentHex }}
                            >
                              OR
                            </span>
                          </div>
                          <div className="overflow-hidden px-[0.25cqw] py-[0.08cqw]">
                            <span className="anim-genz-slot-up-3 block text-white">
                              DIE
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* 60fps Bottom Time-Reducing Progress Rail */}
                      <div className="absolute right-0 bottom-0 left-0 h-[0.36cqw] overflow-hidden bg-white/10">
                        <div
                          key={activeEvent.id}
                          className={`relative h-full w-full bg-gradient-to-r ${doOrDieTheme.barGradient} ${
                            activeEvent.durationSec > 0 ? 'anim-drain-left' : ''
                          }`}
                          style={
                            activeEvent.durationSec > 0
                              ? { animationDuration: `${activeEvent.durationSec}s` }
                              : undefined
                          }
                        >
                          <div className="absolute inset-y-0 right-0 w-[0.85cqw] bg-white" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* =========================================================
                2. SUPER TACKLE — COBALT BLADE & GOLD +2 PTS STAMP
                ========================================================= */}
            {activeEvent?.type === 'super_tackle' && (
              <motion.div
                key={activeEvent.id}
                initial={{ opacity: 1 }}
                exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.16, ease: 'easeIn' } }}
                className="absolute inset-0 z-20 flex items-center justify-center"
              >
                <div className="anim-recoil-impact relative flex w-[92%] items-center justify-center">
                  {/* Electric Horizon Flash */}
                  <div
                    className="anim-laser-split pointer-events-none absolute top-1/2 left-[4%] right-[4%] z-30 h-[0.28cqw] -translate-y-1/2 rounded-full blur-[0.06cqw]"
                    style={{
                      background:
                        'linear-gradient(90deg, transparent 0%, #38bdf8 20%, #fef08a 50%, #38bdf8 80%, transparent 100%)',
                    }}
                  />
                  <div
                    className="anim-flash-pop pointer-events-none absolute top-1/2 left-1/2 z-30 h-[6.5cqw] w-[15cqw] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[0.8cqw]"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(255,255,255,0.75) 0%, rgba(56,189,248,0.38) 45%, transparent 78%)',
                    }}
                  />

                  {/* Main Sculpted Cobalt Metallic Shield Blade */}
                  <div className="anim-blade-unfold relative flex-1">
                    <div
                      className="clip-tackle-shield p-[0.18cqw]"
                      style={{
                        background:
                          'linear-gradient(90deg, #0284c7 0%, #38bdf8 40%, #facc15 80%, #f59e0b 100%)',
                      }}
                    >
                      <div
                        className="clip-tackle-shield relative overflow-hidden py-[1.1cqw] pr-[5.2cqw] pl-[3.6cqw]"
                        style={{
                          background:
                            'linear-gradient(180deg, #0a1936 0%, #050c1d 55%, #091530 100%)',
                        }}
                      >
                        <div className="texture-carbon-weave pointer-events-none absolute inset-0 opacity-90" />
                        <div className="texture-brushed-metal pointer-events-none absolute inset-0 opacity-75" />
                        <div className="texture-scanlines pointer-events-none absolute inset-0 opacity-50" />
                        <div
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background:
                              'linear-gradient(118deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.01) 44%, transparent 44.5%)',
                          }}
                        />
                        <div
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background:
                              'radial-gradient(ellipse at left center, rgba(56,189,248,0.18) 0%, transparent 65%)',
                          }}
                        />

                        <div className="relative z-10 flex flex-col">
                          <div
                            className="anim-slam-left font-display text-[3.4cqw] leading-[0.86] font-black italic tracking-[0.06em] text-white"
                            style={{ textShadow: '0 0.3cqw 0.65cqw rgba(0,0,0,0.95)' }}
                          >
                            SUPER
                          </div>
                          <div
                            className="anim-slam-right font-display text-[5.5cqw] leading-[0.84] font-black italic tracking-tight text-yellow-300"
                            style={{
                              textShadow:
                                '0 0 1.4cqw rgba(250,204,21,0.38), 0 0.35cqw 0.7cqw rgba(0,0,0,0.96)',
                            }}
                          >
                            TACKLE
                          </div>
                        </div>

                        <div className="pointer-events-none absolute inset-0 overflow-hidden">
                          <div className="h-full w-[11cqw] bg-gradient-to-r from-transparent via-sky-200/25 to-transparent animate-sheen" />
                        </div>

                        {/* 60fps Bottom Depletion Rail */}
                        <div className="absolute right-[4.5%] bottom-0 left-[1.5%] h-[0.34cqw] overflow-hidden bg-blue-950/90">
                          <div
                            key={activeEvent.id}
                            className={`relative h-full w-full bg-gradient-to-r from-sky-500 via-yellow-300 to-white ${
                              activeEvent.durationSec > 0 ? 'anim-drain-left' : ''
                            }`}
                            style={
                              activeEvent.durationSec > 0
                                ? { animationDuration: `${activeEvent.durationSec}s` }
                                : undefined
                            }
                          >
                            <div className="absolute inset-y-0 right-0 w-[0.9cqw] bg-white shadow-[0_0_0.6cqw_#ffffff]" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Overlapping +2 PTS Championship Gold Stamp */}
                  <div className="anim-stamp-slam relative z-30 -ml-[3.4cqw] shrink-0">
                    <div
                      className="clip-pts-badge border-t-2 border-yellow-100 bg-gradient-to-b from-yellow-200 via-yellow-400 to-amber-500 px-[2.4cqw] py-[1cqw] text-center shadow-[0_0.5cqw_0_#713f12,0_1cqw_2.2cqw_rgba(250,204,21,0.55)]"
                    >
                      <div className="font-display text-[4.5cqw] leading-none font-black italic text-slate-950">
                        +2
                      </div>
                      <div className="font-display text-[1.15cqw] font-extrabold tracking-[0.2em] text-slate-950 uppercase">
                        PTS
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* =========================================================
                3. TIME OUT — SPLIT-LOCK ENTRY & KINETIC ANIMATED TIMER
                ========================================================= */}
            {activeEvent?.type === 'timeout' && (
              <motion.div
                key={activeEvent.id}
                initial={{ opacity: 1 }}
                exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.16, ease: 'easeIn' } }}
                className="absolute inset-0 z-20 flex items-center justify-center"
              >
                <div className="relative flex w-[88%] flex-col items-center">
                  {/* Top & Bottom Expanding Emerald Laser Seams */}
                  <div
                    className="anim-timeout-rim pointer-events-none mb-[0.15cqw] h-[0.16cqw] w-[72%] origin-center rounded-full"
                    style={{
                      background:
                        'linear-gradient(90deg, transparent 0%, #10b981 25%, #a7f3d0 50%, #10b981 75%, transparent 100%)',
                    }}
                  />

                  <div
                    className="anim-timeout-entry relative w-full"
                    style={{ filter: 'drop-shadow(0 0.6cqw 1.6cqw rgba(0, 0, 0, 0.72))' }}
                  >
                    <div
                      className="clip-blade-wing p-[0.14cqw]"
                      style={{
                        background:
                          'linear-gradient(90deg, rgba(6,95,70,0.6) 0%, rgba(52,211,153,0.95) 28%, rgba(209,250,229,0.85) 50%, rgba(52,211,153,0.95) 72%, rgba(6,95,70,0.6) 100%)',
                      }}
                    >
                      <div
                        className="clip-blade-wing relative flex items-center justify-between gap-[2cqw] overflow-hidden px-[4.2cqw] py-[1.18cqw]"
                        style={{
                          background:
                            'linear-gradient(180deg, #07201b 0%, #030f0c 55%, #041914 100%)',
                          boxShadow:
                            'inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -2px 6px rgba(0,0,0,0.85)',
                        }}
                      >
                        {/* Machined Texture Layers */}
                        <div className="texture-carbon-weave pointer-events-none absolute inset-0 opacity-90" />
                        <div className="texture-brushed-metal pointer-events-none absolute inset-0 opacity-80" />
                        <div className="texture-scanlines pointer-events-none absolute inset-0 opacity-50" />

                        {/* Outer Wing HUD Dot-Matrix */}
                        <div
                          className="texture-hud-dots pointer-events-none absolute inset-y-0 left-0 w-[24%]"
                          style={{
                            WebkitMaskImage:
                              'linear-gradient(90deg, rgba(0,0,0,0.85) 0%, transparent 100%)',
                            maskImage:
                              'linear-gradient(90deg, rgba(0,0,0,0.85) 0%, transparent 100%)',
                          }}
                        />
                        <div
                          className="texture-hud-dots pointer-events-none absolute inset-y-0 right-0 w-[24%]"
                          style={{
                            WebkitMaskImage:
                              'linear-gradient(270deg, rgba(0,0,0,0.85) 0%, transparent 100%)',
                            maskImage:
                              'linear-gradient(270deg, rgba(0,0,0,0.85) 0%, transparent 100%)',
                          }}
                        />

                        {/* Architectural Glass Split */}
                        <div
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background:
                              'linear-gradient(118deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.012) 46%, transparent 46.5%)',
                          }}
                        />

                        {/* Precision Emerald Left Wing Bracket */}
                        <div className="pointer-events-none absolute inset-y-[20%] left-[2.5cqw] flex gap-[0.3cqw]">
                          <div className="h-full w-[0.3cqw] -skew-x-[20deg] bg-emerald-400 shadow-[0_0_0.6cqw_rgba(52,211,153,0.65)]" />
                          <div className="h-full w-[0.14cqw] -skew-x-[20deg] bg-white/40" />
                        </div>

                        {/* Left Title Lockup + Animated Pulse Wave */}
                        <div className="relative z-10 flex items-center gap-[1.5cqw] pl-[1cqw]">
                          <div className="anim-slam-left flex items-baseline gap-[0.8cqw] font-display text-[5.1cqw] leading-[0.86] font-black italic tracking-tight">
                            <span
                              className="text-white"
                              style={{ textShadow: '0 0.25cqw 0.55cqw rgba(0,0,0,0.95)' }}
                            >
                              TIME
                            </span>
                            <span
                              className="text-emerald-300"
                              style={{
                                textShadow:
                                  '0 0 1cqw rgba(52,211,153,0.45), 0 0.25cqw 0.55cqw rgba(0,0,0,0.95)',
                              }}
                            >
                              OUT
                            </span>
                          </div>
                        </div>

                        {/* Right Side: Animated Pulse Equalizer + Segmented Kinetic Progress */}
                        <div className="anim-slam-right relative z-10 flex items-center gap-[1.4cqw] pr-[1cqw]">
                          {/* 4 Animated Vertical Wave Bars */}
                          <div className="flex h-[3.2cqw] items-center gap-[0.36cqw]">
                            <div className="anim-timeout-bar-1 h-full w-[0.42cqw] origin-center rounded-xs bg-emerald-300 shadow-[0_0_0.5cqw_rgba(52,211,153,0.6)]" />
                            <div className="anim-timeout-bar-2 h-full w-[0.42cqw] origin-center rounded-xs bg-white shadow-[0_0_0.5cqw_rgba(255,255,255,0.6)]" />
                            <div className="anim-timeout-bar-3 h-full w-[0.42cqw] origin-center rounded-xs bg-emerald-300 shadow-[0_0_0.5cqw_rgba(52,211,153,0.6)]" />
                            <div className="anim-timeout-bar-4 h-full w-[0.42cqw] origin-center rounded-xs bg-teal-300 shadow-[0_0_0.5cqw_rgba(94,234,212,0.6)]" />
                          </div>

                          {/* 8 Angled Depleting Kinetic Chrono Cells (No Numbers) */}
                          <div className="relative flex h-[2.4cqw] items-center gap-[0.38cqw] overflow-hidden px-[0.3cqw]">
                            {Array.from({ length: 8 }).map((_, idx) => {
                              const cellThreshold = idx / 8;
                              const isLit =
                                activeEvent.durationSec <= 0 || progressRatio > cellThreshold;
                              return (
                                <div
                                  key={idx}
                                  className="h-[1.85cqw] w-[0.92cqw] -skew-x-[18deg] transition-all duration-150"
                                  style={{
                                    background: isLit
                                      ? 'linear-gradient(180deg, #d1fae5 0%, #34d399 60%, #059669 100%)'
                                      : 'rgba(255, 255, 255, 0.1)',
                                    boxShadow: isLit
                                      ? '0 0 0.5cqw rgba(52, 211, 153, 0.55)'
                                      : 'none',
                                    opacity: isLit ? 1 : 0.35,
                                    transform: `skewX(-18deg) scaleY(${isLit ? 1 : 0.68})`,
                                  }}
                                />
                              );
                            })}

                            {/* Continuous Radar Light Sweep Across Cells */}
                            <div className="pointer-events-none absolute inset-0 overflow-hidden">
                              <div className="anim-timeout-radar h-full w-[4.5cqw] bg-gradient-to-r from-transparent via-white/45 to-transparent" />
                            </div>
                          </div>
                        </div>

                        {/* Precision Emerald Right Wing Bracket */}
                        <div className="pointer-events-none absolute inset-y-[20%] right-[2.5cqw] flex gap-[0.3cqw]">
                          <div className="h-full w-[0.14cqw] skew-x-[20deg] bg-white/40" />
                          <div className="h-full w-[0.3cqw] skew-x-[20deg] bg-emerald-400 shadow-[0_0_0.6cqw_rgba(52,211,153,0.65)]" />
                        </div>

                        {/* Subtle Continuous Sheen */}
                        <div className="pointer-events-none absolute inset-0 overflow-hidden">
                          <div className="h-full w-[10cqw] bg-gradient-to-r from-transparent via-emerald-200/18 to-transparent animate-sheen" />
                        </div>

                        {/* Smooth 60fps Continuous Bottom Progress Rail */}
                        <div className="absolute right-[5%] bottom-0 left-[5%] h-[0.3cqw] overflow-hidden bg-white/10">
                          <div
                            key={activeEvent.id}
                            className={`relative h-full w-full bg-gradient-to-r from-emerald-500 via-teal-300 to-white ${
                              activeEvent.durationSec > 0 ? 'anim-drain-left' : ''
                            }`}
                            style={
                              activeEvent.durationSec > 0
                                ? { animationDuration: `${activeEvent.durationSec}s` }
                                : undefined
                            }
                          >
                            <div className="absolute inset-y-0 right-0 w-[0.9cqw] bg-white shadow-[0_0_0.6cqw_#ffffff]" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Expanding Emerald Laser Seam */}
                  <div
                    className="anim-timeout-rim pointer-events-none mt-[0.15cqw] h-[0.14cqw] w-[60%] origin-center rounded-full"
                    style={{
                      background:
                        'linear-gradient(90deg, transparent 0%, #10b981 30%, #a7f3d0 50%, #10b981 70%, transparent 100%)',
                    }}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* =========================================================
          DEDICATED BOTTOM-RIGHT ONLY: LAST 5 / 4 / 3 / 2 / 1 MINUTE(S)
          ========================================================= */}
      <div
        className="absolute right-[3.2%] bottom-[13%] flex items-end justify-end"
        style={{
          width: '30cqw',
          transform: `scale(${scale / 100})`,
          transformOrigin: 'bottom right',
        }}
      >
        <div className="relative w-full aspect-[540/160] flex items-center justify-end">
          {/* Dedicated Persistent 3D VFX Engine Anchored in Bottom-Right */}
          <div className="pointer-events-none absolute -inset-x-[8%] -inset-y-[22%] z-10">
            <ThreeVfxCanvas eventKey={addonEventKey} triggerType={addonTriggerType} />
          </div>

          <AnimatePresence>
            {activeEvent && isLastMinuteType(activeEvent.type) && (() => {
              const meta = LAST_MINUTE_META[activeEvent.type];
              return (
                <motion.div
                  key={activeEvent.id}
                  initial={{ x: '115%', opacity: 0, rotate: 2.5, scale: 0.94 }}
                  animate={{
                    x: '0%',
                    opacity: 1,
                    rotate: 0,
                    scale: 1,
                    transition: { duration: 0.36, ease: [0.22, 1, 0.36, 1] },
                  }}
                  exit={{
                    x: '115%',
                    opacity: 0,
                    scale: 0.94,
                    transition: { duration: 0.24, ease: [0.55, 0, 1, 0.45] },
                  }}
                  className="absolute inset-0 z-20 flex items-center justify-end"
                >
                  <div className="relative w-[94%]">
                    {/* Layer 1: Hard-Edge Neo-Brutalist Offset Accent Underlay */}
                    <div
                      className="anim-genz-offset-lock clip-genz-wing pointer-events-none absolute inset-0"
                      style={{ background: meta.underlayGradient }}
                    />

                    {/* Layer 2: Crisp White Micro-Rim Framing the Ink Chassis */}
                    <div
                      className="clip-genz-wing relative p-[0.12cqw]"
                      style={{
                        background:
                          'linear-gradient(135deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.12) 60%, rgba(255,255,255,0.32) 100%)',
                      }}
                    >
                      {/* Matte Jet-Ink Body */}
                      <div
                        className="clip-genz-wing relative flex items-stretch gap-[1.15cqw] overflow-hidden p-[0.55cqw] pr-[1.5cqw]"
                        style={{
                          background: 'linear-gradient(145deg, #12141c 0%, #090a0f 100%)',
                        }}
                      >
                        {/* Subtle Clean Editorial Halftone Texture */}
                        <div className="texture-hud-dots pointer-events-none absolute inset-y-0 right-0 w-[55%] opacity-25" />

                        {/* 60fps Time-Reducing Smooth Wash Curtain */}
                        <div className="pointer-events-none absolute inset-0 overflow-hidden">
                          <div
                            key={activeEvent.id}
                            className={`relative h-full w-full ${
                              activeEvent.durationSec > 0 ? 'anim-drain-left' : ''
                            }`}
                            style={{
                              background: `linear-gradient(90deg, transparent 30%, ${meta.wipeColor} 100%)`,
                              ...(activeEvent.durationSec > 0
                                ? { animationDuration: `${activeEvent.durationSec}s` }
                                : {}),
                            }}
                          >
                            <div
                              className="absolute inset-y-0 right-0 w-[0.16cqw]"
                              style={{ backgroundColor: meta.accentHex }}
                            />
                          </div>
                        </div>

                        {/* Left Vibrant Kinetic Numeral Slab (Zero Blur / Crisp Contrast) */}
                        <div
                          className="clip-genz-numeral relative z-10 flex w-[6.8cqw] shrink-0 items-center justify-center overflow-hidden px-[0.35cqw] py-[0.65cqw]"
                          style={{ background: meta.tileGradient }}
                        >
                          {/* Subtle Clean Diagonal Gloss */}
                          <div
                            className="pointer-events-none absolute inset-0"
                            style={{
                              background:
                                'linear-gradient(135deg, rgba(255,255,255,0.32) 0%, transparent 48%)',
                            }}
                          />
                          <div className="pointer-events-none absolute inset-0 overflow-hidden">
                            <div className="h-full w-[4.5cqw] bg-gradient-to-r from-transparent via-white/35 to-transparent animate-sheen" />
                          </div>

                          <span
                            className="anim-genz-slot-down font-display tabular-nums relative block text-[5cqw] leading-[0.9] font-black italic"
                            style={{ color: meta.numeralColor }}
                          >
                            {meta.numeral}
                          </span>
                        </div>

                        {/* Right Editorial Typography + Kinetic Step Meter */}
                        <div className="relative z-10 flex flex-1 flex-col justify-center gap-[0.3cqw] py-[0.25cqw]">
                          {/* Top Line: LAST + 5 Live Depleting Geometric Bars */}
                          <div className="flex items-center justify-between gap-[0.8cqw]">
                            <div className="overflow-hidden">
                              <span className="anim-genz-slot-up-1 font-display block text-[1.25cqw] leading-none font-extrabold tracking-[0.28em] text-white/85 uppercase">
                                Last
                              </span>
                            </div>

                            {/* 5 Crisp Stepped Time-Reducing Bars */}
                            <div className="flex items-center gap-[0.24cqw]">
                              {Array.from({ length: 5 }).map((_, idx) => {
                                const isLit =
                                  activeEvent.durationSec <= 0 || progressRatio > idx / 5;
                                return (
                                  <div
                                    key={idx}
                                    className="h-[0.75cqw] w-[0.52cqw] -skew-x-[18deg] transition-all duration-100"
                                    style={{
                                      backgroundColor: isLit
                                        ? meta.accentHex
                                        : 'rgba(255,255,255,0.14)',
                                      opacity: isLit ? 1 : 0.35,
                                      transform: `skewX(-18deg) scaleY(${isLit ? 1 : 0.6})`,
                                    }}
                                  />
                                );
                              })}
                            </div>
                          </div>

                          {/* Main Bold Display Unit */}
                          <div className="overflow-hidden">
                            <span
                              className="anim-genz-slot-up-2 font-display block text-[3.1cqw] leading-[0.86] font-black italic tracking-[0.03em] text-white uppercase"
                            >
                              {meta.unit}
                            </span>
                          </div>
                        </div>

                        {/* 60fps Bottom Time-Reducing Progress Rail */}
                        <div className="absolute right-0 bottom-0 left-0 h-[0.34cqw] overflow-hidden bg-white/10">
                          <div
                            key={activeEvent.id}
                            className={`relative h-full w-full bg-gradient-to-r ${meta.barGradient} ${
                              activeEvent.durationSec > 0 ? 'anim-drain-left' : ''
                            }`}
                            style={
                              activeEvent.durationSec > 0
                                ? { animationDuration: `${activeEvent.durationSec}s` }
                                : undefined
                            }
                          >
                            <div className="absolute inset-y-0 right-0 w-[0.75cqw] bg-white" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })()}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
