import { Eye, EyeOff, Plug, RefreshCw, Unplug } from 'lucide-react';
import { useState } from 'react';
import type {
  ObsConfig,
  ObsConnectionStatus,
  ObsScene,
  ObsSceneItem,
  VfxTriggerType,
} from '../raid/types/kabaddi';

interface ObsSettingsPanelProps {
  config: ObsConfig;
  status: ObsConnectionStatus;
  statusDetail: string;
  scenes: ObsScene[];
  sceneItemsByScene: Record<string, ObsSceneItem[]>;
  onConfigChange: (next: ObsConfig) => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onRefreshScenes: () => void;
  onLoadSceneItems: (sceneName: string) => void;
  onTestTrigger: (type: VfxTriggerType) => void;
}

const TRIGGER_LABELS: { type: VfxTriggerType; label: string }[] = [
  { type: 'do_or_die', label: 'Do or Die Raid' },
  { type: 'super_tackle', label: 'Super Tackle' },
  { type: 'timeout', label: 'Time Out' },
  { type: 'last_5_min', label: 'Last 5 Minutes' },
  { type: 'last_4_min', label: 'Last 4 Minutes' },
  { type: 'last_3_min', label: 'Last 3 Minutes' },
  { type: 'last_2_min', label: 'Last 2 Minutes' },
  { type: 'last_1_min', label: 'Last 1 Minute' },
];

export function ObsSettingsPanel({
  config,
  status,
  statusDetail,
  scenes,
  sceneItemsByScene,
  onConfigChange,
  onConnect,
  onDisconnect,
  onRefreshScenes,
  onLoadSceneItems,
  onTestTrigger,
}: ObsSettingsPanelProps) {
  const [showPassword, setShowPassword] = useState(false);
  const isConnected = status === 'connected';
  const isConnecting = status === 'connecting';

  const updateBinding = (
    type: VfxTriggerType,
    patch: Partial<ObsConfig['bindings'][VfxTriggerType]>
  ) => {
    onConfigChange({
      ...config,
      bindings: {
        ...config.bindings,
        [type]: {
          ...config.bindings[type],
          ...patch,
        },
      },
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Connection Card */}
      <section className="raid-panel rounded-xl border border-slate-800 bg-[#111622] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-white">
              OBS Studio WebSocket v5 Connection
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Connects directly to OBS Studio (version 28+ built-in WebSocket Server) for real-time trigger broadcasting and optional scene or source automation.
            </p>
          </div>

          <div className="flex items-center gap-2.5 text-xs font-medium">
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full ${
                status === 'connected'
                  ? 'bg-emerald-400'
                  : status === 'connecting'
                    ? 'bg-cyan-400 animate-pulse'
                    : status === 'error'
                      ? 'bg-red-500'
                      : 'bg-slate-500'
              }`}
            />
            <span
              className={
                status === 'connected'
                  ? 'text-emerald-300'
                  : status === 'error'
                    ? 'text-red-300'
                    : 'text-slate-300'
              }
            >
              {statusDetail}
            </span>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (isConnected) {
              onDisconnect();
            } else {
              onConnect();
            }
          }}
          className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-12"
        >
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-300" htmlFor="obs-host">
              OBS Host / IP
            </label>
            <input
              id="obs-host"
              type="text"
              value={config.host}
              disabled={isConnected}
              onChange={(e) => onConfigChange({ ...config, host: e.target.value })}
              placeholder="localhost"
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#090C12] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none disabled:opacity-60"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-300" htmlFor="obs-port">
              Port
            </label>
            <input
              id="obs-port"
              type="number"
              min={1}
              max={65535}
              value={config.port}
              disabled={isConnected}
              onChange={(e) =>
                onConfigChange({ ...config, port: Number(e.target.value) || 4455 })
              }
              className="font-mono-tabular mt-1.5 w-full rounded-lg border border-slate-700 bg-[#090C12] px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none disabled:opacity-60"
            />
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-300" htmlFor="obs-password">
              Server Password (if enabled)
            </label>
            <div className="relative mt-1.5">
              <input
                id="obs-password"
                type={showPassword ? 'text' : 'password'}
                value={config.password}
                disabled={isConnected}
                onChange={(e) => onConfigChange({ ...config, password: e.target.value })}
                placeholder="Optional OBS password"
                className="w-full rounded-lg border border-slate-700 bg-[#090C12] py-2 pr-10 pl-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-end md:col-span-2">
            <button
              type="submit"
              disabled={isConnecting}
              className={`inline-flex h-[38px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isConnected
                  ? 'border border-red-500/40 bg-red-950/40 text-red-200 hover:bg-red-900/50'
                  : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
              } disabled:opacity-60`}
            >
              {isConnected ? (
                <>
                  <Unplug className="h-4 w-4" />
                  Disconnect
                </>
              ) : (
                <>
                  <Plug className="h-4 w-4" />
                  {isConnecting ? 'Connecting...' : 'Connect'}
                </>
              )}
            </button>
          </div>
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={config.autoConnect}
              onChange={(e) => onConfigChange({ ...config, autoConnect: e.target.checked })}
              className="h-4 w-4 rounded border-slate-700 bg-[#090C12] accent-cyan-400"
            />
            <span>Auto-connect to OBS on startup</span>
          </label>

          <span>
            In OBS: Tools → WebSocket Server Settings → Enable WebSocket server (default port 4455)
          </span>
        </div>
      </section>

      {/* Per-Trigger OBS Bindings */}
      <section className="rounded-xl border border-slate-800 bg-[#111622] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h3 className="font-display text-xl font-bold tracking-wide text-white">
              Per-Trigger OBS Actions
            </h3>
            <p className="mt-1 text-sm text-slate-400">
              Every trigger broadcasts the overlay VFX to your OBS Browser Source. Optionally also toggle an OBS source or switch scenes.
            </p>
          </div>

          <button
            type="button"
            disabled={!isConnected}
            onClick={onRefreshScenes}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-[#090C12] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-slate-600 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync OBS Scenes
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {TRIGGER_LABELS.map(({ type, label }) => {
            const binding = config.bindings[type];
            const itemsForSelectedScene = binding.toggleSourceScene
              ? sceneItemsByScene[binding.toggleSourceScene] ?? []
              : [];

            return (
              <div
                key={type}
                className="raid-settings-card rounded-lg border border-slate-800/90 bg-[#0B0F18] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="font-display text-lg font-bold tracking-wide text-white">
                      {label}
                    </span>
                    <span className="text-xs text-slate-500">·</span>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={binding.broadcastCustomEvent}
                        onChange={(e) =>
                          updateBinding(type, { broadcastCustomEvent: e.target.checked })
                        }
                        className="h-3.5 w-3.5 rounded border-slate-700 accent-cyan-400"
                      />
                      Broadcast VFX CustomEvent over OBS WebSocket
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() => onTestTrigger(type)}
                    className="cursor-pointer rounded-md border border-slate-700 bg-[#111622] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white"
                  >
                    Test Trigger
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div>
                    <label className="block text-xs text-slate-400">
                      Optional: Switch OBS Scene
                    </label>
                    <select
                      value={binding.switchScene}
                      disabled={!isConnected || scenes.length === 0}
                      onChange={(e) => updateBinding(type, { switchScene: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-[#111622] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none disabled:opacity-45"
                    >
                      <option value="">No scene change</option>
                      {scenes.map((scene) => (
                        <option key={scene.sceneName} value={scene.sceneName}>
                          {scene.sceneName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400">
                      Optional: Source Scene
                    </label>
                    <select
                      value={binding.toggleSourceScene}
                      disabled={!isConnected || scenes.length === 0}
                      onChange={(e) => {
                        const sceneName = e.target.value;
                        updateBinding(type, {
                          toggleSourceScene: sceneName,
                          toggleSourceId: null,
                          toggleSourceName: '',
                        });
                        if (sceneName) {
                          onLoadSceneItems(sceneName);
                        }
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-[#111622] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none disabled:opacity-45"
                    >
                      <option value="">No source toggle</option>
                      {scenes.map((scene) => (
                        <option key={scene.sceneName} value={scene.sceneName}>
                          {scene.sceneName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400">
                      Optional: Show OBS Source on Trigger
                    </label>
                    <select
                      value={binding.toggleSourceId ?? ''}
                      disabled={!isConnected || !binding.toggleSourceScene}
                      onChange={(e) => {
                        const id = e.target.value ? Number(e.target.value) : null;
                        const matched = itemsForSelectedScene.find((i) => i.sceneItemId === id);
                        updateBinding(type, {
                          toggleSourceId: id,
                          toggleSourceName: matched?.sourceName ?? '',
                        });
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-[#111622] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none disabled:opacity-45"
                    >
                      <option value="">Select source...</option>
                      {itemsForSelectedScene.map((item) => (
                        <option key={item.sceneItemId} value={item.sceneItemId}>
                          {item.sourceName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {binding.toggleSourceId !== null && (
                  <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-slate-400">
                    <input
                      type="checkbox"
                      checked={binding.autoHideSourceAfterTrigger}
                      onChange={(e) =>
                        updateBinding(type, { autoHideSourceAfterTrigger: e.target.checked })
                      }
                      className="h-3.5 w-3.5 rounded border-slate-700 accent-cyan-400"
                    />
                    <span>Automatically hide OBS source again when overlay ends</span>
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
