// Electron main process: launches local bundled Python service, serves UI offline,
// blocks all external network requests, and cleans up on quit.
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');

const BACKEND_PORT = 8000;
let backendProc = null;
let mainWindow = null;

function getResourcePath(...parts) {
  return app.isPackaged
    ? path.join(process.resourcesPath, ...parts)
    : path.join(__dirname, ...parts);
}

function startBackend() {
  const userDataDir = path.join(app.getPath('userData'), 'story-data');
  fs.mkdirSync(userDataDir, { recursive: true });

  const binDir = getResourcePath('bin');
  const env = {
    ...process.env,
    SPRITEGRAPH_DATA_DIR: userDataDir,
    PATH: fs.existsSync(binDir) ? `${binDir}${path.delimiter}${process.env.PATH || ''}` : process.env.PATH,
  };

  if (app.isPackaged) {
    const exeName = process.platform === 'win32' ? 'spritegraph-backend.exe' : 'spritegraph-backend';
    const backendBin = getResourcePath('backend', exeName);
    backendProc = spawn(backendBin, ['--host', '127.0.0.1', '--port', String(BACKEND_PORT)], { env });
  } else {
    const backendDir = path.resolve(__dirname, '../backend');
    const pyBin = process.platform === 'win32'
      ? path.join(backendDir, '.venv', 'Scripts', 'python.exe')
      : path.join(backendDir, '.venv', 'bin', 'python');
    backendProc = spawn(pyBin, ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', String(BACKEND_PORT)], {
      cwd: backendDir,
      env,
    });
  }

  backendProc.on('exit', () => {
    backendProc = null;
  });
}

function waitForBackend(timeoutMs = 15000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const poll = () => {
      const req = http.get(`http://127.0.0.1:${BACKEND_PORT}/api/health`, (res) => {
        res.resume();
        if (res.statusCode === 200) return resolve();
        retry();
      });
      req.on('error', retry);
      req.setTimeout(1000, () => {
        req.destroy();
        retry();
      });
    };
    const retry = () => {
      if (Date.now() - started > timeoutMs) {
        reject(new Error('Local story service did not start in time.'));
      } else {
        setTimeout(poll, 250);
      }
    };
    poll();
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 820,
    minWidth: 1280,
    minHeight: 720,
    backgroundColor: '#E9EEF2',
    title: 'SpriteGraph Studio',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Enforce strict offline policy: block any non-local requests
  mainWindow.webContents.session.webRequest.onBeforeRequest((details, callback) => {
    const u = details.url;
    const isLocal =
      u.startsWith('http://127.0.0.1:') ||
      u.startsWith('http://localhost:') ||
      u.startsWith('ws://127.0.0.1:') ||
      u.startsWith('ws://localhost:') ||
      u.startsWith('file://') ||
      u.startsWith('data:') ||
      u.startsWith('blob:');
    callback({ cancel: !isLocal });
  });

  if (!app.isPackaged && process.env.VITE_DEV_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_URL);
  } else {
    mainWindow.loadURL(`http://127.0.0.1:${BACKEND_PORT}/`);
  }
}

ipcMain.handle('show-in-folder', (_ev, filename) => {
  if (!filename || typeof filename !== 'string' || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    return false;
  }
  const fullPath = path.join(app.getPath('userData'), 'story-data', 'exports', filename);
  if (fs.existsSync(fullPath)) {
    shell.showItemInFolder(fullPath);
    return true;
  }
  return false;
});

app.whenReady().then(async () => {
  startBackend();
  await waitForBackend();
  createWindow();
});

app.on('window-all-closed', () => {
  if (backendProc) backendProc.kill();
  app.quit();
});

app.on('before-quit', () => {
  if (backendProc) backendProc.kill();
});
