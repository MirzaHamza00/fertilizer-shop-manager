// Zarai Shop Manager - desktop shell (Electron main process).
// Stores all data in one JSON file in the user's app-data folder, with daily backups.
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const DATA_FILE_NAME = 'zarai-data.json';
const KEEP_DAILY = 30;
const KEEP_SAFETY = 10;

let win = null;
let dataDir, dataFile, backupDir;

function initPaths() {
  const base = app.getPath('userData');
  dataDir = path.join(base, 'data');
  backupDir = path.join(base, 'backups');
  dataFile = path.join(dataDir, DATA_FILE_NAME);
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(backupDir, { recursive: true });
}

function stampDate() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Write to a temp file first, then rename, so a crash never leaves a half-written file.
function writeAtomic(file, text) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

function prune(prefix, keep) {
  const files = fs.readdirSync(backupDir).filter(f => f.startsWith(prefix)).sort();
  while (files.length > keep) fs.unlinkSync(path.join(backupDir, files.shift()));
}

function dailyBackup() {
  if (!fs.existsSync(dataFile)) return;
  const target = path.join(backupDir, `daily-${stampDate()}.json`);
  if (!fs.existsSync(target)) {
    fs.copyFileSync(dataFile, target);
    prune('daily-', KEEP_DAILY);
  }
}

function safetyBackup(label) {
  if (!fs.existsSync(dataFile)) return null;
  const t = new Date().toISOString().replace(/[:.]/g, '-');
  const target = path.join(backupDir, `safety-${t}-${String(label || 'manual').replace(/[^\w-]/g, '')}.json`);
  fs.copyFileSync(dataFile, target);
  prune('safety-', KEEP_SAFETY);
  return target;
}

function saveData(json) {
  JSON.parse(json); // refuse to save anything that is not valid JSON
  dailyBackup();
  writeAtomic(dataFile, json);
}

function registerIpc() {
  ipcMain.handle('data:load', () => (fs.existsSync(dataFile) ? fs.readFileSync(dataFile, 'utf8') : null));

  ipcMain.handle('data:save', (_e, json) => {
    try { saveData(json); return { ok: true }; } catch (err) { return { ok: false, error: err.message }; }
  });

  ipcMain.on('data:saveSync', (e, json) => {
    try { saveData(json); e.returnValue = { ok: true }; } catch (err) { e.returnValue = { ok: false, error: err.message }; }
  });

  ipcMain.handle('data:backup', (_e, label) => {
    try { return { ok: true, path: safetyBackup(label) }; } catch (err) { return { ok: false, error: err.message }; }
  });

  ipcMain.handle('file:export', async (_e, json, defaultName) => {
    const r = await dialog.showSaveDialog(win, {
      title: 'Export data file',
      defaultPath: path.join(app.getPath('documents'), defaultName),
      filters: [{ name: 'Zarai data file', extensions: ['json'] }]
    });
    if (r.canceled || !r.filePath) return { ok: false };
    fs.writeFileSync(r.filePath, json, 'utf8');
    return { ok: true, path: r.filePath };
  });

  ipcMain.handle('file:import', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Choose a data file from another laptop',
      properties: ['openFile'],
      filters: [{ name: 'Zarai data file', extensions: ['json'] }]
    });
    if (r.canceled || !r.filePaths.length) return { ok: false };
    return { ok: true, text: fs.readFileSync(r.filePaths[0], 'utf8'), path: r.filePaths[0] };
  });

  ipcMain.handle('file:csv', async (_e, defaultName, text) => {
    const r = await dialog.showSaveDialog(win, {
      title: 'Save for Excel',
      defaultPath: path.join(app.getPath('documents'), defaultName),
      filters: [{ name: 'CSV (opens in Excel)', extensions: ['csv'] }]
    });
    if (r.canceled || !r.filePath) return { ok: false };
    fs.writeFileSync(r.filePath, text, 'utf8');
    return { ok: true, path: r.filePath };
  });

  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    dataPath: dataFile,
    platform: process.platform === 'darwin' ? 'macOS' : process.platform === 'win32' ? 'Windows' : process.platform
  }));

  ipcMain.handle('app:openBackups', async () => {
    const err = await shell.openPath(backupDir);
    return { ok: !err, error: err };
  });
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [isMac ? { role: 'close' } : { role: 'quit' }] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 1024, minHeight: 640,
    title: 'Zarai Shop Manager',
    backgroundColor: '#f6f7f9',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // Never open other web pages inside the app.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
}

// Only one copy of the app at a time, so two windows never write the same file.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    initPaths();
    dailyBackup();
    registerIpc();
    buildMenu();
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
