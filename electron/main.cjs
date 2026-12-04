const { app, BrowserWindow, ipcMain, Menu, Tray, nativeImage, clipboard } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PREFERRED_PORT = 3210;
const TRAY_ICON_PNG = 'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAB4ElEQVR4nOWXz2vTYBjHP0kL9rKLquiYmxsT/wZBdhp0pWHFsI4VhYmn/R0exnCCm+winoZbOhZb2/1CFLx6cHguevDkwbE2TQr1MBrabHFrurwr+IVc8obn8+Ehyfu8UqgnWucCE3RbuJ8tnSvoa/zmifclZwfOG3yaSItAM9zN2Gvcassi4M6azSz5Xw/6KdEi0DDyE+6UaDCPdUB0ul9AScap/PllX6HQJXtNkiQWF57bawe/f6Ik420JuP6ITossy7x6Oc+UOgmAZVmkM0/Jbuj+CwQCAVaWXzCpJAAwTQs1/Rg9V2i7VtsCwUCQlaVFEhPjABhGlZQ6Q2Frt224J4G3b14z9vABAJWKgZKaZmfvoye4J4EG/LBcZiKp8unzF89w6OAzLJV+8G3/e0dwTwL1+tHeNXx3kA/6GuHwZbECs8/mqNVqANwbHaHwfp1I5Io4gdV3GunMrC0xMjxEMacRjV4VIwCgZXUepZ9gmhYAQ4MDFHMavb3XxAgAbOp5UuoM1aoJwJ2BfrbyGrFYnxgBgHxhGyU1jWFUAei/fYtiTuPG9diZa0ihnmhd5DwArfNH92/H/4eAc07zM8737VgH/JQ4qbYt4Da3+wFvZnXX0cxPkTMfTkXnL0gTs9aFmNKeAAAAAElFTkSuQmCC';

let controlWindow = null;
let raidControlWindow = null;
let tray = null;
let localServer = null;
let localPort = null;
let isQuitting = false;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.vb': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

function getDistDirectory() {
  return path.join(app.getAppPath(), 'dist');
}

const OVERLAY_DESIGNS = new Set([
  'exact', 'turbo', 'velocity-v16', 'half-glass', 'turbo-v3', 'velocity-v15',
]);

function getDefaultOverlaySettings() {
  return { design: 'velocity-v16', halfLabel: '1ST HALF', host: '127.0.0.1', port: 8765 };
}

function broadcastOverlaySettings() {
  const payload = 'data: ' + JSON.stringify(globalThis.__kabaddiOverlaySettings) + '\n\n';
  for (const client of globalThis.__kabaddiOverlaySettingsClients || []) {
    try { client.write(payload); } catch { globalThis.__kabaddiOverlaySettingsClients.delete(client); }
  }
}

function isValidHost(host) {
  return (
    typeof host === 'string' &&
    host.length > 0 &&
    host.length <= 253 &&
    /^[a-zA-Z0-9.-]+$/.test(host) &&
    !host.includes('..')
  );
}

function applyOverlaySettings(input = {}) {
  const current = globalThis.__kabaddiOverlaySettings || getDefaultOverlaySettings();
  const next = { ...current };
  if (OVERLAY_DESIGNS.has(input.design)) next.design = input.design;
  if (typeof input.halfLabel === 'string') next.halfLabel = input.halfLabel.trim().slice(0, 24) || ' ';
  if (isValidHost(input.host)) next.host = input.host.trim();
  const nextPort = Number(input.port);
  if (Number.isInteger(nextPort) && nextPort >= 1 && nextPort <= 65535) next.port = nextPort;
  globalThis.__kabaddiOverlaySettings = next;
  broadcastOverlaySettings();
  return next;
}

function createLocalServer() {
  const distDirectory = path.resolve(getDistDirectory());
  if (!globalThis.__kabaddiRaidClients) globalThis.__kabaddiRaidClients = new Set();
  if (!globalThis.__kabaddiOverlaySettingsClients) globalThis.__kabaddiOverlaySettingsClients = new Set();
  if (!globalThis.__kabaddiOverlaySettings) globalThis.__kabaddiOverlaySettings = getDefaultOverlaySettings();
  if (!globalThis.__kabaddiRaidSettings) globalThis.__kabaddiRaidSettings = {
    position: 'bottom-center',
    scale: 100,
    soundEnabled: true,
    durations: {
      do_or_die: 3, super_tackle: 3, timeout: 3,
      last_5_min: 3, last_4_min: 3, last_3_min: 3, last_2_min: 3, last_1_min: 3,
    },
  };

  return http.createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url || '/', 'http://127.0.0.1').pathname);
    } catch {
      response.writeHead(400);
      response.end('Bad request');
      return;
    }



    if (pathname === '/api/overlay/settings' && request.method === 'GET') {
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(globalThis.__kabaddiOverlaySettings || getDefaultOverlaySettings()));
      return;
    }

    if (pathname === '/api/overlay/events') {
      response.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      response.write('retry: 1000\n\n');
      if (!globalThis.__kabaddiOverlaySettingsClients) globalThis.__kabaddiOverlaySettingsClients = new Set();
      globalThis.__kabaddiOverlaySettingsClients.add(response);
      response.write('data: ' + JSON.stringify(globalThis.__kabaddiOverlaySettings || getDefaultOverlaySettings()) + '\n\n');
      const heartbeat = setInterval(() => {
        try { response.write(': keepalive\n\n'); } catch { clearInterval(heartbeat); }
      }, 20000);
      response.on('close', () => {
        clearInterval(heartbeat);
        globalThis.__kabaddiOverlaySettingsClients?.delete(response);
      });
      return;
    }

    if (pathname === '/api/raid/health') {
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify({ ok: true, service: 'svmedia-kabaddi-broadcast-suite' }));
      return;
    }

    if (pathname === '/api/raid/events') {
      response.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      response.write('retry: 1000\n\n');
      if (!globalThis.__kabaddiRaidClients) globalThis.__kabaddiRaidClients = new Set();
      globalThis.__kabaddiRaidClients.add(response);
      response.write('event: init\ndata: ' + JSON.stringify({
        activeEvent: globalThis.__kabaddiRaidEvent || null,
        settings: globalThis.__kabaddiRaidSettings,
      }) + '\n\n');
      const heartbeat = setInterval(() => {
        try { response.write(': keepalive\n\n'); } catch { clearInterval(heartbeat); }
      }, 20000);
      response.on('close', () => {
        clearInterval(heartbeat);
        globalThis.__kabaddiRaidClients?.delete(response);
      });
      return;
    }

    if (pathname === '/api/raid/trigger' && request.method === 'POST') {
      let body = '';
      request.on('data', (chunk) => {
        body += chunk;
        if (body.length > 8192) {
          response.writeHead(413);
          response.end('Payload too large');
          request.destroy();
        }
      });
      request.on('end', () => {
        try {
          const input = JSON.parse(body || '{}');
          const allowed = new Set([
            'do_or_die', 'super_tackle', 'timeout',
            'last_5_min', 'last_4_min', 'last_3_min', 'last_2_min', 'last_1_min',
          ]);
          if (!allowed.has(input.type)) {
            response.writeHead(400, { 'Content-Type': 'application/json' });
            response.end(JSON.stringify({ error: 'Invalid raid event type' }));
            return;
          }
          if (globalThis.__kabaddiRaidTimer) clearTimeout(globalThis.__kabaddiRaidTimer);
          const defaults = globalThis.__kabaddiRaidSettings.durations;
          const durationSec = Number.isFinite(input.durationSec) && input.durationSec >= 0
            ? input.durationSec
            : defaults[input.type];
          const event = {
            id: typeof input.id === 'string' && input.id ? input.id : input.type + '_' + Date.now(),
            type: input.type,
            triggeredAt: Number.isFinite(input.triggeredAt) ? input.triggeredAt : Date.now(),
            durationSec,
          };
          globalThis.__kabaddiRaidEvent = event;
          const payload = 'event: trigger\ndata: ' + JSON.stringify(event) + '\n\n';
          for (const client of globalThis.__kabaddiRaidClients || []) {
            try { client.write(payload); } catch { globalThis.__kabaddiRaidClients.delete(client); }
          }
          if (durationSec > 0) {
            globalThis.__kabaddiRaidTimer = setTimeout(() => {
              if (globalThis.__kabaddiRaidEvent?.id !== event.id) return;
              globalThis.__kabaddiRaidEvent = null;
              const clearPayload = 'event: clear\ndata: {}\n\n';
              for (const client of globalThis.__kabaddiRaidClients || []) {
                try { client.write(clearPayload); } catch { globalThis.__kabaddiRaidClients.delete(client); }
              }
            }, durationSec * 1000);
          }
          response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          response.end(JSON.stringify({ ok: true, event }));
        } catch {
          response.writeHead(400, { 'Content-Type': 'application/json' });
          response.end(JSON.stringify({ error: 'Invalid JSON body' }));
        }
      });
      return;
    }

    if (pathname === '/api/raid/clear' && request.method === 'POST') {
      if (globalThis.__kabaddiRaidTimer) clearTimeout(globalThis.__kabaddiRaidTimer);
      globalThis.__kabaddiRaidTimer = null;
      globalThis.__kabaddiRaidEvent = null;
      const payload = 'event: clear\ndata: {}\n\n';
      for (const client of globalThis.__kabaddiRaidClients || []) {
        try { client.write(payload); } catch { globalThis.__kabaddiRaidClients.delete(client); }
      }
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify({ ok: true }));
      return;
    }

    if (pathname === '/api/raid/settings' && request.method === 'POST') {
      let body = '';
      request.on('data', (chunk) => {
        body += chunk;
        if (body.length > 8192) {
          response.writeHead(413);
          response.end('Payload too large');
          request.destroy();
        }
      });
      request.on('end', () => {
        try {
          const input = JSON.parse(body || '{}');
          const current = globalThis.__kabaddiRaidSettings;
          const next = {
            ...current,
            durations: { ...current.durations },
          };
          if (['bottom-center', 'top-center', 'bottom-left', 'bottom-right'].includes(input.position)) next.position = input.position;
          if (Number.isFinite(input.scale) && input.scale >= 75 && input.scale <= 130) next.scale = Math.round(input.scale);
          if (typeof input.soundEnabled === 'boolean') next.soundEnabled = input.soundEnabled;
          if (input.durations && typeof input.durations === 'object') {
            for (const key of Object.keys(next.durations)) {
              const value = input.durations[key];
              if (Number.isFinite(value) && value >= 0 && value <= 300) next.durations[key] = value;
            }
          }
          globalThis.__kabaddiRaidSettings = next;
          const payload = 'event: settings\ndata: ' + JSON.stringify(next) + '\n\n';
          for (const client of globalThis.__kabaddiRaidClients || []) {
            try { client.write(payload); } catch { globalThis.__kabaddiRaidClients.delete(client); }
          }
          response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          response.end(JSON.stringify({ ok: true, settings: next }));
        } catch {
          response.writeHead(400, { 'Content-Type': 'application/json' });
          response.end(JSON.stringify({ error: 'Invalid JSON body' }));
        }
      });
      return;
    }

    if (pathname === '/api/health') {
      response.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      response.end(JSON.stringify({ ok: true, service: 'kabaddi-scoreboard-overlay' }));
      return;
    }

    if (pathname === '/vmix/events') {
      response.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      });
      response.write('retry: 1000\n\n');
      if (!globalThis.__kabaddiOverlayClients) globalThis.__kabaddiOverlayClients = new Set();
      globalThis.__kabaddiOverlayClients.add(response);
      response.on('close', () => globalThis.__kabaddiOverlayClients.delete(response));
      return;
    }

    if (pathname === '/vmix') {
      const command = new URL(request.url || '/', 'http://127.0.0.1').searchParams.get('cmd') || '';
      const allowedCommands = new Set(['IN', 'OUT', 'TEAM_A_MINUS', 'TEAM_A_PLUS', 'TEAM_B_MINUS', 'TEAM_B_PLUS']);
      if (!allowedCommands.has(command)) {
        response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Unsupported command');
        return;
      }
      const payload = JSON.stringify({ command, id: Date.now() });
      response.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      });
      response.end('OK');
      if (globalThis.__kabaddiOverlayClients) {
        for (const client of globalThis.__kabaddiOverlayClients) {
          try { client.write(`data: ${payload}\n\n`); } catch {}
        }
      }
      return;
    }

    const relativePath =
      pathname === '/' || pathname === '/overlay' || pathname === '/overlay/' || pathname === '/raid' || pathname === '/raid/'
        ? 'index.html'
        : pathname.replace(/^\/+/, '');

    const compressedSvg = pathname.startsWith('/scoreboard-layouts/') && pathname.endsWith('.svg');
    const requestedPath = path.resolve(distDirectory, relativePath);
    const targetPath = compressedSvg ? requestedPath + '.gz' : requestedPath;
    if (targetPath !== distDirectory && !targetPath.startsWith(distDirectory + path.sep)) {
      response.writeHead(403);
      response.end('Forbidden');
      return;
    }

    fs.readFile(targetPath, (error, contents) => {
      if (error) {
        response.writeHead(error.code === 'ENOENT' ? 404 : 500, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        response.end(error.code === 'ENOENT' ? 'Not found' : 'Unable to read overlay file');
        return;
      }

      const extension = path.extname(targetPath).toLowerCase();
      response.writeHead(200, {
        'Content-Type': compressedSvg ? 'image/svg+xml' : (MIME_TYPES[extension] || 'application/octet-stream'),
        ...(compressedSvg ? { 'Content-Encoding': 'gzip' } : {}),
        'Cache-Control': (extension === '.html' || compressedSvg) ? 'no-store' : 'public, max-age=3600',
        'Access-Control-Allow-Origin': '*',
        ...(extension === '.vb' ? { 'Content-Disposition': `attachment; filename="${path.basename(targetPath)}"` } : {}),
      });
      response.end(contents);
    });
  });
}

function listenOnPort(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.removeListener('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve();
    };

    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, '127.0.0.1');
  });
}

async function ensureLocalServer() {
  if (localServer?.listening && localPort) return localPort;

  const distIndex = path.join(getDistDirectory(), 'index.html');
  if (!fs.existsSync(distIndex)) {
    throw new Error('Overlay files are missing. Reinstall the application or rebuild it.');
  }

  const candidate = createLocalServer();
  try {
    await listenOnPort(candidate, PREFERRED_PORT);
    localServer = candidate;
    localPort = PREFERRED_PORT;
    localServer.on('error', (error) => {
      console.error('Local overlay server error:', error);
    });
    return localPort;
  } catch (error) {
    if (error.code === 'EADDRINUSE') {
      throw new Error(`Local overlay port ${PREFERRED_PORT} is already in use. Close the other app using this port and try again.`);
    }
    throw error;
  }
}

async function showRaidControlWindow() {
  const port = await ensureLocalServer();
  if (!raidControlWindow || raidControlWindow.isDestroyed()) {
    raidControlWindow = new BrowserWindow({
      width: 1440,
      height: 960,
      minWidth: 1100,
      minHeight: 760,
      title: 'SV MEDIA — Raid Effects Console',
      backgroundColor: '#090c12',
      autoHideMenuBar: true,
      show: false,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    raidControlWindow.once('ready-to-show', () => raidControlWindow?.show());
    raidControlWindow.on('closed', () => { raidControlWindow = null; });
    await raidControlWindow.loadURL(`http://127.0.0.1:${port}/raid`);
  } else {
    if (raidControlWindow.isMinimized()) raidControlWindow.restore();
    raidControlWindow.show();
    raidControlWindow.focus();
  }
}

function stopLocalServer() {
  if (localServer) {
    localServer.close();
    localServer = null;
    localPort = null;
  }
}

function createControlWindow() {
  controlWindow = new BrowserWindow({
    width: 620,
    height: 790,
    minWidth: 560,
    minHeight: 700,
    title: 'Kabaddi Scoreboard Overlay',
    backgroundColor: '#090b10',
    autoHideMenuBar: true,
    resizable: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  controlWindow.once('ready-to-show', () => controlWindow?.show());
  controlWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      controlWindow?.hide();
    }
  });
  controlWindow.on('closed', () => {
    controlWindow = null;
  });

  const page = app.isPackaged
    ? controlWindow.loadFile(path.join(getDistDirectory(), 'index.html'))
    : controlWindow.loadURL('http://127.0.0.1:3000/');

  page.catch((error) => {
    console.error('Failed to load overlay setup window:', error);
  });
}

function showControlWindow() {
  if (!controlWindow || controlWindow.isDestroyed()) {
    createControlWindow();
    return;
  }
  if (controlWindow.isMinimized()) controlWindow.restore();
  controlWindow.show();
  controlWindow.focus();
}

function createTray() {
  const icon = nativeImage.createFromDataURL(
    `data:image/png;base64,${TRAY_ICON_PNG}`,
  );
  tray = new Tray(icon);
  tray.setToolTip('Kabaddi Scoreboard Overlay — running in background');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open connection settings', click: showControlWindow },
      { label: 'Open Raid Effects Console', click: () => { void showRaidControlWindow().catch((error) => console.error('Raid console error:', error)); } },
      { type: 'separator' },
      {
        label: 'Stop overlay server',
        click: () => {
          stopLocalServer();
          if (controlWindow && !controlWindow.isDestroyed()) {
            controlWindow.webContents.send('overlay:server-stopped');
          }
        },
      },
      { type: 'separator' },
      {
        label: 'Quit',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]),
  );
  tray.on('double-click', showControlWindow);
  tray.on('click', showControlWindow);
}

ipcMain.handle('overlay:start-server', async (_event, payload) => {
  const host = typeof payload?.host === 'string' ? payload.host.trim() : '';
  const port = Number(payload?.port);

  if (!isValidHost(host)) {
    return { ok: false, message: 'Enter a valid controller IP address or hostname.' };
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { ok: false, message: 'Port must be between 1 and 65535.' };
  }

  try {
    const serverPort = await ensureLocalServer();
    applyOverlaySettings({ host, port, design: payload?.design, halfLabel: payload?.halfLabel });
    const sourceUrl = new URL('/overlay', 'http://127.0.0.1:' + serverPort);
    sourceUrl.searchParams.set('overlay', '1');

    if (tray) tray.setToolTip('Kabaddi Scoreboard Overlay — OBS / vMix source ready');
    return {
      ok: true,
      url: sourceUrl.toString(),
      serverPort,
      message: 'Local overlay server is running. Add the URL as an OBS or vMix Browser Source.',
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Could not start local overlay server.',
    };
  }
});

ipcMain.handle('overlay:update-settings', async (_event, payload) => {
  try {
    await ensureLocalServer();
    const settings = applyOverlaySettings({
      host: typeof payload?.host === 'string' ? payload.host.trim() : '',
      port: payload?.port,
      design: payload?.design,
      halfLabel: typeof payload?.halfLabel === 'string' ? payload.halfLabel : undefined,
    });
    return { ok: true, settings, message: 'Live overlay settings updated. The Browser Source URL stays the same.' };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Could not update live overlay settings.' };
  }
});

ipcMain.handle('overlay:stop-server', () => {
  stopLocalServer();
  if (tray) tray.setToolTip('Kabaddi Scoreboard Overlay — stopped');
  return { ok: true };
});

ipcMain.handle('app:open-raid-console', async () => {
  try {
    await showRaidControlWindow();
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Could not open raid console.' };
  }
});

ipcMain.handle('app:copy-text', (_event, value) => {
  if (typeof value !== 'string') return { ok: false };
  clipboard.writeText(value);
  return { ok: true };
});

app.whenReady().then(() => {
  app.setAppUserModelId('com.svmedia.kabaddiscoreboardoverlay');
  createTray();
  createControlWindow();

  app.on('activate', showControlWindow);
});

app.on('window-all-closed', () => {
  // Keep the local Browser Source server alive while the app is in the tray.
});

app.on('before-quit', () => {
  isQuitting = true;
  stopLocalServer();
  if (raidControlWindow && !raidControlWindow.isDestroyed()) raidControlWindow.close();
  if (tray) {
    tray.destroy();
    tray = null;
  }
});
