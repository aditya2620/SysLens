import { app, BrowserWindow } from 'electron';
import { ChildProcess, spawn } from 'child_process';
import http from 'http';
import path from 'path';

let backendProc: ChildProcess | null = null;

function getBackendExecutable(): string {
  const exeName = process.platform === 'win32' ? 'syslens-backend.exe' : 'syslens-backend';
  return path.join(process.resourcesPath, 'backend', exeName);
}

function waitForBackend(url: string, timeoutMs = 15000): Promise<void> {
  const started = Date.now();
  return new Promise((resolve) => {
    const check = () => {
      const req = http.get(url, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) {
          resolve();
        } else {
          retry();
        }
      });
      req.on('error', retry);
      req.setTimeout(1000, () => {
        req.destroy();
        retry();
      });
    };

    const retry = () => {
      if (Date.now() - started >= timeoutMs) {
        resolve();
        return;
      }
      setTimeout(check, 250);
    };

    check();
  });
}

function startBackendIfPackaged(): void {
  if (!app.isPackaged) return;
  const binPath = getBackendExecutable();
  backendProc = spawn(binPath, [], {
    stdio: 'ignore',
    windowsHide: true,
  });
}

function stopBackend(): void {
  if (backendProc && !backendProc.killed) {
    backendProc.kill();
    backendProc = null;
  }
}

async function createWindow(): Promise<void> {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0a0c10',
    title: 'Syslens — Disk & Process Utility',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (app.isPackaged) {
    await waitForBackend('http://127.0.0.1:8000/api/health');
    await win.loadFile(path.join(__dirname, '../../renderer/dist/index.html'));
  } else {
    const devUrl = process.env.SYSLENS_DEV_URL || 'http://localhost:5173';
    await win.loadURL(devUrl);
  }
}

app.whenReady().then(async () => {
  startBackendIfPackaged();
  await createWindow();
  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createWindow();
    }
  });
});

app.on('will-quit', () => {
  stopBackend();
});

app.on('window-all-closed', () => {
  stopBackend();
  if (process.platform !== 'darwin') app.quit();
});
