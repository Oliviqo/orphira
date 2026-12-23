const { app, powerMonitor } = require('electron');
const {
 APP_ID
} = require('./app-identity');

// Отключение внутреннего сервиса автозаполнения Chromium для предотвращения варнингов в DevTools
app.commandLine.appendSwitch('disable-features', 'Autofill');

if (process.platform === 'win32') {
 app.setAppUserModelId(APP_ID);
}
const { registerMediaProtocol, setupMediaHandler } = require('./protocol');
const { createWindow, getMainWindow, setupThumbarButtons } = require('./window');
const { createTray } = require('./tray');
const { initFolderWatcher } = require('./watcher');
const { setupIpcHandlers } = require('./ipc-handlers');
const { initSync } = require('./sync');
const updateEngine =
 require('./update-engine');
const {
 initShuffleDiagnostics
} = require('./shuffle-diagnostics');
const listeningStatistics = require('./listening-statistics');
const lastFmService = require('./lastfm-service');
// 1. Регистрация кастомного протокола media:// ДО готовности app
registerMediaProtocol();
require('./debug-engine');
// 2. Блокировка повторного запуска приложения (Single Instance Lock)
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
 app.quit();
 process.exit(0);
}
global.isQuiting = false;
// 3. Главный цикл инициализации Electron
app.whenReady().then(() => {
 try {
  listeningStatistics.start();
  lastFmService.start();
 } catch (error) {
  console.error('[Main Startup] Listening statistics initialization failed:', error);
 }
 try {
  setupMediaHandler();
 } catch (error) {
  console.error(
   '[Main Startup] Media protocol handler failed:',
   error
  );
 }

 createWindow();

 let startScan = null;

 try {
  const ipc =
   setupIpcHandlers(
    getMainWindow,
    initFolderWatcher,
    setupThumbarButtons
   );

  startScan =
   ipc?.startScan || null;
 } catch (error) {
  console.error(
   '[Main Startup] IPC initialization failed:',
   error
  );
 }

 try {
  createTray(
   getMainWindow
  );
 } catch (error) {
  console.error(
   '[Main Startup] Tray initialization failed:',
   error
  );
 }

 try {
  initSync();
 } catch (error) {
  console.error(
   '[Main Startup] Sync initialization failed:',
   error
  );
 }

 try {
  initShuffleDiagnostics();
 } catch (error) {
  console.error(
   '[Main Startup] Shuffle diagnostics initialization failed:',
   error
  );
 }

 try {
  updateEngine.init(
   getMainWindow
  );
 } catch (error) {
  console.error(
   '[Main Startup] Update engine initialization failed:',
   error
  );
 }

 if (
  typeof startScan ===
  'function'
 ) {
  setTimeout(() => {
   try {
    initFolderWatcher(
     startScan,
     getMainWindow
    );
   } catch (error) {
    console.error(
     '[Main Startup] Folder watcher initialization failed:',
     error
    );
   }
  }, 1500);
 }

 // Перед сном Renderer фиксирует позицию и временно останавливает воспроизведение.
 powerMonitor.on('suspend', () => {
 const win = getMainWindow();
 if (win && !win.isDestroyed()) {
 win.webContents.send(
 'power-suspend'
 );
 }
 });

 // После пробуждения сохраняем существующий Renderer и отдельно восстанавливаем аудиосистему.
 powerMonitor.on('resume', () => {
 const win = getMainWindow();
 if (win && !win.isDestroyed()) {
 setTimeout(() => {
 if (
 win &&
 !win.isDestroyed() &&
 !win.webContents.isDestroyed()
 ) {
 win.webContents.send(
 'power-resume'
 );
 }
 }, 1000);
 }
 });
}).catch(error => {
 console.error(
  '[Main Startup] Electron initialization failed:',
  error
 );
});
// Обработка повторного запуска с передачей файла
app.on('second-instance', (event, commandLine) => {
 const mainWindow = getMainWindow();
 if (mainWindow) {
 if (mainWindow.isMinimized()) mainWindow.restore();
 mainWindow.show();
 mainWindow.focus();
 const filePath = commandLine.find(arg => /\.(mp3|flac|wav|ogg|m4a|aac|opus)$/i.test(arg));
 if (filePath) {
 mainWindow.webContents.send('open-external-file', filePath);
 }
 }
});
app.on('before-quit', () => {
 try { listeningStatistics.stop(); lastFmService.stop(); } catch (error) { console.error('[Statistics] Shutdown flush failed:', error); }
});
app.on('window-all-closed', () => {
 if (process.platform !== 'darwin') app.quit();
});