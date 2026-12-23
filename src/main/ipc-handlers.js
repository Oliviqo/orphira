const { ipcMain, dialog, shell, net, app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const { fork } = require('child_process');
const storage = require('./storage');
const pluginManager = require('./plugin-manager');
const listeningStatistics = require('./listening-statistics');
const lastFmService = require('./lastfm-service');
const { normalizeTrackPath } = require('./track-identity');

const {
 getPublicIdentity
} = require('./app-identity');

const log = require('electron-log');
let scanWorker = null;

function setupIpcHandlers(getMainWindow, initFolderWatcherFn, setupThumbarFn) {
 function startScan(paths) {
 if (scanWorker) {
 scanWorker.kill();
 scanWorker = null;
 }
 scanWorker = fork(path.join(__dirname, 'worker.js'));
 scanWorker.send({ type: 'START_SCAN', payload: { paths, coversPath: storage.getCoversPath() } });
 scanWorker.on('message', (msg) => {
 const mainWindow = getMainWindow();
 if (msg.type === 'PROGRESS') {
 if (mainWindow && !mainWindow.isDestroyed()) {
 mainWindow.webContents.send('scan-progress', msg.payload);
 }
 } else if (msg.type === 'COMPLETE') {
 const updatedLib = storage.mergeLibraryTracks(msg.payload);
 if (mainWindow && !mainWindow.isDestroyed()) {
 mainWindow.webContents.send('scan-complete', updatedLib);
 }
 scanWorker.kill();
 scanWorker = null;
 }
 });
 }

 // A renderer may request deletion only for a file already indexed in the
 // user's library. Resolve symlinks and ensure the final target remains within
 // one of the configured library roots before sending it to the OS Recycle Bin.
 function resolveLibraryFileForTrash(filePath, library = storage.getLibrary()) {
  if (typeof filePath !== 'string' || !path.isAbsolute(filePath)) return null;
  const normalized = normalizeTrackPath(filePath);
  const record = (Array.isArray(library) ? library : []).find(track =>
   track?.path && normalizeTrackPath(track.path) === normalized
  );
  if (!record) return null;

  try {
   const requestedRealPath = fs.realpathSync(filePath);
   const recordRealPath = fs.realpathSync(record.path);
   if (normalizeTrackPath(requestedRealPath) !== normalizeTrackPath(recordRealPath)) return null;
   if (!fs.statSync(requestedRealPath).isFile()) return null;

   const configuredRoots = storage.getConfig()?.libraryPaths;
   const roots = (Array.isArray(configuredRoots) ? configuredRoots : [])
    .filter(root => typeof root === 'string' && root.trim())
    .map(root => {
     try { return fs.realpathSync(root); } catch (_) { return null; }
    })
    .filter(Boolean);

   if (roots.length) {
    const insideRoot = roots.some(root => {
     const relative = path.relative(root, requestedRealPath);
     return relative !== '' && relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
    });
    if (!insideRoot) return null;
   }
   return requestedRealPath;
  } catch (_) {
   return null;
  }
 }

  ipcMain.handle('system:sleep', async () => {
 const { exec } = require('child_process');
 if (process.platform === 'win32') {
 exec('rundll32.exe powrprof.dll,SetSuspendState 0,1,0');
 } else if (process.platform === 'darwin') {
 exec('pmset sleepnow');
 } else if (process.platform === 'linux') {
 exec('systemctl suspend');
 }
 return true;
 });
 ipcMain.handle('app:quit-app', () => {
  // Bypass the close-to-tray preference for an explicit application quit.
  global.isQuiting = true;
  app.quit();
  return true;
 });
 
 ipcMain.handle('library:export-track-list', async (event, payload = {}) => {
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
   '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
  const escapeMarkdown = value => String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const safeName = String(payload.name || 'ORPHIRA Music List')
   .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
   .replace(/\s+/g, ' ').trim().slice(0, 90) || 'ORPHIRA Music List';
  const rawTracks = Array.isArray(payload.tracks) ? payload.tracks : [];
  const tracks = rawTracks.slice(0, 100000).map(track => ({
   title: String(track?.title || track?.name || 'Unknown track').trim(),
   artist: String(track?.artist || track?.albumArtist || 'Unknown artist').trim(),
   album: String(track?.album || '').trim(),
   albumArtist: String(track?.albumArtist || '').trim(),
   genre: String(track?.genre || track?.genres || '').trim(),
   duration: Number(track?.duration ?? track?.durationSec ?? track?.length ?? 0),
   year: String(track?.year || '').trim(),
   trackNumber: String(track?.trackNumber || '').trim(),
   discNumber: String(track?.discNumber || '').trim(),
   bpm: String(track?.bpm || '').trim(),
   format: String(track?.format || '').trim().toUpperCase(),
   bitrate: String(track?.bitrate || '').trim(),
   sampleRate: String(track?.sampleRate || '').trim(),
   fileSize: String(track?.fileSize || '').trim(),
   dateAdded: String(track?.dateAdded || '').trim(),
   path: String(track?.path || '').trim()
  }));
  if (!tracks.length) return { canceled: true, reason: 'empty' };

  const isRussian = String(payload.language || 'en').toLowerCase().startsWith('ru');
  const labels = isRussian ? {
   title: 'Экспорт списка музыки', txt: 'Текстовый документ', md: 'Документ Markdown', pdf: 'Документ PDF',
   csv: 'Таблица CSV', json: 'Данные JSON', html: 'Документ HTML', tracks: 'треков', exported: 'Экспортировано из ORPHIRA'
  } : {
   title: 'Export music list', txt: 'Text document', md: 'Markdown document', pdf: 'PDF document',
   csv: 'CSV spreadsheet', json: 'JSON data', html: 'HTML document', tracks: 'tracks', exported: 'Exported from ORPHIRA'
  };
  const fieldLabels = isRussian ? {
   number: '№', title: 'Название', artist: 'Исполнитель', album: 'Альбом', albumArtist: 'Исполнитель альбома',
   genre: 'Жанр', duration: 'Длительность', year: 'Год', trackNumber: 'Номер трека', discNumber: 'Номер диска',
   bpm: 'BPM', format: 'Формат', bitrate: 'Битрейт', sampleRate: 'Частота дискретизации', fileSize: 'Размер файла',
   dateAdded: 'Дата добавления', path: 'Путь к файлу'
  } : {
   number: '#', title: 'Title', artist: 'Artist', album: 'Album', albumArtist: 'Album artist', genre: 'Genre',
   duration: 'Duration', year: 'Year', trackNumber: 'Track number', discNumber: 'Disc number', bpm: 'BPM',
   format: 'Format', bitrate: 'Bitrate', sampleRate: 'Sample rate', fileSize: 'File size', dateAdded: 'Date added', path: 'File path'
  };
  const allowedFields = ['number','title','artist','album','albumArtist','genre','duration','year','trackNumber','discNumber','bpm','format','bitrate','sampleRate','fileSize','dateAdded','path'];
  const requestedFields = Array.isArray(payload.fields) ? payload.fields.filter(field => allowedFields.includes(field)) : [];
  const fields = [...new Set(requestedFields.length ? requestedFields : ['number','title','artist','album','duration'])];
  const formats = ['txt', 'md', 'pdf', 'csv', 'json', 'html'];
  const requestedFormat = formats.includes(String(payload.format || '').toLowerCase()) ? String(payload.format).toLowerCase() : 'txt';
  const orderedFormats = [requestedFormat, ...formats.filter(format => format !== requestedFormat)];
  const options = {
   title: labels.title,
   defaultPath: path.join(app.getPath('documents'), `${safeName}.${requestedFormat}`),
   filters: orderedFormats.map(format => ({ name: labels[format], extensions: [format] }))
  };
  const owner = getMainWindow();
  const dialogResult = owner && !owner.isDestroyed()
   ? await dialog.showSaveDialog(owner, options)
   : await dialog.showSaveDialog(options);
  if (dialogResult.canceled || !dialogResult.filePath) return { canceled: true };

  const selectedExtension = path.extname(dialogResult.filePath).replace(/^\./, '').toLowerCase();
  const filterFormat = orderedFormats[dialogResult.filterIndex] || requestedFormat;
  const format = formats.includes(selectedExtension) && !(selectedExtension === requestedFormat && filterFormat !== requestedFormat)
   ? selectedExtension : filterFormat;
  const baseName = path.basename(dialogResult.filePath, path.extname(dialogResult.filePath));
  const destination = path.join(path.dirname(dialogResult.filePath), `${baseName}.${format}`);
  const durationText = seconds => {
   const total = Math.max(0, Math.floor(Number(seconds) || 0));
   return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  };
  const rows = tracks.map((track, index) => {
   const row = { ...track, number: index + 1, duration: durationText(track.duration) };
   return Object.fromEntries(fields.map(field => [field, row[field] ?? '']));
  });
  const csvCell = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const htmlRows = rows.map(row => `<tr>${fields.map(field => `<td>${escapeHtml(row[field])}</td>`).join('')}</tr>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(safeName)}</title><style>
   @page{size:A4;margin:16mm}*{box-sizing:border-box}body{font:10pt/1.45 Arial,sans-serif;color:#20232b}h1{font-size:22pt;margin:0 0 5mm}p{color:#697080;font-size:9pt;margin:0 0 7mm}table{width:100%;border-collapse:collapse;font-size:8pt}th{background:#eceef3;text-align:left}th,td{padding:5px 6px;border-bottom:1px solid #dfe2e8;vertical-align:top;overflow-wrap:anywhere}tr{break-inside:avoid}
   </style></head><body><h1>${escapeHtml(safeName)}</h1><p>${rows.length} ${escapeHtml(labels.tracks)} · ${escapeHtml(labels.exported)}</p><table><thead><tr>${fields.map(field => `<th>${escapeHtml(fieldLabels[field])}</th>`).join('')}</tr></thead><tbody>${htmlRows}</tbody></table></body></html>`;

  let content = '';
  if (format === 'txt') {
   content = `${safeName}\n${'='.repeat(Math.min(72, safeName.length))}\n\n${rows.length} ${labels.tracks}\n\n` + rows.map(row => fields.map(field => `${fieldLabels[field]}: ${row[field] ?? ''}`).join(' | ')).join('\n');
  } else if (format === 'md') {
   content = `# ${safeName}\n\n${rows.length} ${labels.tracks}\n\n| ${fields.map(field => escapeMarkdown(fieldLabels[field])).join(' | ')} |\n| ${fields.map(() => '---').join(' | ')} |\n` + rows.map(row => `| ${fields.map(field => escapeMarkdown(row[field])).join(' | ')} |`).join('\n');
  } else if (format === 'csv') {
   content = `\uFEFF${fields.map(field => csvCell(fieldLabels[field])).join(',')}\r\n` + rows.map(row => fields.map(field => csvCell(row[field])).join(',')).join('\r\n');
  } else if (format === 'json') {
   content = JSON.stringify({ name: safeName, exportedAt: new Date().toISOString(), fields, tracks: rows }, null, 2);
  } else if (format === 'html') {
   content = html;
  } else if (format === 'pdf') {
   let pdfWindow = null;
   try {
    pdfWindow = new BrowserWindow({ show: false, width: 1100, height: 1500, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
    await pdfWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const pdf = await pdfWindow.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { top: 0.55, bottom: 0.55, left: 0.55, right: 0.55 } });
    await fs.promises.writeFile(destination, pdf);
   } finally {
    if (pdfWindow && !pdfWindow.isDestroyed()) pdfWindow.destroy();
   }
   return { canceled: false, filePath: destination, format, count: rows.length, fields };
  }
  await fs.promises.writeFile(destination, content, 'utf8');
  return { canceled: false, filePath: destination, format, count: rows.length, fields };
 });

 ipcMain.handle('window-cmd', (event, cmd) => {
 const mainWindow = getMainWindow();
 if (!mainWindow) return;
    if (cmd === 'minimize') mainWindow.minimize();
 if (cmd === 'maximize') mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
 if (cmd === 'close') mainWindow.close();
 if (cmd === 'toggle-fullscreen') mainWindow.setFullScreen(!mainWindow.isFullScreen());
 });
    ipcMain.handle('toggle-miniplayer', (event, isMini) => {
        const config = storage.getConfig();
        config.lastState = config.lastState || {};
        config.lastState.isMiniPlayer = isMini;
        storage.saveConfig(config);
        return true;
    });
    ipcMain.handle('expand-miniplayer', (event, isExpanded) => {
        return true;
    });
    ipcMain.handle('window-set-title', (event, title) => {
        const mainWindow = getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
 mainWindow.setTitle(
 title ||
 require('./app-identity').APP_NAME
 );
        }
    });
    ipcMain.handle('dialog-select-folder', async () => {
        const mainWindow = getMainWindow();
        const result = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'] });
        return result.canceled ? null : result.filePaths[0];
    });
    ipcMain.handle('os-validate-paths', async (event, paths) => {
        if (!Array.isArray(paths)) return [];
        const SUPPORTED_EXTENSIONS = /\.(mp3|flac|wav|ogg|m4a|aac|opus|m3u|m3u8)$/i;
        return paths.filter(p => {
            try {
                if (!p || typeof p !== 'string' || !fs.existsSync(p)) return false;
                const stat = fs.statSync(p);
                if (stat.isDirectory()) return true;
                return SUPPORTED_EXTENSIONS.test(p);
            } catch (e) {
                return false;
            }
        });
    });
ipcMain.handle('db-get-config', () => storage.getConfig());
ipcMain.handle('app:get-version', () => app.getVersion());



 ipcMain.handle('app:get-user-data-path', () => {
  return app.getPath('userData');
 });

 ipcMain.handle('app:open-user-data-folder', async () => {
  const userDataPath = app.getPath('userData');

  try {
   if (!fs.existsSync(userDataPath)) {
    fs.mkdirSync(userDataPath, {
     recursive: true
    });
   }

   const errorMessage =
    await shell.openPath(userDataPath);

   if (errorMessage) {
    log.error(
     `[IPC] Не удалось открыть папку данных Orphira: ${errorMessage}`
    );
    return false;
   }

   return true;
  } catch (error) {
   log.error(
    '[IPC] Не удалось открыть папку данных Orphira:',
    error
   );
   return false;
  }
 });

ipcMain.handle('app:get-identity', () => getPublicIdentity()); ipcMain.handle('batch:get-stats', (event, trackIds) => {
 const storageControl = require('./storage-control');
 return storageControl.getStorageStats(trackIds);
 });
 ipcMain.handle('batch:start-covers', async (event, mode, trackIds) => {
 const storageControl = require('./storage-control');
 const mainWindow = getMainWindow();
 const result = await storageControl.processBatchCovers(mode, trackIds, (progress) => {
 if (mainWindow && !mainWindow.isDestroyed()) {
 mainWindow.webContents.send('batch:progress', { type: 'covers', ...progress });
 }
 });
 if (mainWindow && !mainWindow.isDestroyed()) {
 mainWindow.webContents.send(
 'library-data-updated',
 result.updatedLibrary
 ); }
 return result;
 });
 ipcMain.handle('batch:start-metadata', async (event, trackIds) => {
 const storageControl = require('./storage-control');
 const mainWindow = getMainWindow();
 const result = await storageControl.processBatchMetadata(trackIds, (progress) => {
 if (mainWindow && !mainWindow.isDestroyed()) {
 mainWindow.webContents.send('batch:progress', { type: 'metadata', ...progress });
 }
 });
 if (mainWindow && !mainWindow.isDestroyed()) {
 mainWindow.webContents.send(
 'library-data-updated',
 result.updatedLibrary
 ); }
 return result;
 });

 ipcMain.handle(
 'artist-info:get',
 async (
 event,
 artist,
 language
 ) => {
 const artistInfoEngine =
 require('./artist-info-engine');

 return await artistInfoEngine
 .getArtistInfo(
 artist,
 language
 );
 }
 );

 // Local listening statistics: data stays in the user's app data directory.
 ipcMain.handle('stats:track-started', (event, payload) => listeningStatistics.trackStarted(payload));
 ipcMain.handle('stats:add-listening', (event, payload) => listeningStatistics.addListening(payload));
 ipcMain.handle('stats:finish-track', (event, payload) => listeningStatistics.finishTrack(payload));
 ipcMain.handle('stats:get-summary', (event, options) => listeningStatistics.getSummary(options || {}));
 ipcMain.handle('stats:get-entity-details', (event, options) => listeningStatistics.getEntityDetails(options || {}));

 ipcMain.handle('stats:get-storage-info', () => listeningStatistics.getStorageInfo());
 ipcMain.handle('stats:get-backup-info', () => listeningStatistics.getBackupInfo());
 ipcMain.handle('stats:open-backup-folder', async () => {
  try {
   const backupDirectory = path.join(app.getPath('userData'), 'statistics-backups');
   fs.mkdirSync(backupDirectory, { recursive: true });
   const error = await shell.openPath(backupDirectory);
   return error ? { ok: false, error } : { ok: true };
  } catch (error) {
   log.warn('[IPC] Could not open statistics backup directory:', error);
   return { ok: false, error: error.message || 'Could not open backup folder.' };
  }
 });
 ipcMain.handle('stats:set-backup-settings', (event, settings) => listeningStatistics.setBackupSettings(settings || {}));
 ipcMain.handle('stats:restore-backup', (event, name) => listeningStatistics.restoreBackup(name));
 ipcMain.handle('stats:export-file', async () => {
  const mainWindow = getMainWindow();
  const result = await dialog.showSaveDialog(mainWindow, {
   title: 'Export Orphira statistics',
   defaultPath: `Orphira-Statistics-${new Date().toISOString().slice(0, 10)}.json`,
   filters: [{ name: 'Orphira statistics backup', extensions: ['json'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  return listeningStatistics.exportToFile(result.filePath);
 });
 ipcMain.handle('stats:import-file', async () => {
  const mainWindow = getMainWindow();
  const result = await dialog.showOpenDialog(mainWindow, {
   title: 'Import Orphira statistics',
   properties: ['openFile'],
   filters: [{ name: 'Orphira statistics backup', extensions: ['json'] }]
  });
  if (result.canceled || !result.filePaths?.[0]) return { canceled: true };
  return listeningStatistics.importFromFile(result.filePaths[0]);
 });
 ipcMain.handle('stats:clear', () => listeningStatistics.clear());

 // Last.fm credentials are encrypted with Electron safeStorage in the Main process.
 ipcMain.handle('lastfm:status', () => lastFmService.getStatus());
 ipcMain.handle('lastfm:begin-auth', (event, credentials) => lastFmService.beginAuth(credentials));
 ipcMain.handle('lastfm:complete-auth', () => lastFmService.completeAuth());
 ipcMain.handle('lastfm:set-enabled', (event, enabled) => lastFmService.setEnabled(enabled));
 ipcMain.handle('lastfm:disconnect', () => lastFmService.disconnect());
 ipcMain.handle('lastfm:now-playing', (event, track) => lastFmService.updateNowPlaying(track));
 ipcMain.handle('lastfm:scrobble', (event, track) => lastFmService.scrobble(track));
 ipcMain.handle('lastfm:artist-info', (event, payload) => lastFmService.artistInfo(payload));
 ipcMain.handle('lastfm:similar-track', (event, payload) => lastFmService.similarTrack(payload));
 ipcMain.handle('lastfm:similar-artist', (event, payload) => lastFmService.similarArtist(payload));
 ipcMain.handle('lastfm:retry-pending', () => lastFmService.retryPending());

  ipcMain.handle(
 'artist-artwork:get-all',
 () => {
 const artistArtworkEngine =
 require('./artist-artwork-engine');

 return artistArtworkEngine
 .getAllArtistArtwork();
 }
 );

 ipcMain.handle(
 'artist-artwork:remove',
 (
 event,
 artistKey
 ) => {
 const artistArtworkEngine =
 require('./artist-artwork-engine');

 return artistArtworkEngine
 .removeArtistArtwork(
 artistKey
 );
 }
 );

  ipcMain.handle(
 'artist-artwork:get',
 (
 event,
 artistKey
 ) => {
 const artistArtworkEngine =
 require('./artist-artwork-engine');

 return artistArtworkEngine
 .getArtistArtwork(
 artistKey
 );
 }
 );

  ipcMain.handle(
 'artist-artwork:candidates',
 async (
 event,
 artist
 ) => {
 const artistArtworkEngine =
 require('./artist-artwork-engine');

 return await artistArtworkEngine
 .findArtistArtworkCandidates(
 artist
 );
 }
 );

  ipcMain.handle(
 'artist-artwork:preview',
 async (
 event,
 previewUrl
 ) => {
 const artistArtworkEngine =
 require('./artist-artwork-engine');
 return await artistArtworkEngine
 .fetchArtistArtworkPreview(
 previewUrl
 );
 }
 );

 ipcMain.handle(
 'artist-artwork:select',
 async (
 event,
 artist,
 fileTitle
 ) => {
 const artistArtworkEngine =
 require('./artist-artwork-engine');

 return await artistArtworkEngine
 .saveSelectedArtistArtwork(
 artist,
 fileTitle
 );
 }
 );

 ipcMain.handle(
 'artist-artwork:find',
 async (
 event,
 artist
 ) => {
 const artistArtworkEngine =
 require('./artist-artwork-engine');

 return await artistArtworkEngine
 .findAndSaveArtistArtwork(
 artist
 );
 }
 );

 ipcMain.handle('album:download-cover', async (event, trackIds) => {
 const storageControl = require('./storage-control');
 const mainWindow = getMainWindow();

 const result = await storageControl.downloadCoverForTracks(trackIds);

 if (
  result?.success &&
  mainWindow &&
  !mainWindow.isDestroyed()
 ) {
 mainWindow.webContents.send(
 'library-data-updated',
 result.updatedLibrary
 ); }

 return result;
 });

 ipcMain.handle('batch:get-status', () => {
 const storageControl = require('./storage-control');
 return storageControl.getBatchStatus();
});

 ipcMain.handle('batch:cancel', () => {
 const storageControl = require('./storage-control');
 storageControl.cancelBatch();
 return true;
 });
ipcMain.handle(
 'db:clear-cache-selective',
 async (
  event,
  {
   lyrics,
   covers,
   metadata,
   library,
   folders,
   trackIds
  }
 ) => {
  const lyricsCache =
   require('./lyrics-cache');

  const {
   clearEnrichedMetadata
  } = require('./track-metadata');

  const {
   resolveActiveLyricsPath
  } = require('./track-assets');

  let lib =
   storage.getLibrary() || [];

  let libModified = false;

  const hasTrackFilter =
   Array.isArray(trackIds) &&
   trackIds.length > 0;

  const targetIdSet =
   hasTrackFilter
    ? new Set(trackIds)
    : null;

  const isTarget =
   track =>
    !targetIdSet ||
    targetIdSet.has(track.id);

  if (lyrics) {
   if (hasTrackFilter) {
    const targetTracks =
     lib.filter(isTarget);

    targetTracks.forEach(track => {
     const keysToRemove = [
      track.path,
      `${track.artist}_${track.title}`,
      `${
       track.sourceMetadata?.artist ||
       track.artist ||
       ''
      }_${
       track.sourceMetadata?.title ||
       track.title ||
       ''
      }`,
      track.title,
      track.sourceMetadata?.title
     ]
      .filter(Boolean);

     const uniqueKeys =
      new Set(keysToRemove);

     uniqueKeys.forEach(key => {
      lyricsCache.remove(key);
     });

     if (
      track.downloadedLyricsPath &&
      fs.existsSync(
       track.downloadedLyricsPath
      )
     ) {
      try {
       fs.unlinkSync(
        track.downloadedLyricsPath
       );
      } catch (e) {}
     }

     track.downloadedLyricsPath =
      null;

track.lyricsPath =
      resolveActiveLyricsPath(
       track,
       null
      );

     libModified = true;
    });
   } else {
    lyricsCache.clear();

    lib.forEach(track => {
     track.downloadedLyricsPath =
      null;

track.lyricsPath =
      resolveActiveLyricsPath(
       track,
       null
      );
    });

    libModified = true;
   }
  }

  if (covers) {
   const downloadedPathsToCheck =
    new Set();

   lib.forEach(track => {
    if (!isTarget(track)) {
     return;
    }

    if (
     track.downloadedCoverPath
    ) {
     downloadedPathsToCheck.add(
      track.downloadedCoverPath
     );
    }

    track.downloadedCoverPath =
     null;

    track.coverPath =
     track.embeddedCoverPath ||
     null;

    libModified = true;
   });

   downloadedPathsToCheck.forEach(
    downloadedPath => {
     if (!downloadedPath) {
      return;
     }

     const stillUsed =
      lib.some(track =>
       track.downloadedCoverPath ===
        downloadedPath
      );

     if (stillUsed) {
      return;
     }

     try {
      if (
       fs.existsSync(
        downloadedPath
       )
      ) {
       fs.unlinkSync(
        downloadedPath
       );
      }
     } catch (e) {}
    }
   );
  }

  if (metadata) {
   lib.forEach(track => {
    if (!isTarget(track)) {
     return;
    }

    clearEnrichedMetadata(
     track
    );

    libModified = true;
   });
  }

if (
   library &&
   !hasTrackFilter
  ) {
   const {
    cleanupDownloadedAssets
   } = require('./track-assets');

   lib = [];

   storage.saveLibrary(
    []
   );

   cleanupDownloadedAssets(
    [],
    storage.getCoversPath()
   );

   libModified = false;
  } else if (libModified) {
   storage.saveLibrary(lib);
  }

  if (
   folders &&
   !hasTrackFilter
  ) {
   const config =
    storage.getConfig();

   config.libraryPaths = [];
   config.mainDirectory = null;

   storage.saveConfig(
    config
   );

   if (
    typeof initFolderWatcherFn ===
    'function'
   ) {
    initFolderWatcherFn(
     startScan,
     getMainWindow
    );
   }
  }

  return true;
 }
);

 ipcMain.handle('db-save-config', (event, newConf) => {
  const previousConfig =
   storage.getConfig();
  const previousPaths =
   Array.isArray(
    previousConfig.libraryPaths
   )
    ? previousConfig.libraryPaths
    : [];
  const nextPaths =
   Array.isArray(
    newConf?.libraryPaths
   )
    ? newConf.libraryPaths
    : [];
  const previousMainDirectory =
   previousConfig.mainDirectory ||
   null;
  const nextMainDirectory =
   newConf?.mainDirectory ||
   null;
  const libraryPathsChanged =
   previousPaths.length !==
    nextPaths.length ||
   previousPaths.some(
    (pathValue, index) =>
     pathValue !==
     nextPaths[index]
   ) ||
   previousMainDirectory !==
    nextMainDirectory;

  storage.saveConfig(
   newConf
  );

  if (
   libraryPathsChanged &&
   typeof initFolderWatcherFn ===
    'function'
  ) {
   initFolderWatcherFn(
    startScan,
    getMainWindow
   );
  }
 });
 
 ipcMain.handle('db-get-library', () => storage.getLibrary());
 ipcMain.handle('db-save-library', (event, lib) => storage.saveLibrary(lib));
 ipcMain.handle('db-get-playlists', () => storage.getPlaylists());
 ipcMain.handle('db-save-playlists', (event, pl) => storage.savePlaylists(pl));
  ipcMain.handle('os-open-external', async (event, url) => {
 if (
 !url ||
 typeof url !== 'string'
 ) {
 return false;
 }

 let parsedUrl;

 try {
 parsedUrl =
 new URL(url);
 } catch (error) {
 return false;
 }

 if (
 parsedUrl.protocol !== 'https:' &&
 parsedUrl.protocol !== 'http:'
 ) {
 return false;
 }

 try {
 await shell.openExternal(
 parsedUrl.toString()
 );
 return true;
 } catch (error) {
 log.error(
 `[IPC] Не удалось открыть внешнюю ссылку: ${url}`,
 error
 );
 return false;
 }
 });
  function resolveLibraryDirectoryForOpen(folderPath) {
    if (typeof folderPath !== 'string' || !path.isAbsolute(folderPath)) return null;
    try {
      const requestedRealPath = fs.realpathSync(folderPath);
      if (!fs.statSync(requestedRealPath).isDirectory()) return null;
      const configuredRoots = storage.getConfig()?.libraryPaths;
      const roots = (Array.isArray(configuredRoots) ? configuredRoots : [])
        .filter(root => typeof root === 'string' && root.trim())
        .map(root => { try { return fs.realpathSync(root); } catch (_) { return null; } })
        .filter(Boolean);
      const isInsideRoot = roots.some(root => {
        const relative = path.relative(root, requestedRealPath);
        return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
      });
      return isInsideRoot ? requestedRealPath : null;
    } catch (_) {
      return null;
    }
  }

  ipcMain.handle('os-open-folder', async (event, folderPath) => {
    const safeFolder = resolveLibraryDirectoryForOpen(folderPath);
    if (!safeFolder) return false;
    try {
      const error = await shell.openPath(safeFolder);
      return !error;
    } catch (error) {
      log.warn('[IPC] Could not open library folder in the file manager:', error);
      return false;
    }
  });

  ipcMain.handle('os-show-item', async (event, filePath) => {
    if (Array.isArray(filePath)) {
      const { showItemsInFolder } = require('./os-explorer');
      return await showItemsInFolder(filePath);
    }
    return shell.showItemInFolder(filePath);
  });
  ipcMain.handle('os-show-items', async (event, filePaths) => {
    const { showItemsInFolder } = require('./os-explorer');
    return await showItemsInFolder(filePaths);
  });
 ipcMain.handle('os-trash-item', async (event, filePath) => {
  const safePath = resolveLibraryFileForTrash(filePath);
  if (!safePath) {
   log.warn('[IPC] Rejected a Recycle Bin request for a file outside the indexed music library.');
   return false;
  }
  try {
   await shell.trashItem(safePath);
   return true;
  } catch (e) {
   log.error(`[IPC] Ошибка удаления файла в корзину: ${safePath}`, e);
   return false;
  }
 });
 // =========================================================================
 // РЕЗЕРВ ДЛЯ ПАКЕТНЫХ ОПЕРАЦИЙ (BATCH OPERATIONS RESERVATION)
 // Предназначено для разработчиков: реализация пакетного выделения треков (Shift/Ctrl + Kлик)
 // =========================================================================
 /**
 * [BATCH RESERVATION] Массовое перемещение треков в корзину ОС
 * @param {Array<string>} filePaths - Массив абсолютных путей к файлам для удаления
 * @returns {Promise<{ successCount: number, failedPaths: Array<string> }>}
 *
 * ИНСТРУКЦИЯ ДЛЯ РАЗРАБОТЧИКА:
 * При реализации UI мультивыделения (Shift/Ctrl + click или прямоугольник выделения)
 * вызывайте window.api.os.trashItemBatch(selectedPaths). Метод удаляет файлы пачкой
 * без вызова повторных сканирований библиотеки.
 */
 ipcMain.handle('os-trash-items-batch', async (event, filePaths) => {
  if (!Array.isArray(filePaths) || filePaths.length === 0) {
   return { successCount: 0, failedPaths: [] };
  }
  let library = storage.getLibrary() || [];
  let successCount = 0;
  const failedPaths = [];
  const deletedPaths = new Set();
  for (const filePath of filePaths) {
   const safePath = resolveLibraryFileForTrash(filePath, library);
   if (!safePath) { failedPaths.push(filePath); continue; }
   try {
    await shell.trashItem(safePath);
    successCount++;
    deletedPaths.add(normalizeTrackPath(filePath));
   } catch (e) {
    log.error(`[Batch Delete] Не удалось удалить файл: ${filePath}`, e);
    failedPaths.push(filePath);
   }
  }
  library = library.filter(track => !deletedPaths.has(normalizeTrackPath(track?.path || '')));
  if (deletedPaths.size) storage.saveLibrary(library);
  return { successCount, failedPaths, updatedLibrary: library };
 });
 /**
 * [BATCH RESERVATION] Массовое перемещение файлов треков в другую папку диска
 * @param {Array<{ sourcePath: string, targetDirectory: string }>} moveTasks
 * @returns {Promise<{ movedCount: number, errors: Array<string> }>}
 *
 * ИНСТРУКЦИЯ ДЛЯ РАЗРАБОТЧИКА:
 * Используйте данный метод для функции Drag-and-Drop или кнопки "Переместить выделенные в папку...".
 * Автоматически обновляет пути (path) у перенесенных треков в базе данных library.json.
 */
 ipcMain.handle('os-move-items-batch', async (event, moveTasks) => {
 if (!Array.isArray(moveTasks) || moveTasks.length === 0) {
 return { movedCount: 0, errors: [] };
 }
 let movedCount = 0;
 const errors = [];
 let library = storage.getLibrary() || [];
 let modified = false;
 for (const task of moveTasks) {
 try {
 const { sourcePath, targetDirectory } = task;
 if (fs.existsSync(sourcePath) && fs.existsSync(targetDirectory)) {
 const fileName = path.basename(sourcePath);
 const newPath = path.join(targetDirectory, fileName);
 fs.renameSync(sourcePath, newPath);
 movedCount++;
 // Обновляем путь у трека в БД
 const track = library.find(t => t.path === sourcePath);
 if (track) {
 track.path = newPath;
 modified = true;
 }
 }
 } catch (err) {
 errors.push(`Ошибка перемещения ${task.sourcePath}: ${err.message}`);
 }
 }
 if (modified) {
 storage.saveLibrary(library);
 }
 return { movedCount, errors, updatedLibrary: library };
 });

  ipcMain.handle('search-in-lyrics', async (event, { query, convertedQuery, phoneticQuery, tracks }) => {
    const lyricsCache = require('./lyrics-cache');
    const matchedResults = []; // [{ id, matchedLine, score }]

    const fastLevenshtein = (a, b) => {
      if (a === b) return 0;
      const aLen = a.length, bLen = b.length;
      if (aLen === 0) return bLen;
      if (bLen === 0) return aLen;
      const row = new Array(bLen + 1);
      for (let j = 0; j <= bLen; j++) row[j] = j;
      for (let i = 1; i <= aLen; i++) {
        let prev = i;
        for (let j = 1; j <= bLen; j++) {
          const val = (a[i - 1] === b[j - 1]) ? row[j - 1] : Math.min(row[j - 1], row[j], prev) + 1;
          row[j - 1] = prev;
          prev = val;
        }
        row[bLen] = prev;
      }
      return row[bLen];
    };

    const cleanLrcText = (txt) => {
      if (!txt) return '';
      return txt
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/[\r\n]+/g, ' ')
        .replace(/[^\w\d\sа-яА-ЯёЁ]/gi, ' ')
        .replace(/\s+/g, ' ')
        .toLowerCase()
        .trim();
    };

    const getTokens = (qStr) => {
      if (!qStr) return [];
      return qStr.toLowerCase().replace(/[^\w\d\sа-яА-ЯёЁ]/gi, ' ').split(/\s+/).filter(w => w.length >= 1);
    };

    const calculateWordSim = (qWord, lineWord) => {
      if (qWord === lineWord) return 1.0;
      if (lineWord.length >= 3 && qWord.length >= 3) {
        if (lineWord.startsWith(qWord) || qWord.startsWith(lineWord)) return 0.85;
      }
      const maxLen = Math.max(qWord.length, lineWord.length);
      if (maxLen === 0) return 0;
      const dist = fastLevenshtein(qWord, lineWord);
      if (maxLen <= 2 && dist <= 1) return 0.60;
      return 1.0 - (dist / maxLen);
    };

    const scoreTokensAgainstLine = (tokens, lineWords) => {
      if (tokens.length === 0 || lineWords.length === 0) return 0;
      let matchedCount = 0;
      let totalSimSum = 0;
      for (const t of tokens) {
        let maxWordSim = 0;
        for (const lw of lineWords) {
          const sim = calculateWordSim(t, lw);
          if (sim > maxWordSim) maxWordSim = sim;
        }
        if (maxWordSim >= 0.50) {
          matchedCount++;
          totalSimSum += maxWordSim;
        }
      }
      const matchRatio = matchedCount / tokens.length;
      if (matchRatio >= 0.45 || (tokens.length === 1 && matchedCount === 1)) {
        return (totalSimSum / tokens.length) * matchRatio;
      }
      return 0;
    };

    const qClean = cleanLrcText(query);
    const cClean = cleanLrcText(convertedQuery);
    const pClean = cleanLrcText(phoneticQuery);
    const qTokens = getTokens(query);
    const cTokens = getTokens(convertedQuery);
    const pTokens = getTokens(phoneticQuery);

    if (qTokens.length === 0 && cTokens.length === 0 && pTokens.length === 0) return [];

    for (const t of tracks) {
      if (!t || !t.id || !t.path) continue;
      let content = null;

      if (t.lyricsPath && fs.existsSync(t.lyricsPath)) {
        try { content = fs.readFileSync(t.lyricsPath, 'utf-8'); } catch (e) {}
      }
      if (!content) {
        const keysToTry = [
          t.path,
          `${t.artist}_${t.title}`,
          `${t.originalArtist || t.artist}_${t.originalTitle || t.title}`,
          t.title
        ];
        for (const key of keysToTry) {
          if (!key) continue;
          const cachedText = lyricsCache.get(key);
          if (cachedText) { content = cachedText; break; }
        }
      }

      if (content) {
        const rawLines = content.split(/\r?\n/);
        let bestLine = '';
        let bestLineScore = 0;

        for (const line of rawLines) {
          const lineWithoutTime = line.replace(/\[[^\]]*\]/g, '').trim();
          if (!lineWithoutTime || lineWithoutTime.startsWith('#')) continue;
          const lClean = cleanLrcText(lineWithoutTime);
          if (!lClean) continue;

          // 1. Абсолютный приоритет точного фразового совпадения (Score >= 10.0)
          if ((qClean && lClean.includes(qClean)) ||
              (cClean && cClean !== qClean && lClean.includes(cClean)) ||
              (pClean && pClean !== qClean && lClean.includes(pClean))) {
            bestLine = lineWithoutTime;
            bestLineScore = 10.0 + (qClean ? (qClean.length / Math.max(1, lClean.length)) : 0);
            break;
          }

          // 2. Пословный рейтинг строки
          const lineWords = lClean.split(/\s+/).filter(w => w.length >= 1);
          const scoreQ = scoreTokensAgainstLine(qTokens, lineWords);
          const scoreC = scoreTokensAgainstLine(cTokens, lineWords);
          const scoreP = scoreTokensAgainstLine(pTokens, lineWords);
          const maxScore = Math.max(scoreQ, scoreC, scoreP);

          if (maxScore > bestLineScore && maxScore >= 0.45) {
            bestLineScore = maxScore;
            bestLine = lineWithoutTime;
          }
        }

        if (bestLine && bestLineScore >= 0.45) {
          matchedResults.push({ id: t.id, matchedLine: bestLine, score: bestLineScore });
        }
      }
    }

    // Сортировка результатов поиска по убыванию качества совпадения фразы
    matchedResults.sort((a, b) => b.score - a.score);
    return matchedResults;
  });

  ipcMain.handle(
    'resolve-track-lyrics',
    async (
      event,
      track,
      preferredSource = 'auto'
    ) => {
      if (!track) {
        return null;
      }
      const lyricsCache =
        require('./lyrics-cache');
      const {
        resolveBestLyricsAsset,
        saveEmbeddedLyrics
      } = require('./track-assets');

      // Динамическое извлечение вшитого текста из файла, если он ещё не был сохранён на диск
      if (preferredSource === 'embedded' && !track.embeddedLyricsPath && track.path && fs.existsSync(track.path)) {
        try {
          const mm = await import('music-metadata').then(m => m.parseFile ? m : (m.default || m));
          const parsedMeta = await mm.parseFile(track.path, { skipCovers: true });
          if (parsedMeta?.common?.lyrics) {
            const coversRootPath = storage.getCoversPath();
            track.embeddedLyricsPath = saveEmbeddedLyrics(parsedMeta.common.lyrics, track.path, coversRootPath);
          }
        } catch (readErr) {
          log.error('[Lyrics] Ошибка чтения вшитого текста файла:', readErr);
        }
      }

      const cacheKeys = [
        track.path,
        `${track.artist || ''}_${track.title || ''}`,
        `${
          track.sourceMetadata?.artist ||
          ''
        }_${
          track.sourceMetadata?.title ||
          ''
        }`
      ].filter(Boolean);
      let downloadedLyricsPath =
        null;
      for (const key of cacheKeys) {
        const candidatePath =
          lyricsCache.getPath(key);
        if (
          candidatePath &&
          fs.existsSync(candidatePath)
        ) {
          downloadedLyricsPath =
            candidatePath;
          break;
        }
      }
      const resolved =
        resolveBestLyricsAsset(
          track,
          downloadedLyricsPath,
          preferredSource
        );
      if (!resolved) {
        return null;
      }
      return {
        type:
          resolved.type,
        path:
          resolved.path,
        content:
          resolved.content,
        synced:
          resolved.synced
      };
    }
  );

 ipcMain.handle('read-lyrics', (event, filePath) => {
 try {
 return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf-8') : null;
 } catch (e) {
 return null;
 }
 });
 ipcMain.handle(
 'fetch-online-lyrics',
 async (
 event,
 {
 artist,
 title,
 path: trackPath
 }
 ) => {
 const config =
 storage.getConfig();

 if (
 config.onlineLyricsEnabled !==
 true
 ) {
 return null;
 }

 const lyricsEngine =
 require('./lyrics-engine');

 return await lyricsEngine.fetchLyrics(
 artist,
 title,
 trackPath
 );
 }
 );

 pluginManager.init();

 ipcMain.handle('plugins:list', () => {
 return pluginManager.list();
 });

 ipcMain.handle('plugins:get-enabled', () => {
 return pluginManager.getEnabledDescriptors();
 });

 ipcMain.handle('plugins:get-descriptor', (event, pluginId) => {
 return pluginManager.getDescriptor(pluginId);
 });

 ipcMain.handle('plugins:select-package', async () => {
 const mainWindow = getMainWindow();
 return await pluginManager.selectPackageFile(mainWindow);
 });

 ipcMain.handle('plugins:inspect-url', async (event, url) => {
 return await pluginManager.inspectPackageUrl(url);
 });

 ipcMain.handle('plugins:install-file', (event, filePath) => {
 return pluginManager.installPackageFile(filePath);
 });

 ipcMain.handle('plugins:install-url', async (event, url) => {
 return await pluginManager.installPackageUrl(url);
 });

 ipcMain.handle('plugins:set-enabled', (event, pluginId, enabled) => {
 return pluginManager.setEnabled(pluginId, enabled);
 });

 ipcMain.handle('plugins:uninstall', (event, pluginId, clearData) => {
 return pluginManager.uninstall(pluginId, Boolean(clearData));
 });

 ipcMain.handle(
 'plugins:setting-get',
 (
 event,
 pluginId,
 key
 ) => {
 return pluginManager
 .getSettingData(
 pluginId,
 key
 );
 }
 );

 ipcMain.handle(
 'plugins:setting-set',
 (
 event,
 pluginId,
 key,
 value
 ) => {
 return pluginManager
 .setSettingData(
 pluginId,
 key,
 value
 );
 }
 );

 ipcMain.handle('plugins:data-get', (event, pluginId, key) => {
 return pluginManager.getData(pluginId, key);
 });

 ipcMain.handle('plugins:data-set', (event, pluginId, key, value) => {
 return pluginManager.setData(pluginId, key, value);
 });

 ipcMain.handle('plugins:data-delete', (event, pluginId, key) => {
 return pluginManager.deleteData(pluginId, key);
 });

 ipcMain.handle('plugins:data-clear', (event, pluginId) => {
 return pluginManager.clearData(pluginId);
 });

 ipcMain.handle('plugins:network-fetch', async (event, pluginId, request) => {
 return await pluginManager.networkFetch(pluginId, request);
 });

 ipcMain.on(
 'taskbar:set-progress',
 (event, progress, enabled) => {
 const mainWindow =
 getMainWindow();

 if (
 !mainWindow ||
 mainWindow.isDestroyed()
 ) {
 return;
 }

 if (
 process.platform !== 'win32' ||
 enabled !== true
 ) {
 mainWindow.setProgressBar(-1);
 return;
 }

 const normalized =
 Math.max(
 0,
 Math.min(
 1,
 Number(progress) || 0
 )
 );

 mainWindow.setProgressBar(
 normalized
 );
 }
 );

 ipcMain.on('sync-play-state', (event, isPlaying) => setupThumbarFn(isPlaying));
  ipcMain.on('tray:sync-state', (event, state) => {
    const { updateTrayState } = require('./tray');
    updateTrayState(state);
  });
  ipcMain.on('tray:sync-track', (event, track) => {
    const { updateTrayTrack } = require('./tray');
    updateTrayTrack(track);
  });
  ipcMain.on('tray:sync-lang', (event, lang) => {
    const { updateTrayLang } = require('./tray');
    updateTrayLang(lang);
  }); ipcMain.on('start-scan', (event, paths) => startScan(paths));
 ipcMain.on('log-error', (event, msg) => log.error('[Renderer]', msg));
 return { startScan };
}
module.exports = { setupIpcHandlers };