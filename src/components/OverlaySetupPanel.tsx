import { Check, Copy, ExternalLink, Monitor } from 'lucide-react';
import { useState } from 'react';
import type { ObsConfig } from '../raid/types/kabaddi';

interface OverlaySetupPanelProps {
  obsConfig: ObsConfig;
}

export function OverlaySetupPanel({ obsConfig }: OverlaySetupPanelProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [includeObsParams, setIncludeObsParams] = useState(true);

  const baseOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  const params = new URLSearchParams({ mode: 'overlay' });
  if (includeObsParams) {
    params.set('obsHost', obsConfig.host || 'localhost');
    params.set('obsPort', String(obsConfig.port || 4455));
    if (obsConfig.password) {
      params.set('obsPw', obsConfig.password);
    }
  }

  const overlayUrl = `${baseOrigin}/?${params.toString()}`;

  const obsCustomCss = `body { background-color: rgba(0, 0, 0, 0); margin: 0px auto; overflow: hidden; }`;

  const electronMainSnippet = `const { app, BrowserWindow } = require('electron');

function createControlWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 820,
    backgroundColor: '#090C12',
    autoHideMenuBar: true,
    title: 'KabaddiCast VFX Studio',
  });
  win.loadURL('${baseOrigin}/');
}

app.whenReady().then(createControlWindow);`;

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // clipboard fallback ignored
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* OBS Browser Source Card */}
      <section className="raid-panel rounded-xl border border-slate-800 bg-[#111622] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-white">
              OBS Browser Source Overlay URL
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Add this URL as a Browser Source in OBS Studio above your Kabaddi match camera feed. It renders with a 100% transparent background and reacts instantly to your triggers.
            </p>
          </div>

          <a
            href={overlayUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#090C12] px-4 py-2 text-xs font-semibold text-slate-100 whitespace-nowrap shrink-0 hover:border-slate-600 hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Test Overlay Page
          </a>
        </div>

        <div className="mt-5 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              readOnly
              value={overlayUrl}
              className="font-mono-tabular flex-1 rounded-lg border border-slate-700 bg-[#090C12] px-3.5 py-2.5 text-xs text-cyan-200 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void copyValue('url', overlayUrl)}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-cyan-400 px-5 py-2.5 text-xs font-semibold text-slate-950 whitespace-nowrap shrink-0 hover:bg-cyan-300"
            >
              {copiedField === 'url' ? (
                <>
                  <Check className="h-4 w-4" />
                  Copied URL
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy Browser Source URL
                </>
              )}
            </button>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-400">
            <input
              type="checkbox"
              checked={includeObsParams}
              onChange={(e) => setIncludeObsParams(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-700 accent-cyan-400"
            />
            <span>Include OBS WebSocket parameters in URL for local OBS CustomEvent listening</span>
          </label>

          {/* Recommended OBS Settings Grid */}
          <div className="grid grid-cols-2 gap-4 border-t border-slate-800 pt-5 sm:grid-cols-4">
            <div>
              <div className="text-xs text-slate-400">Width</div>
              <div className="font-mono-tabular mt-1 text-base font-semibold text-white">
                1920 px
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Height</div>
              <div className="font-mono-tabular mt-1 text-base font-semibold text-white">
                1080 px
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">FPS</div>
              <div className="font-mono-tabular mt-1 text-base font-semibold text-white">
                60
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Audio</div>
              <div className="mt-1 text-base font-semibold text-white">
                Control via OBS
              </div>
            </div>
          </div>

          <div className="pt-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">
                OBS Browser Source Custom CSS
              </span>
              <button
                type="button"
                onClick={() => void copyValue('css', obsCustomCss)}
                className="cursor-pointer text-xs font-medium text-cyan-300 hover:text-cyan-200"
              >
                {copiedField === 'css' ? 'Copied' : 'Copy CSS'}
              </button>
            </div>
            <pre className="font-mono-tabular mt-1.5 overflow-x-auto rounded-lg border border-slate-800 bg-[#090C12] p-3 text-xs text-slate-300">
              {obsCustomCss}
            </pre>
          </div>
        </div>
      </section>

      {/* Electron Desktop App Wrapper Guide */}
      <section className="rounded-xl border border-slate-800 bg-[#111622] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-[#090C12] text-slate-200">
              <Monitor className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-xl font-bold tracking-wide text-white">
                Run as Electron Desktop Stream Deck
              </h3>
              <p className="text-xs text-slate-400">
                Optional: Wrap the control deck in a dedicated Electron desktop window on your streaming PC.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void copyValue('electron', electronMainSnippet)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-[#090C12] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-slate-600"
          >
            {copiedField === 'electron' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied main.js
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy electron main.js
              </>
            )}
          </button>
        </div>

        <pre className="font-mono-tabular mt-4 overflow-x-auto rounded-lg border border-slate-800 bg-[#090C12] p-4 text-xs leading-relaxed text-slate-300">
          {electronMainSnippet}
        </pre>
      </section>
    </div>
  );
}
