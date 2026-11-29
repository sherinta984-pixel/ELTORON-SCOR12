import {
  Check,
  Copy,
  ExternalLink,
  Layers,
  Plug,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ObsSettingsPanel } from '../components/ObsSettingsPanel';
import { OverlaySetupPanel } from '../components/OverlaySetupPanel';
import { TriggerPad } from '../components/TriggerPad';
import { VfxOverlay } from '../components/VfxOverlay';
import { ObsWebSocketClient } from './lib/obsWebSocket';
import { playTriggerSound } from '../lib/soundFx';
import type {
  ActiveVfxEvent,
  ObsConfig,
  ObsConnectionStatus,
  ObsScene,
  ObsSceneItem,
  OverlayPosition,
  OverlaySettings,
  PreviewBackdrop,
  VfxTriggerType,
} from './types/kabaddi';

const MATCH_PREVIEW_IMG = '/src/assets/images/kabaddi_match_feed_1795795519767.jpg';
const BROADCAST_CHANNEL_NAME = 'kabaddicast_vfx_sync';
const SETTINGS_STORAGE_KEY = 'kabaddicast_overlay_settings_v2';
const LEGACY_SETTINGS_STORAGE_KEY = 'kabaddicast_overlay_settings_v1';
const OBS_STORAGE_KEY = 'kabaddicast_obs_config_v1';

const DEFAULT_SETTINGS: OverlaySettings = {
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

const EMPTY_OBS_BINDING = {
  broadcastCustomEvent: true,
  switchScene: '',
  toggleSourceScene: '',
  toggleSourceId: null,
  toggleSourceName: '',
  autoHideSourceAfterTrigger: true,
};

const DEFAULT_OBS_CONFIG: ObsConfig = {
  host: 'localhost',
  port: 4455,
  password: '',
  autoConnect: false,
  bindings: {
    do_or_die: { ...EMPTY_OBS_BINDING },
    super_tackle: { ...EMPTY_OBS_BINDING },
    timeout: { ...EMPTY_OBS_BINDING },
    last_5_min: { ...EMPTY_OBS_BINDING },
    last_4_min: { ...EMPTY_OBS_BINDING },
    last_3_min: { ...EMPTY_OBS_BINDING },
    last_2_min: { ...EMPTY_OBS_BINDING },
    last_1_min: { ...EMPTY_OBS_BINDING },
  },
};

const LAST_MINUTE_ADDON_ITEMS: {
  type: VfxTriggerType;
  minute: string;
  label: string;
  hotkey: string;
  accent: string;
}[] = [
  { type: 'last_5_min', minute: '5', label: '5 Min', hotkey: '4', accent: 'border-amber-400/75 text-amber-300' },
  { type: 'last_4_min', minute: '4', label: '4 Min', hotkey: '5', accent: 'border-amber-400/75 text-amber-300' },
  { type: 'last_3_min', minute: '3', label: '3 Min', hotkey: '6', accent: 'border-orange-400/75 text-orange-300' },
  { type: 'last_2_min', minute: '2', label: '2 Min', hotkey: '7', accent: 'border-orange-500/80 text-orange-300' },
  { type: 'last_1_min', minute: '1', label: '1 Min', hotkey: '8', accent: 'border-red-500/80 text-red-300' },
];

const POSITION_OPTIONS: { value: OverlayPosition; label: string }[] = [
  { value: 'bottom-center', label: 'Lower Third' },
  { value: 'top-center', label: 'Top Banner' },
  { value: 'bottom-left', label: 'Bottom Left' },
  { value: 'bottom-right', label: 'Bottom Right' },
];

type StudioTab = 'deck' | 'obs' | 'setup';

function loadStoredSettings(): OverlaySettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OverlaySettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        durations: {
          ...DEFAULT_SETTINGS.durations,
          ...(parsed.durations ?? {}),
        },
      };
    }

    const legacyRaw = localStorage.getItem(LEGACY_SETTINGS_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<OverlaySettings>;
      return {
        ...DEFAULT_SETTINGS,
        position: legacy.position ?? DEFAULT_SETTINGS.position,
        scale: legacy.scale ?? DEFAULT_SETTINGS.scale,
        soundEnabled: legacy.soundEnabled ?? DEFAULT_SETTINGS.soundEnabled,
        durations: { ...DEFAULT_SETTINGS.durations },
      };
    }

    return DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadStoredObsConfig(): ObsConfig {
  try {
    const raw = localStorage.getItem(OBS_STORAGE_KEY);
    if (!raw) return DEFAULT_OBS_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ObsConfig>;
    return {
      ...DEFAULT_OBS_CONFIG,
      ...parsed,
      bindings: {
        do_or_die: { ...DEFAULT_OBS_CONFIG.bindings.do_or_die, ...(parsed.bindings?.do_or_die ?? {}) },
        super_tackle: { ...DEFAULT_OBS_CONFIG.bindings.super_tackle, ...(parsed.bindings?.super_tackle ?? {}) },
        timeout: { ...DEFAULT_OBS_CONFIG.bindings.timeout, ...(parsed.bindings?.timeout ?? {}) },
        last_5_min: { ...DEFAULT_OBS_CONFIG.bindings.last_5_min, ...(parsed.bindings?.last_5_min ?? {}) },
        last_4_min: { ...DEFAULT_OBS_CONFIG.bindings.last_4_min, ...(parsed.bindings?.last_4_min ?? {}) },
        last_3_min: { ...DEFAULT_OBS_CONFIG.bindings.last_3_min, ...(parsed.bindings?.last_3_min ?? {}) },
        last_2_min: { ...DEFAULT_OBS_CONFIG.bindings.last_2_min, ...(parsed.bindings?.last_2_min ?? {}) },
        last_1_min: { ...DEFAULT_OBS_CONFIG.bindings.last_1_min, ...(parsed.bindings?.last_1_min ?? {}) },
      },
    };
  } catch {
    return DEFAULT_OBS_CONFIG;
  }
}

export default function App() {
  const urlParams = useMemo(() => {
    if (typeof window === 'undefined') return new URLSearchParams();
    return new URLSearchParams(window.location.search);
  }, []);

  const isOverlayMode = urlParams.get('mode') === 'overlay';

  const [activeTab, setActiveTab] = useState<StudioTab>('deck');
  const [settings, setSettings] = useState<OverlaySettings>(loadStoredSettings);
  const [obsConfig, setObsConfig] = useState<ObsConfig>(loadStoredObsConfig);
  const [activeEvent, setActiveEvent] = useState<ActiveVfxEvent | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [backdrop, setBackdrop] = useState<PreviewBackdrop>('transparent');
  const [imgFailed, setImgFailed] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [obsStatus, setObsStatus] = useState<ObsConnectionStatus>('disconnected');
  const [obsStatusDetail, setObsStatusDetail] = useState<string>('Not connected');
  const [obsScenes, setObsScenes] = useState<ObsScene[]>([]);
  const [sceneItemsByScene, setSceneItemsByScene] = useState<Record<string, ObsSceneItem[]>>({});

  const obsClientRef = useRef<ObsWebSocketClient | null>(null);
  const broadcastRef = useRef<BroadcastChannel | null>(null);
  const autoExpireTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sourceHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSeenEventIdRef = useRef<string | null>(null);
  const soundEnabledRef = useRef<boolean>(settings.soundEnabled);
  soundEnabledRef.current = settings.soundEnabled;

  // Toggle transparent html class in overlay mode
  useEffect(() => {
    if (isOverlayMode) {
      document.documentElement.classList.add('overlay-mode');
    } else {
      document.documentElement.classList.remove('overlay-mode');
    }
    return () => {
      document.documentElement.classList.remove('overlay-mode');
    };
  }, [isOverlayMode]);

  // Persist settings & config
  useEffect(() => {
    if (isOverlayMode) return;
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings, isOverlayMode]);

  useEffect(() => {
    if (isOverlayMode) return;
    try {
      localStorage.setItem(OBS_STORAGE_KEY, JSON.stringify(obsConfig));
    } catch {
      // ignore storage errors
    }
  }, [obsConfig, isOverlayMode]);

  const applyIncomingTrigger = useCallback((event: ActiveVfxEvent, playSfx: boolean) => {
    if (lastSeenEventIdRef.current === event.id) return;
    lastSeenEventIdRef.current = event.id;

    if (autoExpireTimerRef.current) {
      clearTimeout(autoExpireTimerRef.current);
      autoExpireTimerRef.current = null;
    }

    setActiveEvent(event);

    if (playSfx && soundEnabledRef.current) {
      playTriggerSound(event.type);
    }

    if (event.durationSec > 0) {
      const elapsed = Math.max(0, (Date.now() - event.triggeredAt) / 1000);
      const waitMs = Math.max(0, (event.durationSec - elapsed) * 1000);
      autoExpireTimerRef.current = setTimeout(() => {
        setActiveEvent((curr) => (curr?.id === event.id ? null : curr));
      }, waitMs);
    }
  }, []);

  const applyIncomingClear = useCallback(() => {
    if (autoExpireTimerRef.current) {
      clearTimeout(autoExpireTimerRef.current);
      autoExpireTimerRef.current = null;
    }
    setActiveEvent(null);
  }, []);

  // Track countdown display for active pad
  useEffect(() => {
    if (!activeEvent || activeEvent.durationSec <= 0) {
      setRemainingSec(0);
      return;
    }
    const tick = () => {
      const elapsed = (Date.now() - activeEvent.triggeredAt) / 1000;
      setRemainingSec(Math.max(0, activeEvent.durationSec - elapsed));
    };
    tick();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [activeEvent]);

  // Setup BroadcastChannel + SSE real-time sync
  useEffect(() => {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      broadcastRef.current = channel;
      channel.onmessage = (evt) => {
        const msg = evt.data as
          | { kind: 'trigger'; event: ActiveVfxEvent }
          | { kind: 'clear' }
          | { kind: 'settings'; settings: OverlaySettings };
        if (msg.kind === 'trigger') {
          applyIncomingTrigger(msg.event, isOverlayMode);
        } else if (msg.kind === 'clear') {
          applyIncomingClear();
        } else if (msg.kind === 'settings') {
          setSettings(msg.settings);
        }
      };
    }

    const sse = new EventSource('/api/raid/events');
    sse.addEventListener('init', (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data) as {
          activeEvent: ActiveVfxEvent | null;
          settings: OverlaySettings;
        };
        if (isOverlayMode && data.settings) {
          setSettings(data.settings);
        }
        if (data.activeEvent) {
          applyIncomingTrigger(data.activeEvent, false);
        }
      } catch {
        // ignore parse errors
      }
    });

    sse.addEventListener('trigger', (e) => {
      try {
        const evt = JSON.parse((e as MessageEvent).data) as ActiveVfxEvent;
        applyIncomingTrigger(evt, isOverlayMode);
      } catch {
        // ignore
      }
    });

    sse.addEventListener('clear', () => {
      applyIncomingClear();
    });

    sse.addEventListener('settings', (e) => {
      try {
        const nextSettings = JSON.parse((e as MessageEvent).data) as OverlaySettings;
        if (isOverlayMode) {
          setSettings(nextSettings);
        }
      } catch {
        // ignore
      }
    });

    return () => {
      broadcastRef.current?.close();
      broadcastRef.current = null;
      sse.close();
    };
  }, [applyIncomingClear, applyIncomingTrigger, isOverlayMode]);

  // Initialize OBS WebSocket client
  const loadObsSceneItems = useCallback(async (sceneName: string) => {
    const client = obsClientRef.current;
    if (!client?.isConnected() || !sceneName) return;
    try {
      const items = await client.getSceneItemList(sceneName);
      setSceneItemsByScene((prev) => ({ ...prev, [sceneName]: items }));
    } catch {
      // ignore fetch error
    }
  }, []);

  const refreshObsScenes = useCallback(async () => {
    const client = obsClientRef.current;
    if (!client?.isConnected()) return;
    try {
      const { scenes } = await client.getSceneList();
      setObsScenes(scenes);
    } catch {
      // ignore fetch error
    }
  }, []);

  const connectObs = useCallback(
    async (hostOverride?: string, portOverride?: number, pwOverride?: string) => {
      if (!obsClientRef.current) {
        obsClientRef.current = new ObsWebSocketClient({
          onStatusChange: (status, detail) => {
            setObsStatus(status);
            setObsStatusDetail(detail ?? status);
          },
          onCustomEvent: (eventData) => {
            if (eventData.source === 'kabaddicast') {
              if (eventData.action === 'trigger' && eventData.event) {
                applyIncomingTrigger(eventData.event as ActiveVfxEvent, isOverlayMode);
              } else if (eventData.action === 'clear') {
                applyIncomingClear();
              } else if (eventData.action === 'settings' && eventData.settings && isOverlayMode) {
                setSettings(eventData.settings as OverlaySettings);
              }
            }
          },
          onScenesUpdated: (scenes) => {
            setObsScenes(scenes);
          },
        });
      }

      const host = hostOverride ?? obsConfig.host;
      const port = portOverride ?? obsConfig.port;
      const pw = pwOverride ?? obsConfig.password;

      try {
        await obsClientRef.current.connect(host, port, pw);
        if (!isOverlayMode) {
          const { scenes } = await obsClientRef.current.getSceneList();
          setObsScenes(scenes);
          // Preload scene items for any configured source bindings
          const boundScenes = new Set(
            Object.values(obsConfig.bindings)
              .map((b) => b.toggleSourceScene)
              .filter(Boolean)
          );
          for (const sceneName of boundScenes) {
            void loadObsSceneItems(sceneName);
          }
        }
      } catch {
        // status updated via callback
      }
    },
    [
      applyIncomingClear,
      applyIncomingTrigger,
      isOverlayMode,
      loadObsSceneItems,
      obsConfig.bindings,
      obsConfig.host,
      obsConfig.password,
      obsConfig.port,
    ]
  );

  const disconnectObs = useCallback(() => {
    obsClientRef.current?.disconnect();
    setObsScenes([]);
  }, []);

  // Auto-connect OBS if enabled or if overlay URL carries obsHost param
  useEffect(() => {
    const paramHost = urlParams.get('obsHost');
    const paramPort = Number(urlParams.get('obsPort')) || 4455;
    const paramPw = urlParams.get('obsPw') ?? '';

    if (isOverlayMode && paramHost) {
      void connectObs(paramHost, paramPort, paramPw);
    } else if (!isOverlayMode && obsConfig.autoConnect) {
      void connectObs();
    }

    return () => {
      obsClientRef.current?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push settings updates to server SSE & BroadcastChannel
  const updateSettings = useCallback((patch: Partial<OverlaySettings>) => {
    setSettings((prev) => {
      const next: OverlaySettings = {
        ...prev,
        ...patch,
        durations: {
          ...prev.durations,
          ...(patch.durations ?? {}),
        },
      };
      broadcastRef.current?.postMessage({ kind: 'settings', settings: next });
      void fetch('/api/raid/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      }).catch(() => undefined);

      if (obsClientRef.current?.isConnected()) {
        void obsClientRef.current
          .broadcastCustomEvent({
            source: 'kabaddicast',
            action: 'settings',
            settings: next,
          })
          .catch(() => undefined);
      }
      return next;
    });
  }, []);

  const handleClear = useCallback(async () => {
    if (sourceHideTimerRef.current) {
      clearTimeout(sourceHideTimerRef.current);
      sourceHideTimerRef.current = null;
    }

    applyIncomingClear();
    broadcastRef.current?.postMessage({ kind: 'clear' });

    void fetch('/api/raid/clear', { method: 'POST' }).catch(() => undefined);

    if (obsClientRef.current?.isConnected()) {
      void obsClientRef.current
        .broadcastCustomEvent({
          source: 'kabaddicast',
          action: 'clear',
        })
        .catch(() => undefined);
    }
  }, [applyIncomingClear]);

  const handleTrigger = useCallback(
    async (type: VfxTriggerType) => {
      if (sourceHideTimerRef.current) {
        clearTimeout(sourceHideTimerRef.current);
        sourceHideTimerRef.current = null;
      }

      const durationSec = settings.durations[type];
      const event: ActiveVfxEvent = {
        id: `${type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type,
        triggeredAt: Date.now(),
        durationSec,
      };

      // Instant local preview + SFX
      applyIncomingTrigger(event, true);

      // Sync across same-browser tabs
      broadcastRef.current?.postMessage({ kind: 'trigger', event });

      // Sync across OBS Browser Source / network clients via SSE backend
      void fetch('/api/raid/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(event),
      }).catch(() => undefined);

      // Real OBS WebSocket v5 triggers
      const client = obsClientRef.current;
      if (client?.isConnected()) {
        const binding = obsConfig.bindings[type];
        if (binding.broadcastCustomEvent) {
          void client
            .broadcastCustomEvent({
              source: 'kabaddicast',
              action: 'trigger',
              event,
            })
            .catch(() => undefined);
        }

        if (binding.switchScene) {
          void client.setCurrentProgramScene(binding.switchScene).catch(() => undefined);
        }

        if (binding.toggleSourceScene && binding.toggleSourceId !== null) {
          const targetScene = binding.toggleSourceScene;
          const targetId = binding.toggleSourceId;
          void client.setSceneItemEnabled(targetScene, targetId, true).catch(() => undefined);

          if (binding.autoHideSourceAfterTrigger && durationSec > 0) {
            sourceHideTimerRef.current = setTimeout(() => {
              if (client.isConnected()) {
                void client.setSceneItemEnabled(targetScene, targetId, false).catch(() => undefined);
              }
            }, durationSec * 1000);
          }
        }
      }
    },
    [applyIncomingTrigger, obsConfig.bindings, settings.durations]
  );

  // Keyboard hotkeys in Studio mode: 1, 2, 3, Space/Escape
  useEffect(() => {
    if (isOverlayMode) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === '1') {
        e.preventDefault();
        void handleTrigger('do_or_die');
      } else if (e.key === '2') {
        e.preventDefault();
        void handleTrigger('super_tackle');
      } else if (e.key === '3') {
        e.preventDefault();
        void handleTrigger('timeout');
      } else if (e.key === '4') {
        e.preventDefault();
        void handleTrigger('last_5_min');
      } else if (e.key === '5') {
        e.preventDefault();
        void handleTrigger('last_4_min');
      } else if (e.key === '6') {
        e.preventDefault();
        void handleTrigger('last_3_min');
      } else if (e.key === '7') {
        e.preventDefault();
        void handleTrigger('last_2_min');
      } else if (e.key === '8') {
        e.preventDefault();
        void handleTrigger('last_1_min');
      } else if (e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        void handleClear();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClear, handleTrigger, isOverlayMode]);

  // Overlay-only transparent OBS Browser Source render
  if (isOverlayMode) {
    return (
      <main className="broadcast-stage relative h-screen w-screen overflow-hidden bg-transparent">
        <VfxOverlay
          activeEvent={activeEvent}
          position={settings.position}
          scale={settings.scale}
        />
      </main>
    );
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const quickOverlayUrl = `${origin}/raid?mode=overlay`;

  const copyQuickUrl = async () => {
    try {
      await navigator.clipboard.writeText(quickOverlayUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // ignore
    }
  };

  const getObsSummary = (type: VfxTriggerType): string | undefined => {
    if (obsStatus !== 'connected') return undefined;
    const b = obsConfig.bindings[type];
    if (b.toggleSourceName) return b.toggleSourceName;
    if (b.switchScene) return b.switchScene;
    if (b.broadcastCustomEvent) return 'WebSocket Event';
    return undefined;
  };

  return (
    <div className="min-h-screen bg-[#090C12] text-slate-100 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="flex items-center justify-between gap-8 border-b border-slate-800/90 bg-[#0B0F18] px-6 py-3.5">
        {/* Zone 1: Single-line Wordmark */}
        <a
          href="#deck"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('deck');
          }}
          className="font-display text-2xl font-extrabold tracking-wide text-white whitespace-nowrap shrink-0"
        >
          KabaddiCast
        </a>

        {/* Zone 2: Concise single-line navigation tabs */}
        <nav className="flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('deck')}
            className={`cursor-pointer border-b-2 py-1 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'deck'
                ? 'border-amber-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Control Deck
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('obs')}
            className={`cursor-pointer border-b-2 py-1 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'obs'
                ? 'border-amber-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            OBS WebSocket
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('setup')}
            className={`cursor-pointer border-b-2 py-1 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'setup'
                ? 'border-amber-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Overlay Setup
          </button>
        </nav>

        {/* Zone 3: 1 Primary Action (OBS Connection / Status) */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              if (obsStatus === 'connected') {
                setActiveTab('obs');
              } else {
                void connectObs();
              }
            }}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              obsStatus === 'connected'
                ? 'border border-emerald-500/40 bg-emerald-950/50 text-emerald-300 hover:bg-emerald-950/80'
                : obsStatus === 'connecting'
                  ? 'border border-amber-500/40 bg-amber-950/40 text-amber-200'
                  : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
            }`}
          >
            <Plug className="h-3.5 w-3.5" />
            {obsStatus === 'connected'
              ? 'OBS Connected'
              : obsStatus === 'connecting'
                ? 'Connecting...'
                : 'Connect OBS'}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-6">
        {activeTab === 'deck' && (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* Left Stage Column: 16:9 Live Broadcast Overlay Preview */}
            <section className="space-y-4 lg:col-span-7 xl:col-span-8">
              <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#111622]">
                {/* Stage Canvas Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <Layers className="h-4 w-4 text-slate-400" />
                    <span className="font-medium text-white">16:9 Broadcast Overlay Preview</span>
                    <span className="text-slate-500">·</span>
                    <span className="font-mono-tabular text-slate-400">1920 × 1080</span>
                  </div>

                  {/* Backdrop Mode Switcher */}
                  <div className="flex items-center gap-1 rounded-lg bg-[#090C12] p-1">
                    {(
                      [
                        { id: 'transparent', label: 'No Background' },
                        { id: 'chroma', label: 'Chroma Green' },
                        { id: 'match', label: 'Match Feed' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setBackdrop(item.id)}
                        className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                          backdrop === item.id
                            ? 'bg-slate-800 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 16:9 Broadcast Stage Container */}
                <div
                  className={`broadcast-stage relative aspect-video w-full overflow-hidden ${
                    backdrop === 'transparent'
                      ? 'bg-[#05070B]'
                      : backdrop === 'chroma'
                        ? 'bg-[#00B140]'
                        : 'bg-slate-950'
                  }`}
                >
                  {backdrop === 'match' && !imgFailed && (
                    <img
                      src={MATCH_PREVIEW_IMG}
                      alt="Local Kabaddi tournament match live feed preview"
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailed(true)}
                      className="h-full w-full object-cover opacity-90"
                    />
                  )}

                  {backdrop === 'match' && imgFailed && (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900">
                      <span className="text-xs font-medium text-slate-400">
                        Kabaddi Broadcast Preview Stage (16:9)
                      </span>
                    </div>
                  )}

                  {/* The full-quality VFX is rendered only in the dedicated vMix Browser Source.
                      Keeping this editor preview static avoids a second WebGL renderer during live production. */}
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="rounded-lg border border-dashed border-slate-500/40 bg-slate-950/65 px-5 py-3 text-center">
                      <div className="text-xs font-bold tracking-[0.18em] text-slate-200">LIVE VFX OUTPUT</div>
                      <div className="mt-1 text-[10px] text-slate-400">Rendered in the dedicated transparent vMix Browser Source</div>
                    </div>
                  </div>
                </div>

                {/* Stage Tuning Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 bg-[#0D111A] px-4 py-3">
                  {/* Position Selector */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-slate-400">Position</span>
                    <div className="flex items-center gap-1 rounded-lg bg-[#090C12] p-1">
                      {POSITION_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateSettings({ position: opt.value })}
                          className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                            settings.position === opt.value
                              ? 'bg-slate-800 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Scale Slider & Sound Toggle */}
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2.5 text-xs text-slate-300">
                      <span className="text-slate-400">Size</span>
                      <input
                        type="range"
                        min={80}
                        max={125}
                        step={5}
                        value={settings.scale}
                        onChange={(e) => updateSettings({ scale: Number(e.target.value) })}
                        className="w-24 cursor-pointer accent-amber-400"
                      />
                      <span className="font-mono-tabular w-10 text-right text-slate-200">
                        {settings.scale}%
                      </span>
                    </label>

                    <button
                      type="button"
                      onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090C12] px-3 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 hover:border-slate-600"
                    >
                      {settings.soundEnabled ? (
                        <>
                          <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                          SFX On
                        </>
                      ) : (
                        <>
                          <VolumeX className="h-3.5 w-3.5 text-slate-500" />
                          Muted
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick OBS Browser Source Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-300">
                    OBS Browser Source URL (Transparent)
                  </div>
                  <div className="font-mono-tabular mt-0.5 truncate text-xs text-slate-400">
                    {quickOverlayUrl}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void copyQuickUrl()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090C12] px-3 py-2 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 hover:border-slate-600"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy URL
                      </>
                    )}
                  </button>
                  <a
                    href={quickOverlayUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090C12] px-3 py-2 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 hover:border-slate-600"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Launch Overlay
                  </a>
                </div>
              </div>
            </section>

            {/* Right Column: The 3 Stream Control Triggers */}
            <aside className="space-y-4 lg:col-span-5 xl:col-span-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-wide text-white">
                    Stream Controls
                  </h1>
                  <p className="text-xs text-slate-400">
                    Keys 1–3 · Last Minutes 4–8 · Space to clear
                  </p>
                </div>

                <span className="text-xs text-slate-400">
                  {obsStatus === 'connected' ? 'OBS Live' : 'Local Sync'}
                </span>
              </div>

              <div className="space-y-3">
                <TriggerPad
                  type="do_or_die"
                  hotkey="1"
                  isActive={activeEvent?.type === 'do_or_die'}
                  durationSec={settings.durations.do_or_die}
                  durationOptions={[
                    { label: '3s', value: 3 },
                    { label: '4.5s', value: 4.5 },
                    { label: '6s', value: 6 },
                    { label: 'Hold', value: 0 },
                  ]}
                  remainingSec={activeEvent?.type === 'do_or_die' ? remainingSec : 0}
                  obsBoundSummary={getObsSummary('do_or_die')}
                  onTrigger={(t) => void handleTrigger(t)}
                  onClear={() => void handleClear()}
                  onDurationChange={(t, val) =>
                    updateSettings({
                      durations: { ...settings.durations, [t]: val },
                    })
                  }
                />

                <TriggerPad
                  type="super_tackle"
                  hotkey="2"
                  isActive={activeEvent?.type === 'super_tackle'}
                  durationSec={settings.durations.super_tackle}
                  durationOptions={[
                    { label: '3s', value: 3 },
                    { label: '5s', value: 5 },
                    { label: '7s', value: 7 },
                    { label: 'Hold', value: 0 },
                  ]}
                  remainingSec={activeEvent?.type === 'super_tackle' ? remainingSec : 0}
                  obsBoundSummary={getObsSummary('super_tackle')}
                  onTrigger={(t) => void handleTrigger(t)}
                  onClear={() => void handleClear()}
                  onDurationChange={(t, val) =>
                    updateSettings({
                      durations: { ...settings.durations, [t]: val },
                    })
                  }
                />

                <TriggerPad
                  type="timeout"
                  hotkey="3"
                  isActive={activeEvent?.type === 'timeout'}
                  durationSec={settings.durations.timeout}
                  durationOptions={[
                    { label: '3s', value: 3 },
                    { label: '15s', value: 15 },
                    { label: '30s', value: 30 },
                    { label: 'Hold', value: 0 },
                  ]}
                  remainingSec={activeEvent?.type === 'timeout' ? remainingSec : 0}
                  obsBoundSummary={getObsSummary('timeout')}
                  onTrigger={(t) => void handleTrigger(t)}
                  onClear={() => void handleClear()}
                  onDurationChange={(t, val) =>
                    updateSettings({
                      durations: { ...settings.durations, [t]: val },
                    })
                  }
                />
              </div>

              {/* Last 5 / 4 / 3 / 2 / 1 Minutes Add-On */}
              <div className="rounded-xl border border-slate-800 bg-[#111622] p-3.5">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="font-display text-base font-bold tracking-wide text-slate-100">
                    Last Minutes Add-On
                  </span>
                  <span className="text-xs text-slate-400">3s alert · Keys 4–8</span>
                </div>

                <div className="grid grid-cols-5 gap-2">
                  {LAST_MINUTE_ADDON_ITEMS.map((item) => {
                    const isItemActive = activeEvent?.type === item.type;
                    const itemPct =
                      isItemActive && settings.durations[item.type] > 0
                        ? Math.max(
                            0,
                            Math.min(100, (remainingSec / settings.durations[item.type]) * 100)
                          )
                        : 0;
                    return (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() =>
                          isItemActive ? void handleClear() : void handleTrigger(item.type)
                        }
                        className={`relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-lg border py-2.5 transition-all ${
                          isItemActive
                            ? `${item.accent} bg-[#181410] shadow-[0_0_16px_rgba(245,158,11,0.2)]`
                            : 'border-slate-800 bg-[#090C12] text-slate-200 hover:border-slate-700 hover:bg-[#0D121C]'
                        }`}
                      >
                        <span className="font-mono-tabular text-[10px] text-slate-500">
                          {item.hotkey}
                        </span>
                        <span className="font-display text-2xl leading-none font-black italic">
                          {item.minute}
                        </span>
                        <span className="mt-0.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                          Min
                        </span>
                        {isItemActive && (
                          <div className="absolute right-0 bottom-0 left-0 h-0.5 bg-slate-800">
                            <div
                              className="h-full bg-amber-400 transition-[width] duration-100 ease-linear"
                              style={{ width: `${itemPct}%` }}
                            />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clear Active Overlay Button */}
              <button
                type="button"
                disabled={!activeEvent}
                onClick={() => void handleClear()}
                className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 py-3.5 text-sm font-semibold transition-colors ${
                  activeEvent
                    ? 'border-slate-300/30 bg-slate-100 text-slate-950 hover:bg-white'
                    : 'cursor-not-allowed border-slate-800 bg-[#111622] text-slate-500'
                }`}
              >
                <XCircle className="h-4 w-4" />
                {activeEvent ? 'Clear Active Overlay (Space / Esc)' : 'No Overlay Active'}
              </button>

              {obsStatus === 'error' && (
                <div className="rounded-xl border border-red-500/30 bg-red-950/25 px-4 py-3 text-xs text-red-200">
                  <div className="font-semibold">OBS WebSocket Connection Issue</div>
                  <p className="mt-1 text-red-200/80">{obsStatusDetail}</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('obs')}
                    className="mt-2 cursor-pointer font-semibold text-amber-300 hover:underline"
                  >
                    Configure OBS WebSocket Settings
                  </button>
                </div>
              )}
            </aside>
          </div>
        )}

        {activeTab === 'obs' && (
          <ObsSettingsPanel
            config={obsConfig}
            status={obsStatus}
            statusDetail={obsStatusDetail}
            scenes={obsScenes}
            sceneItemsByScene={sceneItemsByScene}
            onConfigChange={setObsConfig}
            onConnect={() => void connectObs()}
            onDisconnect={disconnectObs}
            onRefreshScenes={() => void refreshObsScenes()}
            onLoadSceneItems={(scene) => void loadObsSceneItems(scene)}
            onTestTrigger={(t) => {
              void handleTrigger(t);
              setActiveTab('deck');
            }}
          />
        )}

        {activeTab === 'setup' && <OverlaySetupPanel obsConfig={obsConfig} />}
      </main>
    </div>
  );
}
