export {};

declare global {
  interface Window {
    kabaddiDesktop?: {
      startOverlayServer: (
        host: string,
        port: number,
        design: 'exact' | 'turbo' | 'velocity-v16' | 'half-glass' | 'turbo-v3' | 'velocity-v15',
        halfLabel: string,
      ) => Promise<{
        ok: boolean;
        url?: string;
        serverPort?: number;
        message?: string;
      }>;
      stopOverlayServer: () => Promise<{ ok: boolean }>;
      updateOverlaySettings: (host: string, port: number, design: 'exact' | 'turbo' | 'velocity-v16' | 'half-glass' | 'turbo-v3' | 'velocity-v15', halfLabel: string) => Promise<{ ok: boolean; message?: string; settings?: { design: string; halfLabel: string; host: string; port: number } }>;
      openRaidConsole: () => Promise<{ ok: boolean; message?: string }>;
      copyText: (text: string) => Promise<{ ok: boolean }>;
      onServerStopped: (callback: () => void) => () => void;
    };
  }
}
