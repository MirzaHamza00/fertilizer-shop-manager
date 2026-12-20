// Zarai Shop Manager - desktop shell (Electron main process).
// Stores all data in one JSON file in the user's app-data folder, with daily backups.
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const DATA_FILE_NAME = 'zarai-data.json';
if (process.env.ZARAI_SELFTEST) app.setPath('userData', path.join(app.getPath('temp'), 'zarai-selftest'));
const KEEP_DAILY = 30;
const KEEP_SAFETY = 10;

let win = null;
let dataDir, dataFile, backupDir;

// Small startup log, so problems on a user's laptop can be diagnosed.
function log(msg) {
  const line = new Date().toISOString() + ' ' + msg;
  console.log(line);
  try {
    const dir = app.getPath('userData');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, 'startup.log'), line + '\n');
  } catch (e) { /* ignore */ }
}
log('starting, electron ' + process.versions.electron + ', ' + process.platform + ' ' + process.arch);
app.on('child-process-gone', (_e, d) => log('child process gone: ' + d.type + ' ' + d.reason + ' ' + (d.exitCode || '')));
process.on('uncaughtException', err => log('ERROR ' + (err && err.stack || err)));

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

// Small settings file for the desktop app (e.g. the folder backups go to).
function prefsFile() { return path.join(app.getPath('userData'), 'prefs.json'); }
function readPrefs() { try { return JSON.parse(fs.readFileSync(prefsFile(), 'utf8')); } catch (e) { return {}; } }
function writePrefs(p) { try { writeAtomic(prefsFile(), JSON.stringify(p, null, 1)); } catch (e) { log('prefs write failed ' + e.message); } }
function backupFolder() { const f = readPrefs().backupFolder; return f && fs.existsSync(f) ? f : ''; }
const XLSX_FILTER = [{ name: 'Excel workbook', extensions: ['xlsx'] }];

function registerIpc() {
  // Save an Excel file. Backups go straight to the remembered folder (e.g. Google Drive) once one is chosen.
  ipcMain.handle('file:saveBinary', async (_e, name, bytes, opts) => {
    opts = opts || {};
    const buf = Buffer.from(bytes);
    const folder = opts.backup ? backupFolder() : '';
    if (folder) {
      const target = path.join(folder, name);
      fs.writeFileSync(target, buf);
      return { ok: true, path: target, auto: true };
    }
    const r = await dialog.showSaveDialog(win, {
      title: opts.backup ? 'Save backup — choose your Google Drive folder' : 'Save Excel file',
      defaultPath: path.join(readPrefs().lastFolder || app.getPath('documents'), name),
      filters: XLSX_FILTER
    });
    if (r.canceled || !r.filePath) return { ok: false };
    fs.writeFileSync(r.filePath, buf);
    const p = readPrefs(); p.lastFolder = path.dirname(r.filePath);
    if (opts.backup) p.backupFolder = path.dirname(r.filePath);
    writePrefs(p);
    return { ok: true, path: r.filePath };
  });

  ipcMain.handle('file:open', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Choose a backup file',
      defaultPath: backupFolder() || readPrefs().lastFolder || app.getPath('documents'),
      properties: ['openFile'],
      filters: [{ name: 'Zarai backup', extensions: ['xlsx', 'json'] }]
    });
    if (r.canceled || !r.filePaths.length) return { ok: false };
    const buf = fs.readFileSync(r.filePaths[0]);
    return { ok: true, bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.length), path: r.filePaths[0] };
  });

  ipcMain.handle('backup:folder', async (_e, action) => {
    const p = readPrefs();
    if (action === 'choose') {
      const r = await dialog.showOpenDialog(win, { title: 'Choose the folder for daily backups (e.g. Google Drive)', defaultPath: backupFolder() || app.getPath('home'), properties: ['openDirectory', 'createDirectory'] });
      if (!r.canceled && r.filePaths.length) { p.backupFolder = r.filePaths[0]; writePrefs(p); }
    } else if (action === 'clear') { delete p.backupFolder; writePrefs(p); }
    else if (action === 'open' && backupFolder()) { await shell.openPath(backupFolder()); }
    return { folder: backupFolder() };
  });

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
  log('window created');
  win.webContents.on('did-finish-load', () => log('screen loaded'));
  win.webContents.on('render-process-gone', (_e, d) => log('screen crashed: ' + d.reason));
  win.webContents.on('console-message', (e, level, message) => {
    const lv = typeof level === 'number' ? level : e.level;
    const msg = message || e.message;
    if (lv === 3 || lv === 'error') log('screen error: ' + msg);
  });
  if (process.env.ZARAI_SELFTEST) {
    setTimeout(() => { log('SELFTEST TIMEOUT'); app.exit(2); }, 45000);
    win.webContents.once('did-finish-load', async () => {
      try {
        // Wait up to 15 s for the app to draw its menu and first screen.
        let ok = false;
        for (let i = 0; i < 30 && !ok; i++) {
          ok = await win.webContents.executeJavaScript('!!(window.ZaraiApp && window.api && document.querySelector("#nav a") && document.querySelector("#view .page"))');
          if (!ok) await new Promise(r => setTimeout(r, 500));
        }
        log(ok ? 'SELFTEST OK' : 'SELFTEST FAIL: screens did not start');
        app.exit(ok ? 0 : 3);
      } catch (e) { log('SELFTEST FAIL ' + e.message); app.exit(4); }
    });
  }
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // Never open other web pages inside the app.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
}

// Only one copy of the app at a time, so two windows never write the same file.
if (!app.requestSingleInstanceLock()) {
  log('another copy is already running; this copy will close');
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  log('waiting for ready');
  app.whenReady().then(() => {
    log('ready');
    initPaths();
    dailyBackup();
    registerIpc();
    buildMenu();
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
