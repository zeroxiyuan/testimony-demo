const { app, BrowserWindow, Menu, shell, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

app.setAppUserModelId('com.testimony.demo');

function recordPath() {
  const dir = process.env.PORTABLE_EXECUTABLE_DIR || app.getPath('userData');
  return path.join(dir, '证词试玩记录.json');
}

function registerWindow() {
  ipcMain.on('v2win:min', (event) => BrowserWindow.fromWebContents(event.sender)?.minimize());
  ipcMain.on('v2win:max', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    win.isMaximized() ? win.unmaximize() : win.maximize();
  });
  ipcMain.on('v2win:close', (event) => BrowserWindow.fromWebContents(event.sender)?.close());
}

function registerRecord() {
  ipcMain.handle('v2:load', () => {
    try { return JSON.parse(fs.readFileSync(recordPath(), 'utf8')); } catch { return null; }
  });
  ipcMain.handle('v2:save', (_event, record) => {
    try {
      fs.writeFileSync(recordPath(), JSON.stringify(record, null, 2), 'utf8');
      return { ok: true, path: recordPath() };
    } catch (error) {
      return { ok: false, error: String(error && error.message ? error.message : error) };
    }
  });
  ipcMain.on('v2:save-sync', (event, record) => {
    try {
      fs.writeFileSync(recordPath(), JSON.stringify(record, null, 2), 'utf8');
      event.returnValue = { ok: true, path: recordPath() };
    } catch (error) {
      event.returnValue = { ok: false, error: String(error && error.message ? error.message : error) };
    }
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 1000,
    minWidth: 960,
    minHeight: 640,
    title: '证词 · 试玩版（前两天）',
    backgroundColor: '#15100c',
    show: false,
    frame: false,
    titleBarStyle: 'hidden',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  Menu.setApplicationMenu(null);
  win.setMenuBarVisibility(false);
  const query = { demo: '1' };
  if (process.argv.includes('--test')) query.test = '1';
  win.loadFile(path.join(__dirname, '..', 'dist-v2', 'index.html'), { query });
  win.once('ready-to-show', () => win.show());
  const background = (hidden) => {
    if (!win.isDestroyed()) win.webContents.send('v2:background', hidden);
  };
  win.on('minimize', () => background(true));
  win.on('restore', () => background(false));
  win.on('hide', () => background(true));
  win.on('show', () => background(false));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  registerRecord();
  registerWindow();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
