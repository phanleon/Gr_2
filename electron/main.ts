import { app, BrowserWindow, ipcMain, globalShortcut, dialog, desktopCapturer, session, Tray, Menu, nativeImage } from 'electron';
import * as path from 'path';
import * as fs from 'fs';

// 1. Crash Log & Error Trap: Prevent the application from ever failing silently
function writeCrashLog(type: string, error: any) {
  try {
    const errorMsg = error?.stack || error?.message || String(error);
    console.error(`[Electron ${type}]`, errorMsg);
    
    const logDir = app.isReady() ? app.getPath('userData') : process.cwd();
    const logFile = path.join(logDir, 'secure-workspace-error.log');
    fs.appendFileSync(logFile, `[${new Date().toISOString()}] [${type}] ${errorMsg}\n\n`);
  } catch (e) {
    // ignore filesystem logging errors
  }
}

process.on('uncaughtException', (err) => {
  writeCrashLog('UncaughtException', err);
  try {
    dialog.showErrorBox(
      'SecureWorkspace Error',
      `An unexpected error occurred:\n\n${err.message}\n\nPlease check secure-workspace-error.log.`
    );
  } catch (e) {}
});

process.on('unhandledRejection', (reason) => {
  writeCrashLog('UnhandledRejection', reason);
});

let mainWindow: BrowserWindow | null = null;
let serverTray: Tray | null = null;
let isQuitting = false;
const isDev = process.env.NODE_ENV !== 'production' && !app.isPackaged;
function getAppMode(): 'SERVER' | 'CLIENT' {
  // 1. Direct explicit environment variable
  if (process.env.APP_MODE === 'CLIENT') return 'CLIENT';
  if (process.env.APP_MODE === 'SERVER') return 'SERVER';

  // 2. Command-line flags
  if (process.argv.includes('--client')) return 'CLIENT';
  if (process.argv.includes('--server')) return 'SERVER';

  // 3. Packaged edition.json marker from resources directory
  try {
    const candidates = [
      path.join(process.resourcesPath || '', 'edition.json'),
      path.join(__dirname, '../../edition.json'),
      path.join(__dirname, '../edition.json'),
      path.join(app.getAppPath(), 'edition.json'),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
        if (raw.mode === 'CLIENT' || raw.mode === 'SERVER') {
          console.log(`[Electron] Detected AppMode from marker file (${p}): ${raw.mode}`);
          return raw.mode;
        }
      }
    }
  } catch (e) {
    // ignore
  }

  // 4. Linux AppImage environment variables & argv
  const appImagePath = (process.env.APPIMAGE || '').toLowerCase();
  const argv0 = (process.env.ARGV0 || process.argv0 || '').toLowerCase();
  const execPath = (process.execPath || '').toLowerCase();
  const appName = (app.getName() || '').toLowerCase();
  const combined = `${appImagePath} ${argv0} ${execPath} ${appName}`;

  if (combined.includes('client')) {
    return 'CLIENT';
  }
  if (combined.includes('server')) {
    return 'SERVER';
  }

  // Safe default: Default to CLIENT to prevent unintended server exposure
  return 'CLIENT';
}
const mode = getAppMode();

async function createWindow() {
  const windowTitle = mode === 'SERVER'
    ? 'Secure Workspace - SERVER EDITION (Quản Trị Máy Chủ)'
    : 'Secure Workspace - CLIENT EDITION (Nhân Viên Làm Việc)';

  mainWindow = new BrowserWindow({
    title: windowTitle,
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#020617',
    show: true, // Always show immediately so the user sees the window appear!
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      backgroundThrottling: false,
      spellcheck: true,
    },
  });

  // Enable Vietnamese + English native Chromium spellcheck & right-click suggestions
  try {
    const available = mainWindow.webContents.session.availableSpellCheckerLanguages || [];
    const desired = ['vi', 'en-US'].filter((lang) => available.includes(lang));
    if (desired.length > 0) {
      mainWindow.webContents.session.setSpellCheckerLanguages(desired);
    }
  } catch (err) {
    console.warn('[Electron] Spellchecker language setup skipped:', err);
  }

  mainWindow.webContents.on('context-menu', (_event, params) => {
    if (!params.misspelledWord && !params.isEditable) return;
    const menuItems: Electron.MenuItemConstructorOptions[] = [];

    if (params.misspelledWord) {
      if (params.dictionarySuggestions.length > 0) {
        for (const suggestion of params.dictionarySuggestions.slice(0, 6)) {
          menuItems.push({
            label: `✓ ${suggestion}`,
            click: () => mainWindow?.webContents.replaceMisspelling(suggestion),
          });
        }
      } else {
        menuItems.push({ label: 'Không có gợi ý chính tả', enabled: false });
      }
      menuItems.push({ type: 'separator' });
      menuItems.push({
        label: `Thêm "${params.misspelledWord}" vào từ điển`,
        click: () =>
          mainWindow?.webContents.session.addWordToSpellCheckerDictionary(params.misspelledWord),
      });
      menuItems.push({ type: 'separator' });
    }

    if (params.isEditable) {
      menuItems.push(
        { role: 'cut', label: 'Cắt' },
        { role: 'copy', label: 'Sao chép' },
        { role: 'paste', label: 'Dán' },
        { role: 'selectAll', label: 'Chọn tất cả' }
      );
    }

    if (menuItems.length > 0) {
      Menu.buildFromTemplate(menuItems).popup({ window: mainWindow! });
    }
  });

  const loadBundledDist = () => {
    const candidates = [
      path.join(__dirname, '../../dist/index.html'),
      path.join(app.getAppPath(), 'dist/index.html'),
      path.resolve(process.cwd(), 'dist/index.html'),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        console.log(`[Electron] Loading UI from bundled dist: ${p}`);
        mainWindow?.loadFile(p);
        return true;
      }
    }
    return false;
  };

  const useViteDev = isDev && (process.env.VITE_DEV === '1' || process.env.ELECTRON_DEV === '1');

  if (useViteDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    if (!loadBundledDist()) {
      if (isDev) {
        mainWindow.loadURL('http://localhost:5173');
        mainWindow.webContents.openDevTools({ mode: 'detach' });
      } else {
        console.warn('[Electron] UI dist/index.html not found, fallback to default candidate');
        mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
      }
    }
  }

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDesc, validatedURL) => {
    writeCrashLog('RendererFailLoad', `Code: ${errorCode}, Description: ${errorDesc}, URL: ${validatedURL}`);
    // If remote OTA Server URL or Vite dev server fails to load, immediately fallback to local bundled dist/index.html
    if (
      errorCode === -102 ||
      errorCode === -105 ||
      errorCode === -106 ||
      errorCode === -118 ||
      validatedURL.startsWith('http://') ||
      validatedURL.startsWith('https://')
    ) {
      console.log(`[Electron] Remote URL failed (${validatedURL}), falling back to local dist/index.html...`);
      loadBundledDist();
    }
  });

  mainWindow.on('close', (event) => {
    // In SERVER mode, clicking X minimizes to System Tray instead of killing the company server!
    if (mode === 'SERVER' && !isQuitting && serverTray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function initServerSystemTray() {
  if (mode !== 'SERVER' || serverTray) return;
  try {
    // Lightweight embedded 22x22 SVG shield icon (zero external asset dependency)
    const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="#0ea5e9"/><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" fill="#ffffff"/><circle cx="12" cy="12" r="2.5" fill="#10b981"/></svg>`;
    const trayIcon = nativeImage.createFromDataURL(
      `data:image/svg+xml;base64,${Buffer.from(svgIcon).toString('base64')}`
    );
    serverTray = new Tray(trayIcon);
    serverTray.setToolTip('SecureWorkspace Server (Đang chạy ngầm)');

    const contextMenu = Menu.buildFromTemplate([
      { label: '🟢 SecureWorkspace Server (Đang chạy)', enabled: false },
      { type: 'separator' },
      {
        label: 'Mở giao diện Quản trị Server',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          } else {
            createWindow();
          }
        },
      },
      {
        label: 'Thoát hoàn toàn Server',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    serverTray.setContextMenu(contextMenu);
    serverTray.on('click', () => {
      if (mainWindow) {
        if (mainWindow.isVisible()) {
          mainWindow.focus();
        } else {
          mainWindow.show();
        }
      }
    });
  } catch (err) {
    writeCrashLog('SystemTrayInit', err);
  }
}

// 2. Main Lifecycle
app.whenReady().then(async () => {
  // A. Immediately show UI window (0ms delay)
  await createWindow();

  // B. Initialize Win32 Remote Control & Screen Capturer IPC safely
  try {
    const { win32RemoteControl } = require('./services/win32RemoteControl');
    globalShortcut.register('F12', () => {
      console.warn('[Electron] Global F12 Emergency Panic Key pressed! Disconnecting all remote sessions.');
      win32RemoteControl.stopSession();
      mainWindow?.webContents.send('emergency-f12-pressed');
    });

    ipcMain.on('trigger-panic-disconnect', () => {
      win32RemoteControl.stopSession();
    });

    ipcMain.on('start-remote-session', () => {
      win32RemoteControl.startSession();
    });

    ipcMain.on('stop-remote-session', () => {
      win32RemoteControl.stopSession();
    });

    ipcMain.on('handle-remote-input', (_event, inputEvent) => {
      win32RemoteControl.handleRemoteInput(inputEvent);
    });

    ipcMain.handle('get-desktop-sources', async () => {
      try {
        const sources = await desktopCapturer.getSources({
          types: ['screen'],
          thumbnailSize: { width: 0, height: 0 },
        });
        return sources.map((s) => ({ id: s.id, name: s.name }));
      } catch (e) {
        console.warn('[Electron] get-desktop-sources error:', e);
        return [];
      }
    });

    // Auto grant screen permission for getDisplayMedia in Electron
    if (session?.defaultSession?.setDisplayMediaRequestHandler) {
      session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
        try {
          const sources = await desktopCapturer.getSources({ types: ['screen'] });
          if (sources.length > 0) {
            callback({ video: sources[0] });
          } else {
            callback({});
          }
        } catch {
          callback({});
        }
      });
    }
  } catch (err) {
    writeCrashLog('Win32RemoteControlInit', err);
  }

  // C. Initialize Discovery IPC safely
  try {
    ipcMain.handle('get-app-mode', () => mode);
    ipcMain.handle('is-server-mode', () => mode === 'SERVER');
    const { gistDiscovery } = require('./services/gistDiscovery');
    ipcMain.handle('get-discovery-endpoint', async () => {
      return await gistDiscovery.resolveEndpoint();
    });
  } catch (err) {
    writeCrashLog('GistDiscoveryInit', err);
  }

  // D. Initialize Watchdog & Server safely
  try {
    const { tunnelWatchdog } = require('./services/tunnelWatchdog');
    tunnelWatchdog.setConfigDir(app.getPath('userData'));

    ipcMain.handle('get-tunnel-status', () => {
      return tunnelWatchdog.getStatus();
    });
    ipcMain.handle('get-named-tunnel-config', () => {
      return tunnelWatchdog.getNamedTunnelConfig();
    });
    ipcMain.handle('save-named-tunnel-config', async (_event, cfg) => {
      return await tunnelWatchdog.saveAndApplyNamedTunnelConfig(cfg);
    });

    if (mode === 'SERVER') {
      initServerSystemTray();
      console.log('[Electron] Starting embedded Zero-Trust Server...');
      try {
        const { startServer } = require('../server/index');
        await startServer(8080);
      } catch (srvErr) {
        writeCrashLog('StartServerWarning', srvErr);
      }

      tunnelWatchdog.on('status', (status: any) => {
        mainWindow?.webContents.send('tunnel-status-changed', status);
      });

      // Start tunnel asynchronously in background (never blocks UI)
      tunnelWatchdog.start().catch((tunErr: any) => {
        writeCrashLog('TunnelWatchdogStart', tunErr);
      });
    } else {
      console.log('[Electron] Running in CLIENT Mode. Connecting via Auto-Discovery...');
    }
  } catch (err) {
    writeCrashLog('WatchdogOrServerInit', err);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  try {
    globalShortcut.unregisterAll();
    const { tunnelWatchdog } = require('./services/tunnelWatchdog');
    tunnelWatchdog.stop();
  } catch (e) {}
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
