// Mac shell for Stem Decks. It serves the bundled page from its own private address and blocks all network access except
// lyrics searches at lrclib.net, which send only the song's title and artist.
const {app, BrowserWindow, Menu, dialog, net, powerSaveBlocker, protocol, screen, session} = require('electron');
const path = require('path'), {pathToFileURL} = require('url');

const HOME = 'stemdecks://app/';
const FILES = {
  '/': 'index.html',
  '/pack/scnet.onnx': 'pack/scnet.onnx',
  '/pack/ort.wasm': 'pack/ort.wasm',
};
const ALLOWED = new Set(['media', 'midi', 'speaker-selection', 'screen-wake-lock', 'persistent-storage', 'fileSystem', 'fullscreen']);

protocol.registerSchemesAsPrivileged([{scheme: 'stemdecks', privileges: {standard: true, secure: true, supportFetchAPI: true, stream: true}}]);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let win;
function open() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1240, minHeight: 780, backgroundColor: '#17191a', title: 'Stem Decks',
    webPreferences: {backgroundThrottling: false, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false},
  });
  // The singers' lyrics screen: fills the TV or projector if one is plugged in.
  win.webContents.setWindowOpenHandler(({frameName}) => {
    if (frameName !== 'lyrics') return {action: 'deny'};
    const here = screen.getDisplayMatching(win.getBounds()).id, tv = screen.getAllDisplays().find(d => d.id !== here);
    return {action: 'allow', overrideBrowserWindowOptions: {title: 'Lyrics', backgroundColor: '#0c0d0e', autoHideMenuBar: true, ...(tv ? {...tv.bounds, fullscreen: true} : {width: 1280, height: 720})}};
  });
  win.webContents.on('will-navigate', e => { if (e.url !== HOME) e.preventDefault(); });
  // The page objects to closing while a deck is playing, a song is splitting or a mix is recording.
  win.webContents.on('will-prevent-unload', e => {
    const r = dialog.showMessageBoxSync(win, {
      type: 'question', message: 'Close Stem Decks?', buttons: ['Keep playing', 'Close'], defaultId: 0, cancelId: 0,
      detail: 'Music is playing, a song is being split or a mix is being recorded. Closing stops it.',
    });
    if (r === 1) e.preventDefault();
  });
  win.webContents.on('render-process-gone', () => win.reload());
  win.on('closed', () => { win = null; BrowserWindow.getAllWindows().forEach(w => w.destroy()); });
  win.loadURL(HOME);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    protocol.handle('stemdecks', req => {
      const f = FILES[new URL(req.url).pathname];
      return f ? net.fetch(pathToFileURL(path.join(__dirname, f)).href) : new Response('', {status: 404});
    });
    const s = session.defaultSession;
    s.webRequest.onBeforeRequest({urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*']}, (d, done) => done({cancel: !d.url.startsWith('https://lrclib.net/api/')}));
    s.setPermissionCheckHandler((_, p) => ALLOWED.has(p));
    s.setPermissionRequestHandler((_, p, done) => done(ALLOWED.has(p) && p !== 'media'));
    powerSaveBlocker.start('prevent-display-sleep');
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      {role: 'appMenu'}, {role: 'editMenu'},
      {label: 'View', submenu: [{role: 'togglefullscreen'}, {role: 'resetZoom'}, {role: 'zoomIn'}, {role: 'zoomOut'}]},
      {label: 'Window', submenu: [{role: 'minimize'}, {role: 'zoom'}, {role: 'close'}]},
    ]));
    open();
    app.on('activate', () => { if (!win) open(); });
  });
  app.on('window-all-closed', () => app.quit());
}
