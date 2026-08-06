const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { fork } = require('child_process');
const { autoUpdater } = require('electron-updater');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    title: "Celeritas CRM",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'electron-preload.js')
    },
    show: true
  });

  // Load the Express server URL
  mainWindow.loadURL('http://localhost:3000');
  
  mainWindow.maximize();

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Setup auto updater events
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

app.whenReady().then(() => {
  // 1. Set environment variable for DB path before requiring server
  process.env.DB_PATH = path.join(app.getPath('userData'), 'sales_data.db');
  
  // 2. Start the Express backend in the same process
  try {
    require('./backend/server.js');
    console.log('Started backend server successfully.');
  } catch (err) {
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

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
