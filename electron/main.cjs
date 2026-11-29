const { app, BrowserWindow, ipcMain, Menu, Tray, nativeImage, clipboard } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PREFERRED_PORT = 3210;
const TRAY_ICON_PNG = 'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAB4ElEQVR4nOWXz2vTYBjHP0kL9rKLquiYmxsT/wZBdhp0pWHFsI4VhYmn/R0exnCCm+winoZbOhZb2/1CFLx6cHguevDkwbE2TQr1MBrabHFrurwr+IVc8obn8+Ehyfu8UqgnWucCE3RbuJ8tnSvoa/zmifclZwfOG3yaSItAM9zN2Gvcassi4M6azSz5Xw/6KdEi0DDyE+6UaDCPdUB0ul9AScap/PllX6HQJXtNkiQWF57bawe/f6Ik420JuP6ITossy7x6Oc+UOgmAZVmkM0/Jbuj+CwQCAVaWXzCpJAAwTQs1/Rg9V2i7VtsCwUCQlaVFEhPjABhGlZQ6Q2Frt224J4G3b14z9vABAJWKgZKaZmfvoye4J4EG/LBcZiKp8unzF89w6OAzLJV+8G3/e0dwTwL1+tHeNXx3kA/6GuHwZbECs8/mqNVqANwbHaHwfp1I5Io4gdV3GunMrC0xMjxEMacRjV4VIwCgZXUepZ9gmhYAQ4MDFHMavb3XxAgAbOp5UuoM1aoJwJ2BfrbyGrFYnxgBgHxhGyU1jWFUAei/fYtiTuPG9diZa0ihnmhd5DwArfNH92/H/4eAc07zM8737VgH/JQ4qbYt4Da3+wFvZnXX0cxPkTMfTkXnL0gTs9aFmNKeAAAAAElFTkSuQmCC';

let controlWindow = null;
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

function createLocalServer() {
  const distDirectory = path.resolve(getDistDirectory());

  return http.createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url || '/', 'http://127.0.0.1').pathname);
    } catch {
      response.writeHead(400);
      response.end('Bad request');
      return;
    }


    if (pathname === '/api/raid/health') {
      response.writeHead(200, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
      response.end(JSON.stringify({ok:true,service:'unified-kabaddi-broadcast'}));
      return;
    }

    if (pathname === '/api/raid/events') {
      response.writeHead(200, {'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive'});
      response.write('retry: 1000\\n\\n');
      if (!globalThis.__kabaddiRaidClients) globalThis.__kabaddiRaidClients = new Set();
      globalThis.__kabaddiRaidClients.add(response);
      response.on('close',()=>globalThis.__kabaddiRaidClients.delete(response));
      response.write('event: init\\ndata: '+JSON.stringify({activeEvent:globalThis.__kabaddiRaidEvent||null,settings:globalThis.__kabaddiRaidSettings||null})+'\\n\\n');
      return;
    }

    if (pathname === '/api/raid/trigger' && request.method === 'POST') {
      let body='';
      request.on('data',chunk=>{ body+=chunk; if(body.length>8192){response.writeHead(413);response.end('Payload too large');request.destroy();} });
      request.on('end',()=>{
        try {
          const input=JSON.parse(body||'{}');
          const allowed=new Set(['do_or_die','super_tackle','timeout','last_5_min','last_4_min','last_3_min','last_2_min','last_1_min']);
          if(!allowed.has(input.type)){response.writeHead(400);response.end('Invalid event');return;}
          if(globalThis.__kabaddiRaidTimer) clearTimeout(globalThis.__kabaddiRaidTimer);
          const settings=globalThis.__kabaddiRaidSettings||{durations:{do_or_die:3,super_tackle:3,timeout:3,last_5_min:3,last_4_min:3,last_3_min:3,last_2_min:3,last_1_min:3}};
          const durationSec=Number.isFinite(input.durationSec)&&input.durationSec>=0?input.durationSec:settings.durations[input.type]??3;
          const event={id:typeof input.id==='string'&&input.id?input.id:input.type+'_'+Date.now(),type:input.type,triggeredAt:Number(input.triggeredAt)||Date.now(),durationSec};
          globalThis.__kabaddiRaidEvent=event;
          const payload='event: trigger\\ndata: '+JSON.stringify(event)+'\\n\\n';
          for(const client of globalThis.__kabaddiRaidClients||[]){try{client.write(payload);}catch{}}
          if(durationSec>0) globalThis.__kabaddiRaidTimer=setTimeout(()=>{
            if(globalThis.__kabaddiRaidEvent?.id===event.id){globalThis.__kabaddiRaidEvent=null;for(const client of globalThis.__kabaddiRaidClients||[]){try{client.write('event: clear\\ndata: {}\\n\\n');}catch{}}}
          },durationSec*1000);
          response.writeHead(200,{'Content-Type':'application/json'});response.end(JSON.stringify({ok:true,event}));
        } catch { response.writeHead(400);response.end('Invalid JSON'); }
      });
      return;
    }

    if (pathname === '/api/raid/clear' && request.method === 'POST') {
      if(globalThis.__kabaddiRaidTimer) clearTimeout(globalThis.__kabaddiRaidTimer);
      globalThis.__kabaddiRaidEvent=null;
      for(const client of globalThis.__kabaddiRaidClients||[]){try{client.write('event: clear\\ndata: {}\\n\\n');}catch{}}
      response.writeHead(200,{'Content-Type':'application/json'});response.end('{"ok":true}');
      return;
    }

    if (pathname === '/api/raid/settings' && request.method === 'POST') {
      let body='';
      request.on('data',chunk=>{body+=chunk;if(body.length>8192){response.writeHead(413);response.end();request.destroy();}});
      request.on('end',()=>{
        try {
          const input=JSON.parse(body||'{}');
          const old=globalThis.__kabaddiRaidSettings||{position:'bottom-center',scale:100,soundEnabled:true,durations:{do_or_die:3,super_tackle:3,timeout:3,last_5_min:3,last_4_min:3,last_3_min:3,last_2_min:3,last_1_min:3}};
          const next={...old};
          if(['bottom-center','top-center','bottom-left','bottom-right'].includes(input.position))next.position=input.position;
          if(Number.isFinite(input.scale)&&input.scale>=75&&input.scale<=130)next.scale=Math.round(input.scale);
          if(typeof input.soundEnabled==='boolean')next.soundEnabled=input.soundEnabled;
          if(input.durations&&typeof input.durations==='object')for(const key of ['do_or_die','super_tackle','timeout','last_5_min','last_4_min','last_3_min','last_2_min','last_1_min'])if(Number.isFinite(input.durations[key])&&input.durations[key]>=0&&input.durations[key]<=300)next.durations[key]=input.durations[key];
          globalThis.__kabaddiRaidSettings=next;
          response.writeHead(200,{'Content-Type':'application/json'});response.end(JSON.stringify({ok:true,settings:next}));
        } catch {response.writeHead(400);response.end('Invalid JSON');}
      });
      return;
    }

    if (pathname === '/raid' || pathname === '/raid/') {
      const indexFile=path.join(distDirectory,'raid.html');
      fs.readFile(indexFile,(error,contents)=>{
        if(error){response.writeHead(404);response.end('Raid overlay not built');return;}
        response.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Access-Control-Allow-Origin':'*'});
        response.end(contents);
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
      pathname === '/' || pathname === '/overlay' || pathname === '/overlay/'
        ? 'index.html'
        : pathname.replace(/^\/+/, '');

    const targetPath = path.resolve(distDirectory, relativePath);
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
        'Content-Type': MIME_TYPES[extension] || 'application/octet-stream',
        'Cache-Control': extension === '.html' ? 'no-store' : 'public, max-age=3600',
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

function isValidHost(host) {
  return (
    typeof host === 'string' &&
    host.length > 0 &&
    host.length <= 253 &&
    /^[a-zA-Z0-9.-]+$/.test(host) &&
    !host.includes('..')
  );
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
    const sourceUrl = new URL('/overlay', `http://127.0.0.1:${serverPort}`);
    sourceUrl.searchParams.set('overlay', '1');
    sourceUrl.searchParams.set('host', host);
    sourceUrl.searchParams.set('port', String(port));
    const selectedDesign = payload?.design === 'turbo' ? 'turbo' : 'exact';
    sourceUrl.searchParams.set('design', selectedDesign);
    const halfLabel = typeof payload?.halfLabel === 'string' ? payload.halfLabel.slice(0, 18) : '1ST HALF';
    sourceUrl.searchParams.set('halfLabel', halfLabel);

    if (tray) tray.setToolTip('Kabaddi Scoreboard Overlay — OBS source ready');
    return {
      ok: true,
      url: sourceUrl.toString(),
      serverPort,
      message: 'Local overlay server is running. Add the URL as an OBS Browser Source.',
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Could not start local overlay server.',
    };
  }
});

ipcMain.handle('overlay:stop-server', () => {
  stopLocalServer();
  if (tray) tray.setToolTip('Kabaddi Scoreboard Overlay — stopped');
  return { ok: true };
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
  if (tray) {
    tray.destroy();
    tray = null;
  }
});
