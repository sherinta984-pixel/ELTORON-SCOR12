import { useEffect, useMemo, useRef, useState } from 'react';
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
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!ready) return;
    frameRef.current?.contentWindow?.postMessage(
      { type: 'kabaddi-scoreboard:update', data },
      window.location.origin,
    );
  }, [ready, data]);

  useEffect(() => {
    if (!ready || !command) return;
    frameRef.current?.contentWindow?.postMessage(
      { type: 'kabaddi-scoreboard:command', command: command.command },
      window.location.origin,
    );
  }, [ready, command]);

  return (
    <iframe
      ref={frameRef}
      title="Kabaddi scoreboard live SVG layout"
      src={'/scoreboard-layouts/' + layout + '.svg'}
      onLoad={() => setReady(true)}
      allow="autoplay"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        border: 0,
        display: 'block',
        background: 'transparent',
      }}
    />
  );
}

export function OverlayScreen() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const [liveSettings, setLiveSettings] = useState<LiveOverlaySettings>(() => ({
    design: isOverlayDesign(params.get('design')) ? params.get('design') as OverlayDesign : 'velocity-v16',
    halfLabel: params.get('halfLabel') || '1ST HALF',
    host: (params.get('host') || '127.0.0.1').trim(),
    port: (params.get('port') || '8765').trim(),
  }));

  useEffect(() => {
    let active = true;
    const applySettings = (value: unknown) => {
      if (!value || typeof value !== 'object') return;
      const data = value as Record<string, unknown>;
      setLiveSettings((current) => ({
        design: isOverlayDesign(data.design) ? data.design : current.design,
        halfLabel: typeof data.halfLabel === 'string' ? data.halfLabel : current.halfLabel,
        host: typeof data.host === 'string' && data.host.trim() ? data.host.trim() : current.host,
        port: Number.isInteger(Number(data.port)) && Number(data.port) > 0 ? String(data.port) : current.port,
      }));
    };

    fetch('/api/overlay/settings', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((value) => { if (active) applySettings(value); })
      .catch(() => { /* URL defaults preserve compatibility with older sources. */ });

    const events = new EventSource('/api/overlay/events');
    events.onmessage = (event) => {
      try { applySettings(JSON.parse(event.data)); } catch { /* Ignore malformed settings. */ }
    };

    return () => {
      active = false;
      events.close();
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
          setScoreboard((current) => {
            const timer = parseTimer(data.timer);
            const raider = parseRaidingTeam(data.raiding_team);
            return {
              ...current,
              left: {
                ...current.left,
                name: typeof data.team1_name === 'string' ? data.team1_name : current.left.name,
                score: parseNumber(data.team1_score, current.left.score),
              },
              right: {
                ...current.right,
                name: typeof data.team2_name === 'string' ? data.team2_name : current.right.name,
                score: parseNumber(data.team2_score, current.right.score),
              },
              clock: {
                ...current.clock,
                mode: 'countdown',
                seconds: timer ?? current.clock.seconds,
                running: parseBoolean(data.timer_running, current.clock.running),
                twoDigitSeconds: true,
                showTenthsUnder10: false,
              },
              raidingTeam: raider ?? current.raidingTeam,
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

  if (isSvgLayout(design)) {
    return (
      <main className="overlay-viewport overlay-design-svg" aria-label="Kabaddi scoreboard overlay">
        <div className="overlay-frame">
          <SvgLayoutOverlay key={design} layout={design} data={svgData} command={svgCommand} />
        </div>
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
    </main>
  );
}
