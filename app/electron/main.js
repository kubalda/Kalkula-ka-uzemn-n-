'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const updater = require('./updater');

let win;
let current = null;      // načtená verze {dir, version, updated}
let readyTimer = null;
let readyOk = false;

function loadBundle(bundle) {
  current = bundle;
  readyOk = false;
  clearTimeout(readyTimer);
  if (bundle.updated) {
    // pojistka: nová verze musí do 20 s potvrdit start, jinak návrat k vestavěné
    readyTimer = setTimeout(() => {
      if (readyOk) return;
      updater.markFailed(bundle.version);
      loadBundle(updater.activeBundle());
    }, updater.READY_TIMEOUT_MS);
  }
  win.loadFile(path.join(bundle.dir, 'index.html'));
}

async function checkForUpdates() {
  try {
    const info = await updater.check(current.version);
    if (info.status !== 'none' && win && !win.isDestroyed()) win.webContents.send('update-info', info);
  } catch (e) { /* offline / GitHub nedostupný – běží stávající verze */ }
}

ipcMain.on('app-ready', () => {
  readyOk = true;
  clearTimeout(readyTimer);
  if (current && current.updated) updater.markGood(current.version);
  const last = updater.takeLastResult();
  if (last && win) win.webContents.send('update-info', last);
  if (!checkForUpdates.started) { checkForUpdates.started = true; checkForUpdates(); }
});
ipcMain.on('apply-update', () => loadBundle(updater.activeBundle()));

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 900, minWidth: 420, minHeight: 500,
    backgroundColor: '#0d1117',
    title: 'Kalkulačka uzemnění',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false
    }
  });
  win.on('page-title-updated', (e) => e.preventDefault()); // název okna = název aplikace
  win.webContents.on('render-process-gone', () => {
    if (current && current.updated && !readyOk) { updater.markFailed(current.version); loadBundle(updater.activeBundle()); }
  });
  loadBundle(updater.activeBundle());
  // Žádná navigace mimo aplikaci; odkazy http(s) do výchozího prohlížeče.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) e.preventDefault(); });
}

ipcMain.handle('save-pdf', async (_e, name) => {
  const def = path.join(app.getPath('documents'), String(name || 'Uzemneni.pdf').replace(/[\\/:*?"<>|]/g, '_'));
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Uložit protokol jako PDF', defaultPath: def,
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  });
  if (canceled || !filePath) return { saved: false };
  const pdf = await win.webContents.printToPDF({
    pageSize: 'A4', printBackground: true, preferCSSPageSize: true
  });
  fs.writeFileSync(filePath, pdf);
  shell.openPath(filePath); // otevře PDF ve výchozím prohlížeči PDF (odtud lze tisknout)
  return { saved: true, filePath };
});

const menu = Menu.buildFromTemplate([
  { label: 'Soubor', submenu: [
    { label: 'Tisk…', accelerator: 'CmdOrCtrl+P', click: () => win && win.webContents.print({ printBackground: true }) },
    { type: 'separator' },
    { role: 'quit', label: 'Konec' }
  ] },
  { label: 'Úpravy', submenu: [
    { role: 'undo', label: 'Zpět' }, { role: 'redo', label: 'Znovu' }, { type: 'separator' },
    { role: 'cut', label: 'Vyjmout' }, { role: 'copy', label: 'Kopírovat' }, { role: 'paste', label: 'Vložit' },
    { role: 'selectAll', label: 'Vybrat vše' }
  ] },
  { label: 'Zobrazení', submenu: [
    { role: 'reload', label: 'Obnovit' },
    { role: 'zoomIn', label: 'Přiblížit' }, { role: 'zoomOut', label: 'Oddálit' }, { role: 'resetZoom', label: 'Původní velikost' },
    { type: 'separator' }, { role: 'togglefullscreen', label: 'Celá obrazovka' },
    { role: 'toggleDevTools', label: 'Vývojářské nástroje' }
  ] }
]);

app.whenReady().then(() => {
  Menu.setApplicationMenu(menu);
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
