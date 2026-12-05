import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Info,
  Monitor,
  Radio,
  Server,
  Square,
  Wifi,
} from 'lucide-react';

type OverlayDesign = 'exact' | 'turbo' | 'velocity-v16' | 'half-glass' | 'turbo-v3' | 'velocity-v15';

const HOST_STORAGE_KEY = 'kabaddi-overlay-controller-host';
const PORT_STORAGE_KEY = 'kabaddi-overlay-controller-port';
const HALF_LABEL_STORAGE_KEY = 'kabaddi-overlay-half-label';
const DESIGN_STORAGE_KEY = 'kabaddi-overlay-design';

const VMIX_SCRIPTS = [
  { command: 'IN', file: 'Turbo_Overlay_IN.vb', title: 'Overlay IN', key: 'Your chosen key' },
  { command: 'OUT', file: 'Turbo_Overlay_OUT.vb', title: 'Overlay OUT', key: 'Your chosen key' },
  { command: 'TEAM_A_MINUS', file: 'Team_A_Player_Minus.vb', title: 'Team A · Player −', key: 'Your chosen key' },
  { command: 'TEAM_A_PLUS', file: 'Team_A_Player_Plus.vb', title: 'Team A · Player +', key: 'Your chosen key' },
  { command: 'TEAM_B_MINUS', file: 'Team_B_Player_Minus.vb', title: 'Team B · Player −', key: 'Your chosen key' },
  { command: 'TEAM_B_PLUS', file: 'Team_B_Player_Plus.vb', title: 'Team B · Player +', key: 'Your chosen key' },
];

const RAID_EFFECT_SCRIPTS = [
  { type: 'do_or_die', file: 'Raid_Do_Or_Die.vb', title: 'Do or Die' },
  { type: 'super_tackle', file: 'Raid_Super_Tackle.vb', title: 'Super Tackle' },
  { type: 'timeout', file: 'Raid_Time_Out.vb', title: 'Time Out' },
  { type: 'last_5_min', file: 'Raid_Last_5_Min.vb', title: 'Last 5 Minutes' },
  { type: 'last_4_min', file: 'Raid_Last_4_Min.vb', title: 'Last 4 Minutes' },
  { type: 'last_3_min', file: 'Raid_Last_3_Min.vb', title: 'Last 3 Minutes' },
  { type: 'last_2_min', file: 'Raid_Last_2_Min.vb', title: 'Last 2 Minutes' },
  { type: 'last_1_min', file: 'Raid_Last_1_Min.vb', title: 'Last 1 Minute' },
];

export function DesktopSetup() {
  const [host, setHost] = useState(() => {
    try {
      return localStorage.getItem(HOST_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [port, setPort] = useState(() => {
    try {
      return localStorage.getItem(PORT_STORAGE_KEY) || '8765';
    } catch {
      return '8765';
    }
  });
  const [halfLabel, setHalfLabel] = useState(() => {
    try {
      return localStorage.getItem(HALF_LABEL_STORAGE_KEY) ?? '1ST HALF';
    } catch {
      return '1ST HALF';
    }
  });
  const [design, setDesign] = useState<OverlayDesign>(() => {
    try {
      const saved = localStorage.getItem(DESIGN_STORAGE_KEY) as OverlayDesign | null;
      return saved && ['exact', 'turbo', 'velocity-v16', 'half-glass', 'turbo-v3', 'velocity-v15'].includes(saved) ? saved : 'velocity-v16';
    } catch {
      return 'velocity-v16';
    }
  });
  const [serverRunning, setServerRunning] = useState(false);
  const [sourceUrl, setSourceUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const unsubscribe = window.kabaddiDesktop?.onServerStopped(() => {
      setServerRunning(false);
      setSourceUrl('');
      setNotice('Local overlay server stopped.');
    });
    return () => unsubscribe?.();
  }, []);

  // Push layout and period changes to the active Browser Source without changing its URL.
  useEffect(() => {
    if (!serverRunning || !window.kabaddiDesktop) return;

    const cleanHost = host.trim();
    const cleanPort = Number(port);
    const cleanLabel = halfLabel.trim();
    if (
      !cleanHost ||
      !/^[a-zA-Z0-9.-]+$/.test(cleanHost) ||
      cleanHost.includes('..') ||
      !Number.isInteger(cleanPort) ||
      cleanPort < 1 ||
      cleanPort > 65535 ||
      cleanLabel.length > 24
    ) return;

    const timer = window.setTimeout(() => {
      void window.kabaddiDesktop?.updateOverlaySettings(cleanHost, cleanPort, design, cleanLabel)
        .then((result) => {
          if (result.ok) {
            try {
              localStorage.setItem(HOST_STORAGE_KEY, cleanHost);
              localStorage.setItem(PORT_STORAGE_KEY, String(cleanPort));
              localStorage.setItem(HALF_LABEL_STORAGE_KEY, cleanLabel);
              localStorage.setItem(DESIGN_STORAGE_KEY, design);
            } catch {
              // Live settings still apply for this session.
            }
            setNotice('Live overlay updated. Keep the same Browser Source URL.');
          } else {
            setError(result.message || 'Could not update the live overlay.');
          }
        })
        .catch((err) => setError(err instanceof Error ? err.message : 'Could not update the live overlay.'));
    }, 80);

    return () => window.clearTimeout(timer);
  }, [serverRunning, host, port, design, halfLabel]);

  const startServer = async () => {
    const cleanHost = host.trim();
    const cleanPort = Number(port);
    const cleanLabel = halfLabel.trim();

    if (!cleanHost) {
      setError('Enter the IP address of the computer running your existing Python Kabaddi scoreboard.');
      return;
    }
    if (!/^[a-zA-Z0-9.-]+$/.test(cleanHost) || cleanHost.includes('..')) {
      setError('Enter a valid IP address or computer hostname. Do not include ws://.');
      return;
    }
    if (!Number.isInteger(cleanPort) || cleanPort < 1 || cleanPort > 65535) {
      setError('Port must be a number between 1 and 65535.');
      return;
    }
    if (cleanLabel.length > 24) {
      setError('Half-time label must be 24 characters or fewer.');
      return;
    }

    if (!window.kabaddiDesktop) {
      setError('Open the installed Windows application to start its local Browser Source server.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await window.kabaddiDesktop.startOverlayServer(
        cleanHost,
        cleanPort,
        design,
        cleanLabel,
      );
      if (!result.ok || !result.url) {
        setError(result.message || 'Could not start the local overlay server.');
        return;
      }

      try {
        localStorage.setItem(HOST_STORAGE_KEY, cleanHost);
        localStorage.setItem(PORT_STORAGE_KEY, String(cleanPort));
        localStorage.setItem(HALF_LABEL_STORAGE_KEY, cleanLabel);
        localStorage.setItem(DESIGN_STORAGE_KEY, design);
      } catch {
        // The generated URL is still usable for this session.
      }

      setSourceUrl(result.url);
      setServerRunning(true);
      setNotice(result.message || 'Overlay page is ready for OBS.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the local overlay server.');
    } finally {
      setBusy(false);
    }
  };

  const stopServer = async () => {
    setBusy(true);
    try {
      await window.kabaddiDesktop?.stopOverlayServer();
      setServerRunning(false);
      setSourceUrl('');
      setNotice('Local overlay server stopped.');
    } finally {
      setBusy(false);
    }
  };

  const copyText = async (value: string, successMessage: string) => {
    if (!window.kabaddiDesktop) return;
    const result = await window.kabaddiDesktop.copyText(value);
    setNotice(result.ok ? successMessage : 'Could not copy text.');
  };

  const openRaidConsole = async () => {
    if (!window.kabaddiDesktop) {
      setError('Open the installed Windows application to launch Raid Effects.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await window.kabaddiDesktop.openRaidConsole();
      if (!result.ok) setError(result.message || 'Could not open Raid Effects Console.');
      else setNotice('Raid Effects Console opened. Add its transparent output URL to vMix.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open Raid Effects Console.');
    } finally {
      setBusy(false);
    }
  };

  const sourceBase = sourceUrl ? sourceUrl.slice(0, sourceUrl.indexOf('/overlay')) : '';
  const vmixBaseUrl = sourceBase ? `${sourceBase}/vmix?cmd=` : '';

  return (
    <div className="setup-page">
      <div className="setup-shell">
        <header className="setup-header">
          <div className="brand-mark"><Radio size={23} /></div>
          <div>
            <p className="eyebrow">SV MEDIA · BROADCAST TOOLS</p>
            <h1>Kabaddi Scoreboard Overlay</h1>
            <p className="header-subtitle">A shared local overlay service for OBS and vMix Browser Sources.</p>
          </div>
        </header>

        <section className="setup-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">PYTHON CONTROLLER</p>
              <h2>Connect to scoreboard computer</h2>
            </div>
            <span className={serverRunning ? 'status-pill status-connected' : 'status-pill'}>
              <span className="status-dot" />
              {serverRunning ? 'SERVICE READY' : 'STOPPED'}
            </span>
          </div>

          <label className="field-label" htmlFor="controller-host">Scoreboard computer IP address</label>
          <input
            id="controller-host"
            className="setup-input"
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="Example: 192.168.1.101"
            value={host}
            onChange={(event) => setHost(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void startServer();
            }}
          />
          <p className="field-help">
            Enter the IP of the laptop running your existing Python Kabaddi scoreboard.
            For testing on this same PC, use <code>127.0.0.1</code>.
          </p>

          <label className="field-label" htmlFor="controller-port">Python WebSocket port</label>
          <input
            id="controller-port"
            className="setup-input port-input"
            type="number"
            min="1"
            max="65535"
            value={port}
            onChange={(event) => setPort(event.target.value)}
          />
          <p className="field-help">Keep this at 8765 for your existing Python scoreboard.</p>

          <label className="field-label" htmlFor="overlay-design">Scoreboard design</label>
          <select
            id="overlay-design"
            className="setup-input design-select"
            value={design}
            onChange={(event) => setDesign(event.target.value as OverlayDesign)}
          >
            <option value="velocity-v16">Design 1 — Kabaddi Velocity v16 (Latest)</option>
            <option value="half-glass">Design 2 — Half Glass Effect</option>
            <option value="turbo-v3">Design 3 — Turbo V3 · Reference Center</option>
            <option value="velocity-v15">Design 4 — Kabaddi Velocity v15</option>
            <option value="exact">Design 5 — SV MEDIA Cyber Armour (Classic)</option>
            <option value="turbo">Design 6 — Turbo Crystal (Classic)</option>
          </select>
          <p className="field-help">
            Switch between all six layouts at any time. Velocity v16 is the latest build; Half Glass,
            Turbo V3 and Velocity v15 use the supplied SVG designs. The selected layout changes live in vMix.
          </p>

          <label className="field-label" htmlFor="half-time-label">Half-time / period label</label>
          <input
            id="half-time-label"
            className="setup-input"
            type="text"
            maxLength={24}
            autoComplete="off"
            placeholder="1ST HALF, 2ND HALF, FINAL"
            value={halfLabel}
            onChange={(event) => setHalfLabel(event.target.value)}
          />
          <p className="field-help">
            Change this during the match (for example, 1ST HALF to 2ND HALF). The current overlay updates
            automatically—no need to regenerate or copy the Browser Source URL again.
          </p>

          {error && <div className="error-message" role="alert">{error}</div>}
          {notice && <div className="connection-status"><Wifi size={17} /><span>{notice}</span></div>}

          <p className="field-help">
            <strong>Live switching:</strong> copy the Browser Source URL once. Layout and half/period changes are
            sent to the running overlay automatically; do not remove and re-add the source in vMix.
          </p>

          <div className="action-row">
            <button
              className="primary-action"
              type="button"
              onClick={() => void startServer()}
              disabled={busy}
            >
              <Server size={17} />
              {busy ? 'Starting…' : serverRunning ? 'Apply Connection Settings' : 'Start Overlay Service'}
            </button>
            <button
              className="secondary-action"
              type="button"
              onClick={() => void stopServer()}
              disabled={busy || !serverRunning}
              title="Stop the local OBS / vMix Browser Source server"
            >
              <Square size={15} /> Stop
            </button>
          </div>

          {sourceUrl && (
            <div className="browser-url-panel">
              <div className="browser-url-heading">
                <span>BROWSER SOURCE URL</span>
                <span className="url-ready"><CheckCircle2 size={13} /> READY</span>
              </div>
              <div className="browser-url-value">{sourceUrl}</div>
              <button
                className="copy-url-button"
                type="button"
                onClick={() => void copyText(sourceUrl, 'Browser Source URL copied.')}
              >
                <Copy size={15} /> Copy URL
              </button>
            </div>
          )}
        </section>

        <section className="setup-card vmix-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">VMIX-CONTROL-READY LAYOUTS</p>
              <h2>vMix animation & raid-effect controls</h2>
            </div>
            <Monitor size={21} className="muted-icon" />
          </div>

          {['turbo', 'velocity-v16', 'turbo-v3', 'velocity-v15'].includes(design) && (
            <>
              <p className="field-help vmix-intro">
                These six layout scripts control overlay IN/OUT animation and player counters. Add each VB.NET
                script under vMix Settings → Scripting, then create a Shortcut with Function <strong>ScriptStart</strong>.
                Player scripts work with Velocity v16, Turbo V3, Velocity v15 and classic Turbo; counts stay between 0 and 7.
              </p>
              <div className="vmix-script-group">
                <h3>Layout animation</h3>
                {VMIX_SCRIPTS.slice(0, 2).map((script) => (
                  <div className="vmix-script-row" key={script.command}>
                    <div><strong>{script.title}</strong><span>{script.file}</span></div>
                    {sourceBase && (
                      <a className="script-download" href={`${sourceBase}/vmix-scripts/${script.file}`} download>
                        <Download size={14} /> Download
                      </a>
                    )}
                  </div>
                ))}
              </div>
              <div className="vmix-script-group">
                <h3>Players on court · Four separate keys</h3>
                {VMIX_SCRIPTS.slice(2).map((script) => (
                  <div className="vmix-script-row" key={script.command}>
                    <div><strong>{script.title}</strong><span>{script.file}</span></div>
                    {sourceBase && (
                      <a className="script-download" href={`${sourceBase}/vmix-scripts/${script.file}`} download>
                        <Download size={14} /> Download
                      </a>
                    )}
                  </div>
                ))}
              </div>
              {vmixBaseUrl && (
                <div className="vmix-endpoint-panel">
                  <div className="browser-url-heading">
                    <span>VMIX COMMAND BASE URL</span>
                    <span className="url-ready"><CheckCircle2 size={13} /> LOCAL</span>
                  </div>
                  <div className="browser-url-value">{vmixBaseUrl}[COMMAND]</div>
                  <button className="copy-url-button" type="button" onClick={() => void copyText(vmixBaseUrl, 'vMix command base URL copied.')}>
                    <Copy size={15} /> Copy command base URL
                  </button>
                </div>
              )}
            </>
          )}

          <div className="vmix-script-group">
            <h3>Raid Effects · Eight separate trigger scripts</h3>
            <p className="field-help vmix-intro">
              These eight shortcuts trigger the transparent Raid Effects overlay from vMix. They work independently
              of the selected scoreboard layout. Each effect uses the duration currently saved in the Raid Effects Console.
            </p>
            {RAID_EFFECT_SCRIPTS.map((script) => (
              <div className="vmix-script-row" key={script.type}>
                <div><strong>{script.title}</strong><span>{script.file}</span></div>
                {sourceBase ? (
                  <a className="script-download" href={`${sourceBase}/vmix-scripts/${script.file}`} download={script.file}>
                    <Download size={14} /> Download
                  </a>
                ) : (
                  <span className="field-help">Start Overlay Service to download</span>
                )}
              </div>
            ))}
          </div>

          <div className="tip-box">
            <Info size={17} />
            <p>
              In vMix, open Settings → Scripting and add each downloaded VB.NET file. Then add a Shortcut,
              choose Function <strong>ScriptStart</strong>, select that script and assign a key. Keep vMix and
              this app running on the same PC, and start Overlay Service before using the raid shortcuts.
              vMix VB.NET Scripting is available in vMix 4K and Pro editions.
            </p>
          </div>
        </section>

        <section className="setup-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">INTEGRATED BROADCAST MODULE</p>
              <h2>Raid Effects Console</h2>
            </div>
            <Monitor size={21} className="muted-icon" />
          </div>
          <p className="field-help">
            Open the integrated 3rd Raid effects controller. It shares this application's local
            service and includes Do or Die, Super Tackle, Time Out and Last 5–1 Minute effects.
          </p>
          <div className="action-row">
            <button className="primary-action" type="button" onClick={() => void openRaidConsole()} disabled={busy}>
              <Monitor size={17} />
              {busy ? 'Opening…' : 'Open Raid Effects Console'}
            </button>
          </div>
          <p className="field-help">vMix transparent Browser Source: <code>http://127.0.0.1:3210/raid?mode=overlay</code></p>
        </section>

        <section className="setup-card howto-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">OBS STUDIO · VMIX</p>
              <h2>Use it in your stream</h2>
            </div>
            <Monitor size={21} className="muted-icon" />
          </div>
          <ol className="steps-list">
            <li><span>1</span><p>Start your existing Python Kabaddi scoreboard on the operator computer.</p></li>
            <li><span>2</span><p>Enter its IP address above, keep port <strong>8765</strong>, choose a design and click <strong>Start Overlay Service</strong>.</p></li>
            <li><span>3</span><p>Copy the Browser Source URL once and add it in OBS or vMix. Keep that same source for the whole match.</p></li>
            <li><span>4</span><p>Set Browser Source dimensions to <strong>1920 × 1080</strong> and keep its background transparent.</p></li>
          </ol>
          <div className="tip-box">
            <Info size={17} />
            <p>The scoreboard appears inside your OBS or vMix Browser Source, not over your Windows desktop. Close this settings window to send the app to the system tray; the local server will keep running.</p>
          </div>
        </section>

        <footer className="setup-footer">
          <span><CheckCircle2 size={14} /> Overlay only · No duplicate scoreboard controller</span>
          <span>SV MEDIA</span>
        </footer>
      </div>
    </div>
  );
}
