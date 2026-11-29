import type { ObsConnectionStatus, ObsScene, ObsSceneItem } from '../types/kabaddi';

interface ObsHelloMessage {
  op: 0;
  d: {
    obsWebSocketVersion: string;
    rpcVersion: number;
    authentication?: {
      challenge: string;
      salt: string;
    };
  };
}

interface ObsIdentifiedMessage {
  op: 2;
  d: {
    negotiatedRpcVersion: number;
  };
}

interface ObsEventMessage {
  op: 5;
  d: {
    eventType: string;
    eventIntent: number;
    eventData?: Record<string, unknown>;
  };
}

interface ObsRequestResponseMessage {
  op: 7;
  d: {
    requestType: string;
    requestId: string;
    requestStatus: {
      result: boolean;
      code: number;
      comment?: string;
    };
    responseData?: Record<string, unknown>;
  };
}

type ObsInboundMessage =
  | ObsHelloMessage
  | ObsIdentifiedMessage
  | ObsEventMessage
  | ObsRequestResponseMessage
  | { op: number; d: Record<string, unknown> };

interface PendingRequest {
  resolve: (data: Record<string, unknown>) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

async function sha256Base64(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const arr = new Uint8Array(digest);
  let binary = '';
  for (let i = 0; i < arr.length; i++) {
    binary += String.fromCharCode(arr[i]);
  }
  return btoa(binary);
}

async function computeObsAuth(password: string, salt: string, challenge: string): Promise<string> {
  const base64Secret = await sha256Base64(password + salt);
  return sha256Base64(base64Secret + challenge);
}

export interface ObsClientCallbacks {
  onStatusChange: (status: ObsConnectionStatus, detail?: string) => void;
  onCustomEvent: (eventData: Record<string, unknown>) => void;
  onScenesUpdated?: (scenes: ObsScene[], currentScene: string) => void;
}

export class ObsWebSocketClient {
  private ws: WebSocket | null = null;
  private pending = new Map<string, PendingRequest>();
  private reqCounter = 0;
  private callbacks: ObsClientCallbacks;
  private obsVersion: string | null = null;

  constructor(callbacks: ObsClientCallbacks) {
    this.callbacks = callbacks;
  }

  public getVersion(): string | null {
    return this.obsVersion;
  }

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public async connect(host: string, port: number, password: string): Promise<void> {
    this.disconnect();

    const cleanHost = host.trim() || 'localhost';
    const wsUrl = cleanHost.startsWith('ws://') || cleanHost.startsWith('wss://')
      ? cleanHost
      : `ws://${cleanHost}:${port}`;

    this.callbacks.onStatusChange('connecting', `Connecting to ${wsUrl}...`);

    return new Promise((resolve, reject) => {
      let settled = false;
      let socket: WebSocket;

      try {
        socket = new WebSocket(wsUrl);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to open WebSocket connection.';
        this.callbacks.onStatusChange('error', message);
        reject(new Error(message));
        return;
      }

      this.ws = socket;

      const connectTimeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.disconnect();
          const msg = `Timed out connecting to ${wsUrl}. Verify OBS WebSocket Server is enabled on port ${port}.`;
          this.callbacks.onStatusChange('error', msg);
          reject(new Error(msg));
        }
      }, 6500);

      socket.onmessage = async (evt) => {
        let msg: ObsInboundMessage;
        try {
          msg = JSON.parse(String(evt.data)) as ObsInboundMessage;
        } catch {
          return;
        }

        if (msg.op === 0) {
          const hello = msg as ObsHelloMessage;
          this.obsVersion = hello.d.obsWebSocketVersion;
          try {
            let authentication: string | undefined;
            if (hello.d.authentication) {
              if (!password) {
                throw new Error('OBS WebSocket requires a password.');
              }
              authentication = await computeObsAuth(
                password,
                hello.d.authentication.salt,
                hello.d.authentication.challenge
              );
            }
            socket.send(
              JSON.stringify({
                op: 1,
                d: {
                  rpcVersion: hello.d.rpcVersion || 1,
                  ...(authentication ? { authentication } : {}),
                  // Subscribe to General + Scenes + Inputs (1 | 4 | 8 = 13, or All non-high-volume = 2047)
                  eventSubscriptions: 2047,
                },
              })
            );
          } catch (authErr) {
            if (!settled) {
              settled = true;
              clearTimeout(connectTimeout);
              const errMsg = authErr instanceof Error ? authErr.message : 'Authentication failed.';
              this.callbacks.onStatusChange('error', errMsg);
              this.disconnect();
              reject(new Error(errMsg));
            }
          }
          return;
        }

        if (msg.op === 2) {
          if (!settled) {
            settled = true;
            clearTimeout(connectTimeout);
            this.callbacks.onStatusChange('connected', `OBS WebSocket v${this.obsVersion ?? '5'}`);
            resolve();
          }
          return;
        }

        if (msg.op === 5) {
          const eventMsg = msg as ObsEventMessage;
          if (eventMsg.d.eventType === 'CustomEvent' && eventMsg.d.eventData) {
            this.callbacks.onCustomEvent(eventMsg.d.eventData);
          } else if (
            eventMsg.d.eventType === 'CurrentProgramSceneChanged' ||
            eventMsg.d.eventType === 'SceneListChanged'
          ) {
            void this.refreshScenes();
          }
          return;
        }

        if (msg.op === 7) {
          const resp = msg as ObsRequestResponseMessage;
          const pending = this.pending.get(resp.d.requestId);
          if (pending) {
            clearTimeout(pending.timer);
            this.pending.delete(resp.d.requestId);
            if (resp.d.requestStatus.result) {
              pending.resolve(resp.d.responseData ?? {});
            } else {
              pending.reject(
                new Error(resp.d.requestStatus.comment || `OBS request failed (code ${resp.d.requestStatus.code})`)
              );
            }
          }
        }
      };

      socket.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(connectTimeout);
          const msg = `Could not reach ${wsUrl}. Ensure OBS Studio is running with WebSocket Server enabled (Tools -> WebSocket Server Settings).`;
          this.callbacks.onStatusChange('error', msg);
          reject(new Error(msg));
        }
      };

      socket.onclose = (closeEvt) => {
        clearTimeout(connectTimeout);
        for (const [id, pending] of this.pending.entries()) {
          clearTimeout(pending.timer);
          pending.reject(new Error('OBS WebSocket closed'));
          this.pending.delete(id);
        }
        if (this.ws === socket) {
          this.ws = null;
          if (!settled) {
            settled = true;
            const reason =
              closeEvt.code === 4009
                ? 'Incorrect OBS WebSocket password.'
                : closeEvt.reason || `Connection closed (${closeEvt.code}).`;
            this.callbacks.onStatusChange('error', reason);
            reject(new Error(reason));
          } else {
            const detail = closeEvt.code === 4009 ? 'Authentication rejected (4009).' : 'Disconnected from OBS';
            this.callbacks.onStatusChange(closeEvt.code === 4009 ? 'error' : 'disconnected', detail);
          }
        }
      };
    });
  }

  public disconnect(): void {
    if (this.ws) {
      const sock = this.ws;
      this.ws = null;
      try {
        sock.close();
      } catch {
        // ignore close errors
      }
    }
    for (const [id, pending] of this.pending.entries()) {
      clearTimeout(pending.timer);
      pending.reject(new Error('Disconnected'));
      this.pending.delete(id);
    }
    this.callbacks.onStatusChange('disconnected', 'Not connected');
  }

  public call(requestType: string, requestData?: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('Not connected to OBS WebSocket'));
    }

    const requestId = `kc_${++this.reqCounter}_${Date.now()}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error(`OBS request "${requestType}" timed out`));
      }, 5000);

      this.pending.set(requestId, { resolve, reject, timer });

      this.ws?.send(
        JSON.stringify({
          op: 6,
          d: {
            requestType,
            requestId,
            ...(requestData ? { requestData } : {}),
          },
        })
      );
    });
  }

  public async broadcastCustomEvent(eventData: Record<string, unknown>): Promise<void> {
    await this.call('BroadcastCustomEvent', { eventData });
  }

  public async getSceneList(): Promise<{ scenes: ObsScene[]; currentProgramSceneName: string }> {
    const data = await this.call('GetSceneList');
    const scenes = Array.isArray(data.scenes) ? (data.scenes as ObsScene[]) : [];
    const currentProgramSceneName =
      typeof data.currentProgramSceneName === 'string' ? data.currentProgramSceneName : '';
    return { scenes: [...scenes].reverse(), currentProgramSceneName };
  }

  public async refreshScenes(): Promise<void> {
    if (!this.isConnected()) return;
    try {
      const { scenes, currentProgramSceneName } = await this.getSceneList();
      this.callbacks.onScenesUpdated?.(scenes, currentProgramSceneName);
    } catch {
      // ignore background refresh error
    }
  }

  public async getSceneItemList(sceneName: string): Promise<ObsSceneItem[]> {
    const data = await this.call('GetSceneItemList', { sceneName });
    const items = Array.isArray(data.sceneItems) ? (data.sceneItems as ObsSceneItem[]) : [];
    return items.map((item) => ({
      sceneItemId: item.sceneItemId,
      sourceName: item.sourceName,
      sceneItemEnabled: Boolean(item.sceneItemEnabled),
    }));
  }

  public async setCurrentProgramScene(sceneName: string): Promise<void> {
    await this.call('SetCurrentProgramScene', { sceneName });
  }

  public async setSceneItemEnabled(
    sceneName: string,
    sceneItemId: number,
    sceneItemEnabled: boolean
  ): Promise<void> {
    await this.call('SetSceneItemEnabled', {
      sceneName,
      sceneItemId,
      sceneItemEnabled,
    });
  }
}
