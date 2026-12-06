import { Check, Copy, ExternalLink, Monitor } from 'lucide-react';
import { useState } from 'react';

interface OverlaySetupPanelProps {
  overlayUrl?: string;
}

export function OverlaySetupPanel({ overlayUrl }: OverlaySetupPanelProps) {
  const [copied, setCopied] = useState(false);
  const baseOrigin = typeof window !== 'undefined'
    ? (window.location.protocol === 'file:' ? 'http://127.0.0.1:3210' : window.location.origin)
    : 'http://127.0.0.1:3210';
  const combinedUrl = overlayUrl || `${baseOrigin}/overlay?overlay=1`;

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(combinedUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard permissions may be unavailable in older embedded browser builds.
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="raid-panel rounded-xl border border-slate-800 bg-[#111622] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-white">
              Unified Scoreboard + Raid Effects Output
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-slate-400">
              This is the only transparent Browser Input you need in vMix. It renders the selected scoreboard
              layout and all raid-effect animations together, using the same live scoreboard data and local
              raid trigger service.
            </p>
          </div>
          <a
            href={combinedUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-700 bg-[#090C12] px-4 py-2 text-xs font-semibold text-slate-100 whitespace-nowrap hover:border-slate-600 hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Preview Combined Output
          </a>
        </div>

        <div className="mt-5 space-y-5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              readOnly
              value={combinedUrl}
              className="font-mono-tabular min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#090C12] px-3.5 py-2.5 text-xs text-cyan-200 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void copyUrl()}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-cyan-400 px-5 py-2.5 text-xs font-semibold text-slate-950 whitespace-nowrap hover:bg-cyan-300"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copied URL' : 'Copy One Browser Source URL'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-slate-800 pt-5 sm:grid-cols-4">
            <div>
              <div className="text-xs text-slate-400">Width</div>
              <div className="font-mono-tabular mt-1 text-base font-semibold text-white">1920 px</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Height</div>
              <div className="font-mono-tabular mt-1 text-base font-semibold text-white">1080 px</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Frame rate</div>
              <div className="font-mono-tabular mt-1 text-base font-semibold text-white">Match vMix</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Background</div>
              <div className="mt-1 text-base font-semibold text-white">Transparent</div>
            </div>
          </div>

          <div className="rounded-xl border border-cyan-400/20 bg-cyan-500/5 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-cyan-100">
              <Monitor className="h-4 w-4" />
              One input · One render page
            </div>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              Do not add <code>/raid?mode=overlay</code> as a second Browser Input. Raid effects are already
              composited over the scoreboard in this URL. Your existing eight vMix trigger scripts continue
              to send events to the local service.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
