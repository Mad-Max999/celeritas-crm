const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');

// Prevent Chromium GPU and Renderer child-process sandbox crashes (0x80000003)
// on Windows 11 machines with strict endpoint security / Code Integrity policies.
if (process.platform === 'win32') {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('no-sandbox');
  app.commandLine.appendSwitch('disable-gpu');
  app.commandLine.appendSwitch('disable-gpu-sandbox');
  app.commandLine.appendSwitch('in-process-gpu');
  app.commandLine.appendSwitch('disable-features', 'RendererCodeIntegrity');
}

function logStartup(message) {
  try {
    const logDir = app.getPath('userData');
    fs.mkdirSync(logDir, { recursive: true });
    const logPath = path.join(logDir, 'startup.log');
    const line = `[${new Date().toISOString()}] ${message}\n`;
    fs.appendFileSync(logPath, line, 'utf8');
  } catch (_) {}
}

process.on('uncaughtException', (err) => {
  logStartup(`UncaughtException: ${err && err.stack ? err.stack : err}`);
  console.error('UncaughtException:', err);
});

process.on('unhandledRejection', (reason) => {
  logStartup(`UnhandledRejection: ${reason && reason.stack ? reason.stack : reason}`);
  console.error('UnhandledRejection:', reason);
});

app.on('child-process-gone', (_event, details) => {
  logStartup(`ChildProcessGone: type=${details.type} reason=${details.reason} exitCode=${details.exitCode}`);
});

let mainWindow;
let autoUpdaterInitialized = false;

function setupAutoUpdater() {
  if (autoUpdaterInitialized) return;
  autoUpdaterInitialized = true;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', (info) => {
    if (mainWindow) mainWindow.webContents.send('update-available', info);
  });
  autoUpdater.on('update-downloaded', (info) => {
    if (mainWindow) mainWindow.webContents.send('update-downloaded', info);
  });
  autoUpdater.on('error', (error) => {
    if (mainWindow) mainWindow.webContents.send('update-error', error.message);
  });
  autoUpdater.on('download-progress', (progressObj) => {
    if (mainWindow) mainWindow.webContents.send('download-progress', progressObj);
  });

  ipcMain.on('check-for-updates', () => {
    autoUpdater.checkForUpdates().catch(err => {
      console.log('Update check error:', err);
    });
  });
  ipcMain.on('download-update', () => {
    autoUpdater.downloadUpdate();
  });
  ipcMain.on('install-update', () => {
    autoUpdater.quitAndInstall();
  });
}

function createWindow() {
  logStartup('Creating main BrowserWindow...');
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    title: "Celeritas CRM",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: process.platform !== 'win32',
      preload: path.join(__dirname, 'electron-preload.js')
    },
    show: true
  });

  let loadRetries = 0;
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    logStartup(`did-fail-load: code=${errorCode} desc=${errorDescription} url=${validatedURL}`);
    if (loadRetries < 5 && validatedURL && validatedURL.startsWith('http://localhost:3000')) {
      loadRetries += 1;
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.loadURL('http://localhost:3000');
        }
      }, 1000);
    }
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    logStartup(`render-process-gone: reason=${details.reason} exitCode=${details.exitCode}`);
  });

  // Load the Express server URL
  mainWindow.loadURL('http://localhost:3000');
  
  mainWindow.maximize();

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  setupAutoUpdater();
}

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (event, commandLine, workingDirectory) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
  logStartup(`App ready (v${app.getVersion()}, packaged=${app.isPackaged})`);
  // 1. Set environment variable for DB path before requiring server
  process.env.DB_PATH = path.join(app.getPath('userData'), 'sales_data.db');
  
  // 2. Start the Express backend in the same process
  try {
    require('./backend/server.js');
    logStartup('Started backend server successfully.');
    console.log('Started backend server successfully.');
  } catch (err) {
    logStartup(`Failed to start backend server: ${err && err.stack ? err.stack : err}`);
    console.error('Failed to start backend server:', err);
  }

  // Give the server a couple of seconds to start up before showing UI
  setTimeout(() => {
    createWindow();
    
    // Check for updates shortly after app starts
    setTimeout(() => {
      if (!app.isPackaged) {
        // Mock update in dev mode for testing
        // autoUpdater.emit('update-available', { version: '1.0.1', releaseNotes: 'Mock update notes for dev mode.' });
      } else {
        autoUpdater.checkForUpdates().catch(err => console.log('Update check failed:', err));
      }
    }, 3000);
  }, 2000);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});
} // close single instance lock else block

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
