import { useEffect, useMemo, useRef, useState } from 'react';
import { VfxOverlay } from './VfxOverlay';
import { playTriggerSound } from '../lib/soundFx';
import type { ActiveVfxEvent, OverlaySettings } from '../raid/types/kabaddi';
import { ExactScoreboard } from './ExactScoreboard';
import { BroadcastBug } from './BroadcastBug';
import { INITIAL_SCOREBOARD_STATE } from '../data/presets';
import type { RaidingTeam, ScoreboardState } from '../types/scoreboard';
import type { MatchPhase, TeamState } from '../types/kabaddi';

type ControllerMessage = {
  team1_name?: unknown;
  team1_score?: unknown;
  team2_name?: unknown;
  team2_score?: unknown;
  timer?: unknown;
  timer_running?: unknown;
  raiding_team?: unknown;
};

type VmixCommand =
  | 'IN'
  | 'OUT'
  | 'TEAM_A_MINUS'
  | 'TEAM_A_PLUS'
  | 'TEAM_B_MINUS'
  | 'TEAM_B_PLUS';

function parseTimer(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.max(0, value) : null;
  }
  if (typeof value !== 'string' || !value.trim()) return null;

  const input = value.trim();
  if (input.includes(':')) {
    const parts = input.split(':');
    if (parts.length !== 2) return null;
    const minutes = Number(parts[0]);
    const seconds = Number(parts[1]);
    if (
      !Number.isFinite(minutes) ||
      !Number.isFinite(seconds) ||
      minutes < 0 ||
      seconds < 0 ||
      seconds >= 60
    ) return null;
    return minutes * 60 + seconds;
  }

  const parsed = Number(input);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : null;
}

function parseNumber(value: unknown, fallback: number): number {
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim()
        ? Number(value)
        : Number.NaN;
  return Number.isFinite(parsed) ? Math.round(parsed) : fallback;
}

function parseBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === '1' || value === 'true') return true;
  if (value === 0 || value === '0' || value === 'false') return false;
  return fallback;
}

function parseRaidingTeam(value: unknown): RaidingTeam | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim().toLowerCase();

  if (['left', 'team1', 'team 1', '1', 'a'].includes(text)) return 'left';
  if (['right', 'team2', 'team 2', '2', 'b'].includes(text)) return 'right';
  if (['none', 'off', '0', 'false', ''].includes(text)) return 'none';

  return null;
}


type OverlayDesign = 'exact' | 'turbo' | 'velocity-v16' | 'half-glass' | 'turbo-v3' | 'velocity-v15';
type SvgLayoutName = 'velocity-v16' | 'half-glass' | 'turbo-v3' | 'velocity-v15';
type LiveOverlaySettings = { design: OverlayDesign; halfLabel: string; host: string; port: string };
type SvgOverlayData = {
  teamA: string;
  teamB: string;
  scoreA: number;
  scoreB: number;
  raidTime: number;
  half: string;
  playersA: number;
  playersB: number;
};
type SvgAnimationCommand = { command: 'IN' | 'OUT'; sequence: number };

const DEFAULT_RAID_SETTINGS: OverlaySettings = {
  position: 'bottom-center',
  scale: 100,
  soundEnabled: true,
  durations: {
    do_or_die: 3,
    super_tackle: 3,
    timeout: 3,
    last_5_min: 3,
    last_4_min: 3,
    last_3_min: 3,
    last_2_min: 3,
    last_1_min: 3,
  },
};

function isOverlayDesign(value: unknown): value is OverlayDesign {
  return typeof value === 'string' &&
    ['exact', 'turbo', 'velocity-v16', 'half-glass', 'turbo-v3', 'velocity-v15'].includes(value);
}

function isSvgLayout(value: OverlayDesign): value is SvgLayoutName {
  return value === 'velocity-v16' || value === 'half-glass' || value === 'turbo-v3' || value === 'velocity-v15';
}

function SvgLayoutOverlay({
  layout,
  data,
  command,
}: {
  layout: SvgLayoutName;
  data: SvgOverlayData;
  command: SvgAnimationCommand | null;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const initialCommandSequence = useRef(command?.sequence ?? 0);
  const lastDataRef = useRef<SvgOverlayData | null>(null);
  const lastCommandSequence = useRef(command?.sequence ?? 0);

  // One SVG frame only: render each design at its native 1600 × 240 canvas
  // and scale it as a single unit inside the shared 1920 × 1080 stage.
  useEffect(() => {
    const stage = stageRef.current;
    const frame = frameRef.current;
    if (!stage || !frame) return;

    const updateScale = () => {
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      if (width <= 0 || height <= 0) return;
      const scale = Math.min(width / 1920, height / 1080);
      frame.style.transform = `translate(-50%, -50%) scale(${scale})`;
    };

    updateScale();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateScale, { passive: true });
      return () => window.removeEventListener('resize', updateScale);
    }

    const observer = new ResizeObserver(updateScale);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [layout]);

  // Only send values which have actually changed. In particular, a raid-clock
  // tick must never replay team-name/half-label transitions or touch player dots.
  useEffect(() => {
    if (!ready) return;
    const previous = lastDataRef.current;
    const changed: Record<string, string | number> = {};
    (Object.keys(data) as (keyof SvgOverlayData)[]).forEach((key) => {
      if (!previous || previous[key] !== data[key]) {
        changed[key] = data[key];
      }
    });
    lastDataRef.current = { ...data };
    if (Object.keys(changed).length === 0) return;

    const payload = { ...changed };
    if (typeof changed.half === 'string') {
      payload.halfLabel = changed.half;
      payload.period = changed.half;
      payload.periodLabel = changed.half;
    }

    frameRef.current?.contentWindow?.postMessage(
      { type: 'kabaddi-scoreboard:update', data: payload },
      window.location.origin,
    );
  }, [ready, data]);

  useEffect(() => {
    if (!ready || !command || command.sequence <= lastCommandSequence.current) return;
    lastCommandSequence.current = command.sequence;
    frameRef.current?.contentWindow?.postMessage(
      { type: 'kabaddi-scoreboard:command', command: command.command },
      window.location.origin,
    );
  }, [ready, command]);

  return (
    <div
      ref={stageRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    >
      <iframe
        ref={frameRef}
        title="Kabaddi scoreboard live SVG layout"
        src={'/scoreboard-layouts/' + layout + '.svg'}
        onLoad={() => {
          setReady(true);
          if (
            layout === 'velocity-v16' &&
            (command?.sequence ?? 0) === initialCommandSequence.current
          ) {
            window.requestAnimationFrame(() => {
              frameRef.current?.contentWindow?.postMessage(
                { type: 'kabaddi-scoreboard:command', command: 'IN' },
                window.location.origin,
              );
            });
          }
        }}
        allow="autoplay"
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: '1600px',
          height: '240px',
          transform: 'translate(-50%, -50%) scale(1)',
          transformOrigin: 'center center',
          border: 0,
          display: 'block',
          background: 'transparent',
        }}
      />
    </div>
  );
}
export function OverlayScreen() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);

  useEffect(() => {
    document.documentElement.classList.add('overlay-mode');
    return () => document.documentElement.classList.remove('overlay-mode');
  }, []);
  const [liveSettings, setLiveSettings] = useState<LiveOverlaySettings>(() => ({
    design: isOverlayDesign(params.get('design')) ? params.get('design') as OverlayDesign : 'velocity-v16',
    halfLabel: params.get('halfLabel') || '1ST HALF',
    host: (params.get('host') || '127.0.0.1').trim(),
    port: (params.get('port') || '8765').trim(),
  }));

  useEffect(() => {
    // The local server sends the current settings as the first SSE message.
    // Using a second GET here can race with a newer edit and overwrite it.
    const events = new EventSource('/api/overlay/events');
    events.onmessage = (event) => {
      try {
        const value = JSON.parse(event.data) as unknown;
        if (!value || typeof value !== 'object') return;
        const data = value as Record<string, unknown>;
        setLiveSettings((current) => ({
          design: isOverlayDesign(data.design) ? data.design : current.design,
          halfLabel:
            typeof data.halfLabel === 'string'
              ? data.halfLabel
              : typeof data.periodLabel === 'string'
                ? data.periodLabel
                : current.halfLabel,
          host: typeof data.host === 'string' && data.host.trim() ? data.host.trim() : current.host,
          port: Number.isInteger(Number(data.port)) && Number(data.port) > 0 ? String(data.port) : current.port,
        }));
      } catch {
        // Ignore malformed settings events; the last valid settings stay active.
      }
    };
    return () => events.close();
  }, []);

  // Raid effects share this transparent page with the scoreboard. The VFX engine
  // remains idle between events; its existing animation and quality settings are unchanged.
  useEffect(() => {
    let expireTimer: number | null = null;

    const clearActiveEvent = () => {
      if (expireTimer !== null) {
        window.clearTimeout(expireTimer);
        expireTimer = null;
      }
      setActiveRaidEvent(null);
    };

    const applyTrigger = (event: ActiveVfxEvent, playSound: boolean) => {
      if (!event || !event.id || lastRaidEventIdRef.current === event.id) return;
      lastRaidEventIdRef.current = event.id;

      if (expireTimer !== null) window.clearTimeout(expireTimer);
      setActiveRaidEvent(event);

      if (playSound && raidSoundEnabledRef.current) {
        playTriggerSound(event.type);
      }

      if (event.durationSec > 0) {
        const elapsed = Math.max(0, (Date.now() - event.triggeredAt) / 1000);
        const waitMs = Math.max(0, (event.durationSec - elapsed) * 1000);
        expireTimer = window.setTimeout(() => {
          setActiveRaidEvent((current) => current?.id === event.id ? null : current);
          expireTimer = null;
        }, waitMs);
      }
    };

    const events = new EventSource('/api/raid/events');
    events.addEventListener('init', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent<string>).data) as {
          activeEvent?: ActiveVfxEvent | null;
          settings?: OverlaySettings;
        };
        if (data.settings) {
          setRaidSettings(data.settings);
          raidSoundEnabledRef.current = data.settings.soundEnabled;
        }
        if (data.activeEvent) applyTrigger(data.activeEvent, false);
      } catch {
        // Keep the last valid raid state if the initial event is malformed.
      }
    });

    events.addEventListener('trigger', (event) => {
      try {
        const activeEvent = JSON.parse((event as MessageEvent<string>).data) as ActiveVfxEvent;
        applyTrigger(activeEvent, true);
      } catch {
        // Ignore malformed trigger messages.
      }
    });

    events.addEventListener('clear', clearActiveEvent);
    events.addEventListener('settings', (event) => {
      try {
        const settings = JSON.parse((event as MessageEvent<string>).data) as OverlaySettings;
        setRaidSettings(settings);
        raidSoundEnabledRef.current = settings.soundEnabled;
      } catch {
        // Ignore malformed settings messages.
      }
    });

    return () => {
      events.close();
      if (expireTimer !== null) window.clearTimeout(expireTimer);
    };
  }, []);

  const design = liveSettings.design;
  const halfLabel = liveSettings.halfLabel;
  const host = liveSettings.host;
  const port = liveSettings.port;

  const websocketUrl = useMemo(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    return protocol + '://' + host + ':' + port;
  }, [host, port]);

  const [scoreboard, setScoreboard] = useState<ScoreboardState>(() => ({
    ...INITIAL_SCOREBOARD_STATE,
    left: { ...INITIAL_SCOREBOARD_STATE.left, name: 'TEAM 1', score: 0 },
    right: { ...INITIAL_SCOREBOARD_STATE.right, name: 'TEAM 2', score: 0 },
    clock: {
      ...INITIAL_SCOREBOARD_STATE.clock,
      mode: 'countdown',
      durationSeconds: 30,
      seconds: 30,
      running: false,
      twoDigitSeconds: true,
      showTenthsUnder10: false,
    },
    center: {
      ...INITIAL_SCOREBOARD_STATE.center,
      topCrownText: params.get('halfLabel') || '1ST HALF',
      centerSubText: '',
      bottomBaseText: '',
    },
  }));

  const [teamAPlayers, setTeamAPlayers] = useState(7);
  const [teamBPlayers, setTeamBPlayers] = useState(7);
  const [animationCycle, setAnimationCycle] = useState(0);
  const [animationCommand, setAnimationCommand] = useState<'IN' | 'OUT'>('IN');
  const [svgCommand, setSvgCommand] = useState<SvgAnimationCommand | null>(null);
  const [raidSettings, setRaidSettings] = useState<OverlaySettings>(DEFAULT_RAID_SETTINGS);
  const [activeRaidEvent, setActiveRaidEvent] = useState<ActiveVfxEvent | null>(null);
  const lastRaidEventIdRef = useRef<string | null>(null);
  const raidSoundEnabledRef = useRef(DEFAULT_RAID_SETTINGS.soundEnabled);
  raidSoundEnabledRef.current = raidSettings.soundEnabled;

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let stopped = false;

    const connect = () => {
      if (stopped) return;
      try {
        socket = new WebSocket(websocketUrl);
      } catch (error) {
        console.error('Could not create scoreboard connection:', error);
        reconnectTimer = window.setTimeout(connect, 2000);
        return;
      }

      socket.onopen = () => console.info('Connected to Kabaddi controller:', websocketUrl);
      socket.onmessage = (event: MessageEvent<string>) => {
        try {
          const data = JSON.parse(event.data) as ControllerMessage;
          const timer = parseTimer(data.timer);
          const raider = parseRaidingTeam(data.raiding_team);

          setScoreboard((current) => {
            const nextLeftName = typeof data.team1_name === 'string' ? data.team1_name : current.left.name;
            const nextRightName = typeof data.team2_name === 'string' ? data.team2_name : current.right.name;
            const nextLeftScore = parseNumber(data.team1_score, current.left.score);
            const nextRightScore = parseNumber(data.team2_score, current.right.score);
            const nextSeconds = timer === null ? current.clock.seconds : Math.max(0, Math.floor(timer));
            const nextRunning = parseBoolean(data.timer_running, current.clock.running);
            const nextRaider = raider ?? current.raidingTeam;

            const leftChanged =
              nextLeftName !== current.left.name || nextLeftScore !== current.left.score;
            const rightChanged =
              nextRightName !== current.right.name || nextRightScore !== current.right.score;
            const clockChanged =
              nextSeconds !== current.clock.seconds || nextRunning !== current.clock.running;
            const raiderChanged = nextRaider !== current.raidingTeam;

            if (!leftChanged && !rightChanged && !clockChanged && !raiderChanged) return current;

            return {
              ...current,
              left: leftChanged
                ? { ...current.left, name: nextLeftName, score: nextLeftScore }
                : current.left,
              right: rightChanged
                ? { ...current.right, name: nextRightName, score: nextRightScore }
                : current.right,
              clock: clockChanged
                ? { ...current.clock, seconds: nextSeconds, running: nextRunning }
                : current.clock,
              raidingTeam: nextRaider,
            };
          });
        } catch (error) {
          console.error('Invalid data received from Kabaddi controller:', error);
        }
      };
      socket.onclose = () => {
        if (!stopped) reconnectTimer = window.setTimeout(connect, 2000);
      };
    };

    connect();
    return () => {
      stopped = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [host, port, websocketUrl]);

  useEffect(() => {
    // Classic Cyber Armour keeps its existing controls; all other styles receive vMix commands.
    if (design === 'exact') return;

    const applyCommand = (command: VmixCommand) => {
      switch (command) {
        case 'IN':
          if (design === 'turbo') {
            setAnimationCommand('IN');
            setAnimationCycle((cycle) => cycle + 1);
          } else {
            setSvgCommand((current) => ({ command: 'IN', sequence: (current?.sequence || 0) + 1 }));
          }
          break;
        case 'OUT':
          if (design === 'turbo') setAnimationCommand('OUT');
          else setSvgCommand((current) => ({ command: 'OUT', sequence: (current?.sequence || 0) + 1 }));
          break;
        case 'TEAM_A_MINUS':
          setTeamAPlayers((count) => Math.max(0, count - 1));
          break;
        case 'TEAM_A_PLUS':
          setTeamAPlayers((count) => Math.min(7, count + 1));
          break;
        case 'TEAM_B_MINUS':
          setTeamBPlayers((count) => Math.max(0, count - 1));
          break;
        case 'TEAM_B_PLUS':
          setTeamBPlayers((count) => Math.min(7, count + 1));
          break;
      }
    };

    const events = new EventSource('/vmix/events');
    events.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as { command?: VmixCommand };
        if (
          payload.command === 'IN' ||
          payload.command === 'OUT' ||
          payload.command === 'TEAM_A_MINUS' ||
          payload.command === 'TEAM_A_PLUS' ||
          payload.command === 'TEAM_B_MINUS' ||
          payload.command === 'TEAM_B_PLUS'
        ) applyCommand(payload.command);
      } catch {
        // Ignore malformed vMix command messages.
      }
    };
    return () => events.close();
  }, [design]);

  useEffect(() => {
    if (design !== 'exact') return;
    setScoreboard((current) => ({
      ...current,
      center: { ...current.center, topCrownText: halfLabel },
    }));
  }, [design, halfLabel]);

  const phase: MatchPhase =
    halfLabel.toUpperCase().includes('2ND') || halfLabel.toUpperCase().includes('SECOND')
      ? 'SECOND_HALF'
      : 'FIRST_HALF';

  const teamA: TeamState = {
    id: 'A', name: scoreboard.left.name, shortCode: scoreboard.left.name.slice(0, 3).toUpperCase(),
    color: '#E52C40', score: scoreboard.left.score, onMat: teamAPlayers,
    emptyRaidStreak: 0, timeoutsLeft: 0, reviewsLeft: 0, allOutsConceded: 0, allOutsInflicted: 0,
    breakdown: { raid: 0, tackle: 0, bonus: 0, allOut: 0, extra: 0 },
  };
  const teamB: TeamState = {
    id: 'B', name: scoreboard.right.name, shortCode: scoreboard.right.name.slice(0, 3).toUpperCase(),
    color: '#287CDB', score: scoreboard.right.score, onMat: teamBPlayers,
    emptyRaidStreak: 0, timeoutsLeft: 0, reviewsLeft: 0, allOutsConceded: 0, allOutsInflicted: 0,
    breakdown: { raid: 0, tackle: 0, bonus: 0, allOut: 0, extra: 0 },
  };

  const svgData = useMemo<SvgOverlayData>(() => ({
    teamA: scoreboard.left.name,
    teamB: scoreboard.right.name,
    scoreA: scoreboard.left.score,
    scoreB: scoreboard.right.score,
    raidTime: Math.max(0, Math.floor(scoreboard.clock.seconds)),
    half: halfLabel,
    playersA: teamAPlayers,
    playersB: teamBPlayers,
  }), [
    scoreboard.left.name, scoreboard.left.score,
    scoreboard.right.name, scoreboard.right.score,
    scoreboard.clock.seconds, halfLabel, teamAPlayers, teamBPlayers,
  ]);

  const raidEffectsLayer = (
    <div className="broadcast-stage pointer-events-none absolute inset-0 z-50 overflow-hidden">
      <VfxOverlay
        activeEvent={activeRaidEvent}
        position={raidSettings.position}
        scale={raidSettings.scale}
      />
    </div>
  );

  if (isSvgLayout(design)) {
    return (
      <main className="overlay-viewport overlay-design-svg" aria-label="Kabaddi scoreboard overlay">
        <div className="overlay-frame">
          <SvgLayoutOverlay key={design} layout={design} data={svgData} command={svgCommand} />
        </div>
        {raidEffectsLayer}
      </main>
    );
  }

  return (
    <main className={'overlay-viewport overlay-design-' + design} aria-label="Kabaddi scoreboard overlay">
      <div className="overlay-frame">
        {design === 'turbo' ? (
          <BroadcastBug
            key={animationCycle}
            teamA={teamA}
            teamB={teamB}
            phase={phase}
            raidClockSeconds={scoreboard.clock.seconds}
            raidDurationSeconds={scoreboard.clock.durationSeconds || 30}
            raidingTeam={scoreboard.raidingTeam === 'right' ? 'B' : 'A'}
            isRaidClockRunning={scoreboard.clock.running}
            halfLabel={halfLabel}
            animationCommand={animationCommand}
          />
        ) : (
          <ExactScoreboard state={scoreboard} />
        )}
      </div>
      {raidEffectsLayer}
    </main>
  );
}
