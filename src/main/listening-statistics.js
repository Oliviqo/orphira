const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const log = require('electron-log');

const DAY_MS = 24 * 60 * 60 * 1000;
// Keep the full local listening history. UI lists are scrollable; no arbitrary top-N truncation.
const MAX_HISTORY = 0;

function dayKey(timestamp = Date.now()) {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function hourKey(timestamp = Date.now()) { return String(new Date(timestamp).getHours()).padStart(2, '0'); }
function dayBounds(key) {
  const start = new Date(`${key}T00:00:00`);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start: start.getTime(), end: end.getTime() };
}
function cleanTrack(track = {}) {
  return {
    id: String(track.id || track.path || `${track.artist || ''}|${track.title || ''}`),
    title: String(track.title || path.basename(track.path || 'Unknown track')),
    artist: String(track.artist || 'Unknown artist'),
    album: String(track.album || 'Unknown album'),
    genre: String(track.genre || ''),
    path: String(track.path || ''),
    duration: Number(track.duration || track.durationSec || 0) || 0
  };
}
function freshData() {
  return { version: 1, totals: { appSeconds: 0, musicSeconds: 0 }, days: {}, tracks: {}, history: [] };
}

class ListeningStatisticsService {
  constructor() {
    this.filePath = path.join(app.getPath('userData'), 'listening-statistics.json');
    this.backupDirectory = path.join(app.getPath('userData'), 'statistics-backups');
    this.backupSettingsPath = path.join(app.getPath('userData'), 'statistics-backup-settings.json');
    this.backupSettings = { enabled: true, intervalHours: 12, maxCopies: 128 };
    this.lastBackupMono = 0n;
    this.data = freshData();
    this.timer = null;
    this.lastAppTickMono = 0n;
    this.sessionMonoAnchor = 0n;
    this.sessionWallAnchorMs = 0;
    this.started = false;
  }

  _load() {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      if (parsed && parsed.version === 1 && parsed.days && parsed.tracks) {
        this.data = { ...freshData(), ...parsed, totals: { ...freshData().totals, ...(parsed.totals || {}) } };
      }
    } catch (error) {
      if (error.code !== 'ENOENT') log.warn('[ListeningStats] Could not read statistics; starting safely:', error);
      this.data = freshData();
    }
  }

  _save() {
    try {
      const temp = `${this.filePath}.tmp`;
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(temp, JSON.stringify(this.data), 'utf8');
      fs.renameSync(temp, this.filePath);
      return true;
    } catch (error) {
      log.error('[ListeningStats] Save failed:', error);
      return false;
    }
  }

  _wallNow() {
    if (!this.sessionMonoAnchor || !this.sessionWallAnchorMs) return Date.now();
    const elapsedMs = Number(process.hrtime.bigint() - this.sessionMonoAnchor) / 1e6;
    return this.sessionWallAnchorMs + Math.max(0, elapsedMs);
  }

  start() {
    if (this.started) return;
    this.started = true;
    this._load();
    this._loadBackupSettings();
    this.sessionWallAnchorMs = Date.now();
    this.sessionMonoAnchor = process.hrtime.bigint();
    this.lastAppTickMono = this.sessionMonoAnchor;
    // A startup snapshot is mandatory. Persist even a fresh empty statistics file first.
    this._save();
    this._createBackup('startup');
    this.lastBackupMono = process.hrtime.bigint();
    this.timer = setInterval(() => {
      const now = this._wallNow();
      const monoNow = process.hrtime.bigint();
      const rawElapsed = Number(monoNow - this.lastAppTickMono) / 1e9;
      const elapsed = rawElapsed > 30 ? 0 : Math.max(0, rawElapsed);
      this.lastAppTickMono = monoNow;
      if (elapsed > 0) {
        const whole = elapsed;
        this.data.totals.appSeconds += whole;
        const key = dayKey(now);
        const day = this._day(key);
        day.appSeconds += whole;
      }
      this._save();
      this._maybeCreateScheduledBackup(monoNow);
    }, 10000);
  }

  stop() {
    if (!this.started) return;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const now = this._wallNow();
    if (this.lastAppTickMono) {
      const monoNow = process.hrtime.bigint();
      const rawElapsed = Number(monoNow - this.lastAppTickMono) / 1e9;
      const elapsed = rawElapsed > 30 ? 0 : Math.max(0, rawElapsed);
      this.data.totals.appSeconds += elapsed;
      this._day(dayKey(now)).appSeconds += elapsed;
    }
    this.lastAppTickMono = 0n;
    this.sessionMonoAnchor = 0n;
    this.sessionWallAnchorMs = 0;
    this._save();
    this.started = false;
  }

  _loadBackupSettings() {
    try {
      const saved = JSON.parse(fs.readFileSync(this.backupSettingsPath, 'utf8'));
      this.backupSettings = {
        enabled: saved.enabled !== false,
        intervalHours: Math.max(1, Math.min(168, Math.round(Number(saved.intervalHours) || 12))),
        maxCopies: Math.max(1, Math.min(512, Math.round(Number(saved.maxCopies) || 128)))
      };
    } catch (_) {
      this.backupSettings = { enabled: true, intervalHours: 12, maxCopies: 128 };
      this._saveBackupSettings();
    }
  }

  _saveBackupSettings() {
    try {
      fs.mkdirSync(path.dirname(this.backupSettingsPath), { recursive: true });
      const temp = `${this.backupSettingsPath}.tmp`;
      fs.writeFileSync(temp, JSON.stringify(this.backupSettings, null, 2), 'utf8');
      fs.renameSync(temp, this.backupSettingsPath);
      return true;
    } catch (error) {
      log.error('[ListeningStats] Could not save backup settings:', error);
      return false;
    }
  }

  setBackupSettings(payload = {}) {
    this.backupSettings = {
      enabled: payload.enabled !== false,
      intervalHours: Math.max(1, Math.min(168, Math.round(Number(payload.intervalHours) || 12))),
      maxCopies: Math.max(1, Math.min(512, Math.round(Number(payload.maxCopies) || 128)))
    };
    const ok = this._saveBackupSettings();
    if (this.started) this.lastBackupMono = process.hrtime.bigint();
    this._pruneBackups();
    return { ok, settings: { ...this.backupSettings }, ...this.getBackupInfo() };
  }

  getBackupInfo() {
    const backups = this.listBackups();
    return {
      settings: { ...this.backupSettings },
      backupDirectory: this.backupDirectory,
      backupCount: backups.length,
      backups,
      lastBackup: backups[0]?.createdAt || null
    };
  }

  listBackups() {
    try {
      if (!fs.existsSync(this.backupDirectory)) return [];
      return fs.readdirSync(this.backupDirectory)
        .filter(name => /^Orphira-Statistics-\d{8}-\d{6}-(?:startup|interval|pre-import|pre-restore|pre-clear)\.json$/.test(name))
        .map(name => {
          const fullPath = path.join(this.backupDirectory, name);
          const stat = fs.statSync(fullPath);
          return { name, createdAt: stat.mtime.toISOString(), sizeBytes: stat.size };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (error) {
      log.warn('[ListeningStats] Could not list backups:', error);
      return [];
    }
  }

  _pruneBackups() {
    try {
      const backups = this.listBackups();
      for (const backup of backups.slice(this.backupSettings.maxCopies)) {
        fs.rmSync(path.join(this.backupDirectory, backup.name), { force: true });
      }
    } catch (error) { log.warn('[ListeningStats] Backup retention cleanup failed:', error); }
  }

  _createBackup(reason = 'interval') {
    try {
      if (!fs.existsSync(this.filePath)) return { ok: false, skipped: true, reason: 'Statistics file does not exist yet.' };
      fs.mkdirSync(this.backupDirectory, { recursive: true });
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
      const safeReason = ['startup', 'interval', 'pre-import', 'pre-restore', 'pre-clear'].includes(reason) ? reason : 'interval';
      const destination = path.join(this.backupDirectory, `Orphira-Statistics-${stamp}-${safeReason}.json`);
      fs.copyFileSync(this.filePath, destination);
      this.lastBackupMono = process.hrtime.bigint();
      this._pruneBackups();
      return { ok: true, path: destination, sizeBytes: fs.statSync(destination).size };
    } catch (error) {
      log.error('[ListeningStats] Backup creation failed:', error);
      return { ok: false, error: error.message || 'Backup creation failed.' };
    }
  }

  _maybeCreateScheduledBackup(monoNow = process.hrtime.bigint()) {
    if (!this.backupSettings.enabled || !this.started) return;
    const intervalNs = BigInt(this.backupSettings.intervalHours) * 60n * 60n * 1000000000n;
    if (!this.lastBackupMono || monoNow - this.lastBackupMono >= intervalNs) this._createBackup('interval');
  }

  restoreBackup(name) {
    if (typeof name !== 'string' || path.basename(name) !== name || !/^Orphira-Statistics-\d{8}-\d{6}-(?:startup|interval|pre-import|pre-restore|pre-clear)\.json$/.test(name)) {
      return { ok: false, error: 'Invalid backup selection.' };
    }
    const sourcePath = path.join(this.backupDirectory, name);
    if (!fs.existsSync(sourcePath)) return { ok: false, error: 'Selected backup no longer exists.' };
    // Pin the chosen snapshot outside the rotating backup directory. Creating
    // safety copies may prune the oldest managed snapshot at the retention cap.
    const pinnedPath = `${this.filePath}.restore-${process.pid}-${Date.now()}.tmp`;
    try {
      fs.copyFileSync(sourcePath, pinnedPath);
      this._save();
      const safety = this._createBackup('pre-restore');
      if (!safety.ok && !safety.skipped) return { ok: false, error: safety.error || 'Could not create a safety backup before restore.' };
      const result = this.importFromFile(pinnedPath, { createSafetyBackup: false });
      if (result.ok) {
        if (this.started) this.lastAppTickMono = process.hrtime.bigint();
        return { ...result, restored: name, safetyBackup: safety.path || null };
      }
      return result;
    } catch (error) {
      log.error('[ListeningStats] Restore failed:', error);
      return { ok: false, error: error.message || 'Statistics restore failed.' };
    } finally {
      try { fs.rmSync(pinnedPath, { force: true }); } catch (_) {}
    }
  }

  getStorageInfo() {
    let stat = null;
    try { stat = fs.statSync(this.filePath); } catch (_) {}
    return {
      path: this.filePath,
      exists: Boolean(stat),
      sizeBytes: stat?.size || 0,
      historyCount: Array.isArray(this.data.history) ? this.data.history.length : 0,
      trackCount: Object.keys(this.data.tracks || {}).length,
      version: this.data.version || 1
    };
  }

  exportToFile(targetPath) {
    if (typeof targetPath !== 'string' || !path.isAbsolute(targetPath)) {
      return { ok: false, error: 'Invalid export destination.' };
    }
    try {
      const envelope = {
        format: 'orphira-listening-statistics',
        formatVersion: 1,
        exportedAt: new Date().toISOString(),
        data: this.data
      };
      const tempPath = `${targetPath}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(envelope), 'utf8');
      fs.renameSync(tempPath, targetPath);
      return { ok: true, path: targetPath, sizeBytes: fs.statSync(targetPath).size };
    } catch (error) {
      log.error('[ListeningStats] Export failed:', error);
      try { fs.rmSync(`${targetPath}.tmp`, { force: true }); } catch (_) {}
      return { ok: false, error: error.message || 'Statistics export failed.' };
    }
  }

  importFromFile(sourcePath, { createSafetyBackup = true } = {}) {
    if (typeof sourcePath !== 'string' || !path.isAbsolute(sourcePath)) {
      return { ok: false, error: 'Invalid import source.' };
    }
    try {
      const stat = fs.statSync(sourcePath);
      if (!stat.isFile() || stat.size > 100 * 1024 * 1024) {
        return { ok: false, error: 'Statistics backup is invalid or exceeds 100 MB.' };
      }
      const parsed = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
      const incoming = parsed?.format === 'orphira-listening-statistics' ? parsed.data : parsed;
      if (!incoming || incoming.version !== 1 || !incoming.days || typeof incoming.days !== 'object' ||
          !incoming.tracks || typeof incoming.tracks !== 'object' || !Array.isArray(incoming.history)) {
        return { ok: false, error: 'Unsupported or damaged statistics backup.' };
      }
      const numeric = value => Math.max(0, Number(value) || 0);
      const cleanHistory = incoming.history.filter(row => row && typeof row === 'object' &&
        typeof row.sessionId === 'string' && typeof row.trackId === 'string' && Number.isFinite(Number(row.startedAt)))
        .map(row => ({
          sessionId: String(row.sessionId), trackId: String(row.trackId),
          id: String(row.id || row.trackId), title: String(row.title || 'Unknown track'),
          artist: String(row.artist || 'Unknown artist'), album: String(row.album || 'Unknown album'),
          genre: String(row.genre || ''), path: String(row.path || ''), duration: numeric(row.duration),
          startedAt: numeric(row.startedAt), listenedSeconds: numeric(row.listenedSeconds),
          completed: Boolean(row.completed), scrobbled: Boolean(row.scrobbled),
          ...(Number.isFinite(Number(row.finishedAt)) ? { finishedAt: Number(row.finishedAt) } : {})
        }));
      const cleanDays = {};
      for (const [key, day] of Object.entries(incoming.days)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !day || typeof day !== 'object') continue;
        cleanDays[key] = {
          appSeconds: numeric(day.appSeconds), musicSeconds: numeric(day.musicSeconds),
          plays: numeric(day.plays), completions: numeric(day.completions), skips: numeric(day.skips),
          byHour: day.byHour && typeof day.byHour === 'object' ? day.byHour : {},
          tracks: day.tracks && typeof day.tracks === 'object' ? day.tracks : {}
        };
      }
      const cleanTracks = {};
      for (const [id, track] of Object.entries(incoming.tracks)) {
        if (!track || typeof track !== 'object') continue;
        cleanTracks[String(id)] = {
          ...cleanTrack(track), plays: numeric(track.plays), listenedSeconds: numeric(track.listenedSeconds),
          completions: numeric(track.completions), skips: numeric(track.skips),
          firstPlayedAt: numeric(track.firstPlayedAt), lastPlayedAt: numeric(track.lastPlayedAt)
        };
      }
      const managedBackup = createSafetyBackup ? this._createBackup('pre-import') : { ok: true, skipped: true };
      if (!managedBackup.ok && !managedBackup.skipped) throw new Error(managedBackup.error || 'Could not create a safety backup before import.');
      const previousData = this.data;
      this.data = {
        version: 1,
        totals: { appSeconds: numeric(incoming.totals?.appSeconds), musicSeconds: numeric(incoming.totals?.musicSeconds) },
        days: cleanDays,
        tracks: cleanTracks,
        history: cleanHistory
      };
      if (!this._save()) {
        this.data = previousData;
        throw new Error('Could not save imported statistics.');
      }
      if (this.started) this.lastAppTickMono = process.hrtime.bigint();
      return { ok: true, importedHistory: cleanHistory.length, importedTracks: Object.keys(cleanTracks).length, backupPath: managedBackup.path || null };
    } catch (error) {
      log.error('[ListeningStats] Import failed:', error);
      return { ok: false, error: error.message || 'Statistics import failed.' };
    }
  }

  clear() {
    this._save();
    const safetyBackup = this._createBackup('pre-clear');
    if (!safetyBackup.ok && !safetyBackup.skipped) return { ok: false, error: safetyBackup.error || 'Could not create a safety backup.' };
    const previousData = this.data;
    this.data = freshData();
    const ok = this._save();
    if (!ok) this.data = previousData;
    if (ok && this.started) this.lastAppTickMono = process.hrtime.bigint();
    return { ok, storage: this.getStorageInfo(), safetyBackup: safetyBackup.path || null };
  }

  _day(key) {
    if (!this.data.days[key]) {
      this.data.days[key] = { appSeconds: 0, musicSeconds: 0, plays: 0, completions: 0, skips: 0, byHour: {}, tracks: {} };
    }
    const day = this.data.days[key];
    // Additive migration for statistics files created before daily track aggregates.
    // Backfill this calendar day from retained event history before adding new data.
    if (!day.tracks || typeof day.tracks !== 'object' || Array.isArray(day.tracks)) {
      day.tracks = {};
      const { start, end } = dayBounds(key);
      for (const event of this.data.history || []) {
        if (event.startedAt < start || event.startedAt >= end) continue;
        const track = this._dailyTrack(day, event, event.startedAt);
        if (!track) continue;
        track.plays += 1;
        track.listenedSeconds += Number(event.listenedSeconds) || 0;
        if (event.completed) track.completions += 1;
        else if (event.finishedAt) track.skips += 1;
      }
    }
    if (!day.byHour || typeof day.byHour !== 'object') day.byHour = {};
    return day;
  }

  _dailyTrack(day, track, timestamp = this._wallNow()) {
    const id = String(track.id || track.path || '');
    if (!id) return null;
    if (!day.tracks[id]) {
      day.tracks[id] = {
        id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        genre: track.genre,
        plays: 0,
        listenedSeconds: 0,
        completions: 0,
        skips: 0,
        firstPlayedAt: timestamp,
        lastPlayedAt: timestamp
      };
    }
    const row = day.tracks[id];
    // Keep metadata current without resetting counters or the first-play timestamp.
    for (const key of ['title', 'artist', 'album', 'genre']) {
      if (track[key]) row[key] = track[key];
    }
    row.lastPlayedAt = Math.max(Number(row.lastPlayedAt) || 0, timestamp);
    return row;
  }

  trackStarted(payload = {}) {
    const track = cleanTrack(payload.track);
    const sessionId = String(payload.sessionId || `${Date.now()}-${Math.random()}`);
    const now = this._wallNow();
    const record = this.data.tracks[track.id] || (this.data.tracks[track.id] = { ...track, plays: 0, listenedSeconds: 0, completions: 0, skips: 0, firstPlayedAt: now, lastPlayedAt: now });
    Object.assign(record, track);
    record.plays += 1;
    record.lastPlayedAt = now;
    const day = this._day(dayKey(now));
    day.plays += 1;
    const dailyTrack = this._dailyTrack(day, track, now);
    if (dailyTrack) dailyTrack.plays += 1;
    this.data.history.push({ sessionId, trackId: track.id, ...track, startedAt: now, listenedSeconds: 0, completed: false, scrobbled: false });
    if (MAX_HISTORY > 0 && this.data.history.length > MAX_HISTORY) this.data.history.splice(0, this.data.history.length - MAX_HISTORY);
    this._save();
    return { ok: true, sessionId, startedAt: now };
  }

  addListening(payload = {}) {
    const sessionId = String(payload.sessionId || '');
    const seconds = Math.max(0, Math.min(15, Number(payload.seconds) || 0));
    if (!sessionId || seconds <= 0) return { ok: false };
    const track = cleanTrack(payload.track);
    const now = this._wallNow();
    const day = this._day(dayKey(now));
    day.musicSeconds += seconds;
    day.byHour[hourKey(now)] = (Number(day.byHour[hourKey(now)]) || 0) + seconds;
    const dailyTrack = this._dailyTrack(day, track, now);
    if (dailyTrack) dailyTrack.listenedSeconds += seconds;
    this.data.totals.musicSeconds += seconds;
    const record = this.data.tracks[track.id] || (this.data.tracks[track.id] = { ...track, plays: 0, listenedSeconds: 0, completions: 0, skips: 0, firstPlayedAt: now, lastPlayedAt: now });
    Object.assign(record, track);
    record.listenedSeconds += seconds;
    record.lastPlayedAt = now;
    for (let i = this.data.history.length - 1; i >= 0; i--) {
      if (this.data.history[i].sessionId === sessionId) {
        this.data.history[i].listenedSeconds += seconds;
        break;
      }
    }
    this._save();
    return { ok: true };
  }

  finishTrack(payload = {}) {
    const sessionId = String(payload.sessionId || '');
    const completed = Boolean(payload.completed);
    let row = null;
    for (let index = this.data.history.length - 1; index >= 0; index--) {
      if (this.data.history[index].sessionId === sessionId) {
        row = this.data.history[index];
        break;
      }
    }
    if (!row) return { ok: false };
    row.completed = completed;
    row.finishedAt = this._wallNow();
    const record = this.data.tracks[row.trackId];
    if (record) {
      if (completed) record.completions += 1;
      else record.skips += 1;
    }
    const day = this._day(dayKey(row.finishedAt));
    if (completed) day.completions += 1;
    else day.skips += 1;
    const dailyTrack = this._dailyTrack(day, row, row.finishedAt);
    if (dailyTrack) {
      if (completed) dailyTrack.completions += 1;
      else dailyTrack.skips += 1;
    }
    this._save();
    return { ok: true };
  }

  getSummary({ period = 'all' } = {}) {
    const now = this._wallNow();
    const rangeDays = period === '7d' ? 7 : period === '30d' ? 30 : period === '12m' ? 365 : null;
    // Statistics are persisted as calendar-day aggregates. Use calendar boundaries
    // consistently for totals, rankings, history and previous-period comparisons.
    // This avoids mixing whole-day buckets with a rolling timestamp cutoff.
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const currentStart = new Date(today);
    if (rangeDays) currentStart.setDate(currentStart.getDate() - (rangeDays - 1));
    else currentStart.setTime(0);
    const currentStartTime = currentStart.getTime();
    const currentStartKey = dayKey(currentStartTime);
    const currentEndKey = dayKey(now);
    const days = Object.entries(this.data.days).filter(([key]) =>
      !rangeDays || (key >= currentStartKey && key <= currentEndKey)
    );
    const dayRows = days.map(([date, value]) => ({ date, ...value })).sort((a, b) => a.date.localeCompare(b.date));
    const appSeconds = dayRows.reduce((sum, day) => sum + (day.appSeconds || 0), 0);
    const musicSeconds = dayRows.reduce((sum, day) => sum + (day.musicSeconds || 0), 0);
    const history = this.data.history.filter(item =>
      !rangeDays || dayKey(item.startedAt) >= currentStartKey
    );

    // Use compact per-day/per-track aggregates for period charts. This keeps
    // 7d/30d/12m rankings accurate even when the detailed event history reaches
    // its retention limit. Legacy days without `tracks` fall back to event rows.
    const trackAgg = new Map();
    const addTrackAggregate = (record, fallback = {}) => {
      const id = String(record?.id || record?.trackId || record?.path || fallback.trackId || '');
      if (!id) return;
      const current = trackAgg.get(id) || {
        ...record,
        id,
        title: record?.title || fallback.title || 'Unknown track',
        artist: record?.artist || fallback.artist || 'Unknown artist',
        album: record?.album || fallback.album || 'Unknown album',
        genre: record?.genre || fallback.genre || '',
        listens: 0,
        listenedSeconds: 0,
        completions: 0,
        skips: 0
      };
      current.listens += Number(record?.plays ?? fallback.plays ?? 0) || 0;
      current.listenedSeconds += Number(record?.listenedSeconds ?? fallback.listenedSeconds ?? 0) || 0;
      current.completions += Number(record?.completions ?? fallback.completions ?? 0) || 0;
      current.skips += Number(record?.skips ?? fallback.skips ?? 0) || 0;
      if (record?.firstPlayedAt) current.firstPlayedAt = Math.min(Number(current.firstPlayedAt) || record.firstPlayedAt, record.firstPlayedAt);
      if (record?.lastPlayedAt) current.lastPlayedAt = Math.max(Number(current.lastPlayedAt) || 0, record.lastPlayedAt);
      trackAgg.set(id, current);
    };

    if (!rangeDays) {
      for (const record of Object.values(this.data.tracks)) {
        addTrackAggregate(record, { plays: record.plays, listenedSeconds: record.listenedSeconds, completions: record.completions, skips: record.skips });
      }
    } else {
      for (const [date, day] of days) {
        const dayTracks = day?.tracks;
        if (dayTracks && typeof dayTracks === 'object') {
          for (const [id, record] of Object.entries(dayTracks)) addTrackAggregate({ ...record, id });
        } else {
          const { start: dayStart, end: dayEnd } = dayBounds(date);
          for (const row of history) {
            if (row.startedAt >= dayStart && row.startedAt < dayEnd) {
              addTrackAggregate({
                ...row,
                id: row.trackId,
                plays: 1,
                listenedSeconds: row.listenedSeconds || 0,
                completions: row.completed ? 1 : 0,
                skips: row.completed ? 0 : (row.finishedAt ? 1 : 0)
              });
            }
          }
        }
      }
    }

    const artistAgg = new Map();
    const albumAgg = new Map();
    for (const record of trackAgg.values()) {
      const artistName = record.artist || 'Unknown artist';
      const artist = artistAgg.get(artistName) || { name: artistName, plays: 0, listenedSeconds: 0 };
      artist.plays += Number(record.listens) || 0;
      artist.listenedSeconds += Number(record.listenedSeconds) || 0;
      artistAgg.set(artistName, artist);
      const albumName = `${artistName}\u0000${record.album || 'Unknown album'}`;
      const album = albumAgg.get(albumName) || { name: record.album || 'Unknown album', artist: artistName, plays: 0, listenedSeconds: 0 };
      album.plays += Number(record.listens) || 0;
      album.listenedSeconds += Number(record.listenedSeconds) || 0;
      albumAgg.set(albumName, album);
    }
    const top = map => [...map.values()].sort((a, b) => b.listenedSeconds - a.listenedSeconds || (b.plays || b.listens || 0) - (a.plays || a.listens || 0));
    const byHour = Array.from({ length: 24 }, (_, hour) => ({ hour, seconds: dayRows.reduce((sum, d) => sum + (Number(d.byHour?.[String(hour).padStart(2, '0')]) || 0), 0) }));
    const todayForCalendar = new Date(now);
    todayForCalendar.setHours(0, 0, 0, 0);
    const byDay = Array.from({ length: 365 }, (_, index) => {
      // Calendar arithmetic keeps heatmap dates stable across daylight-saving changes.
      const d = new Date(todayForCalendar);
      d.setDate(todayForCalendar.getDate() - (364 - index));
      const key = dayKey(d.getTime());
      const value = this.data.days[key] || {};
      return { date: key, appSeconds: value.appSeconds || 0, musicSeconds: value.musicSeconds || 0, plays: value.plays || 0 };
    });
    const uniqueArtists = new Set([...trackAgg.values()].map(item => item.artist).filter(Boolean)).size;
    const uniqueAlbums = new Set([...trackAgg.values()].map(item => `${item.artist}|${item.album}`).filter(Boolean)).size;
    const totalPlays = dayRows.reduce((sum, day) => sum + (Number(day.plays) || 0), 0);
    const totalCompletions = dayRows.reduce((sum, day) => sum + (Number(day.completions) || 0), 0);
    const totalRepeatPlays = [...trackAgg.values()].reduce((sum, item) => sum + Math.max(0, (Number(item.listens) || 0) - 1), 0);
    const longestSession = [...history].sort((a, b) => (b.listenedSeconds || 0) - (a.listenedSeconds || 0))[0] || null;
    const artistFirstPlayed = new Map();
    for (const track of Object.values(this.data.tracks)) {
      const artistName = String(track.artist || '').trim();
      const firstPlayedAt = Number(track.firstPlayedAt) || 0;
      if (!artistName || !firstPlayedAt) continue;
      artistFirstPlayed.set(artistName, Math.min(artistFirstPlayed.get(artistName) || firstPlayedAt, firstPlayedAt));
    }
    const discoveryCount = [...artistFirstPlayed.values()].filter(timestamp =>
      !rangeDays || dayKey(timestamp) >= currentStartKey
    ).length;
    const orderedHistory = [...history].sort((a, b) => a.startedAt - b.startedAt);
    const listeningSessions = [];
    for (const row of orderedHistory) {
      const endAt = Number(row.finishedAt) || (Number(row.startedAt) + (Number(row.listenedSeconds) || 0) * 1000);
      const current = listeningSessions[listeningSessions.length - 1];
      if (!current || Number(row.startedAt) - current.endedAt > 30 * 60 * 1000) {
        listeningSessions.push({ startedAt: row.startedAt, endedAt: endAt, listenedSeconds: Number(row.listenedSeconds) || 0, tracks: 1 });
      } else {
        current.endedAt = Math.max(current.endedAt, endAt);
        current.listenedSeconds += Number(row.listenedSeconds) || 0;
        current.tracks += 1;
      }
    }
    const longestListeningSession = [...listeningSessions].sort((a, b) => b.listenedSeconds - a.listenedSeconds)[0] || null;
    let previousPeriod = null;
    if (rangeDays) {
      const previousStart = new Date(currentStart);
      previousStart.setDate(previousStart.getDate() - rangeDays);
      const previousStartKey = dayKey(previousStart.getTime());
      const previousDays = Object.entries(this.data.days).filter(([key]) =>
        key >= previousStartKey && key < currentStartKey
      ).map(([, value]) => value);
      previousPeriod = {
        appSeconds: previousDays.reduce((sum, day) => sum + (Number(day.appSeconds) || 0), 0),
        musicSeconds: previousDays.reduce((sum, day) => sum + (Number(day.musicSeconds) || 0), 0),
        plays: previousDays.reduce((sum, day) => sum + (Number(day.plays) || 0), 0)
      };
    }
    const genres = new Map();
    for (const record of trackAgg.values()) {
      const trackGenres = [...new Set(String(record.genre || '').split(/[;,/|]/).map(value => value.trim()).filter(Boolean))];
      for (const genre of trackGenres) {
        const aggregate = genres.get(genre) || { name: genre, seconds: 0, tracks: 0, plays: 0 };
        aggregate.seconds += Number(record.listenedSeconds) || 0;
        aggregate.tracks += 1;
        aggregate.plays += Number(record.listens) || 0;
        genres.set(genre, aggregate);
      }
    }
    return {
      period, appSeconds, musicSeconds, plays: totalPlays, uniqueArtists, uniqueAlbums,
      repeatPlays: totalRepeatPlays, listeningSessionCount: listeningSessions.length,
      topArtists: top(artistAgg), topAlbums: top(albumAgg), topTracks: top(trackAgg),
      history: [...history].sort((a, b) => b.startedAt - a.startedAt),
      byDay, byHour, longestSession, longestListeningSession, previousPeriod,
      genres: [...genres.values()].sort((a, b) => b.seconds - a.seconds),
      totals: { ...this.data.totals },
      completionRate: totalPlays ? totalCompletions / totalPlays : 0,
      discoveryCount
    };
  }

  getEntityDetails({ type = 'track', key = '', artist = '', album = '', period = 'all' } = {}) {
    const normalizedType = String(type).toLowerCase();
    const normalizedKey = String(key || '').trim();
    const normalizedArtist = String(artist || '').trim();
    const normalizedAlbum = String(album || '').trim();
    if (!normalizedKey || !['track', 'album', 'artist'].includes(normalizedType)) {
      return { ok: false, error: 'Invalid statistics entity.' };
    }

    const summary = this.getSummary({ period });
    const norm = value => String(value || '').trim().normalize('NFKC').toLocaleLowerCase();
    const allTracks = summary.topTracks || [];
    let tracks = [];
    let title = normalizedKey;
    let subtitle = '';

    if (normalizedType === 'track') {
      const track = allTracks.find(item => String(item.id) === normalizedKey)
        || this.data.tracks[normalizedKey]
        || null;
      if (!track) return { ok: false, error: 'Track statistics were not found.' };
      tracks = [track];
      title = track.title || normalizedKey;
      subtitle = [track.artist, track.album].filter(Boolean).join(' · ');
    } else if (normalizedType === 'artist') {
      tracks = allTracks.filter(item => norm(item.artist) === norm(normalizedKey));
      title = normalizedKey;
      subtitle = `${tracks.length} tracks`;
    } else {
      tracks = allTracks.filter(item =>
        norm(item.album) === norm(normalizedAlbum || normalizedKey)
        && (!normalizedArtist || norm(item.artist) === norm(normalizedArtist))
      );
      title = normalizedAlbum || normalizedKey;
      subtitle = normalizedArtist;
    }

    tracks.sort((a, b) => (Number(b.listenedSeconds) || 0) - (Number(a.listenedSeconds) || 0));
    const plays = tracks.reduce((sum, item) => sum + (Number(item.listens ?? item.plays) || 0), 0);
    const listenedSeconds = tracks.reduce((sum, item) => sum + (Number(item.listenedSeconds) || 0), 0);
    const completions = tracks.reduce((sum, item) => sum + (Number(item.completions) || 0), 0);
    const skips = tracks.reduce((sum, item) => sum + (Number(item.skips) || 0), 0);
    const matchingIds = new Set(tracks.map(item => String(item.id)));
    const history = (summary.history || []).filter(row => {
      if (normalizedType === 'track') return matchingIds.has(String(row.trackId || row.id));
      if (normalizedType === 'artist') return norm(row.artist) === norm(normalizedKey);
      return norm(row.album) === norm(normalizedAlbum || normalizedKey)
        && (!normalizedArtist || norm(row.artist) === norm(normalizedArtist));
    });

    const dayMap = new Map();
    const now = this._wallNow();
    const rangeDays = period === '7d' ? 7 : period === '30d' ? 30 : period === '12m' ? 365 : null;
    const today = new Date(now); today.setHours(0, 0, 0, 0);
    const start = new Date(today); if (rangeDays) start.setDate(start.getDate() - rangeDays + 1);
    const startKey = dayKey(start.getTime());
    for (const [date, day] of Object.entries(this.data.days)) {
      if (rangeDays && date < startKey) continue;
      const migratedDay = this._day(date);
      const dailyTracks = migratedDay?.tracks || {};
      let seconds = 0;
      let dayPlays = 0;
      for (const [id, record] of Object.entries(dailyTracks)) {
        const matched = normalizedType === 'track'
          ? matchingIds.has(String(id))
          : normalizedType === 'artist'
            ? norm(record.artist) === norm(normalizedKey)
            : norm(record.album) === norm(normalizedAlbum || normalizedKey)
              && (!normalizedArtist || norm(record.artist) === norm(normalizedArtist));
        if (!matched) continue;
        seconds += Number(record.listenedSeconds) || 0;
        dayPlays += Number(record.plays) || 0;
      }
      if ((!Object.keys(dailyTracks).length) && !migratedDay?.tracks) {
        const { start: dayStart, end: dayEnd } = dayBounds(date);
        for (const event of summary.history || []) {
          if (event.startedAt < dayStart || event.startedAt >= dayEnd) continue;
          const matches = normalizedType === 'track'
            ? matchingIds.has(String(event.trackId || event.id))
            : normalizedType === 'artist'
              ? norm(event.artist) === norm(normalizedKey)
              : norm(event.album) === norm(normalizedAlbum || normalizedKey) && (!normalizedArtist || norm(event.artist) === norm(normalizedArtist));
          if (matches) { seconds += Number(event.listenedSeconds) || 0; dayPlays += 1; }
        }
      }
      if (seconds || dayPlays) dayMap.set(date, { date, seconds, plays: dayPlays });
    }

    const firstPlayedAt = tracks.reduce((min, item) => Math.min(min, Number(item.firstPlayedAt) || Infinity), Infinity);
    const lastPlayedAt = tracks.reduce((max, item) => Math.max(max, Number(item.lastPlayedAt) || 0), 0);
    const albumStats = new Map();
    for (const track of tracks) {
      const albumName = track.album || 'Unknown album';
      const artistName = track.artist || 'Unknown artist';
      const albumKey = `${norm(artistName)}|${norm(albumName)}`;
      const current = albumStats.get(albumKey) || {
        name: albumName,
        artist: artistName,
        plays: 0,
        listenedSeconds: 0,
        tracks: 0
      };
      current.plays += Number(track.listens ?? track.plays) || 0;
      current.listenedSeconds += Number(track.listenedSeconds) || 0;
      current.tracks += 1;
      albumStats.set(albumKey, current);
    }
    const albums = [...albumStats.values()].sort((a, b) =>
      b.listenedSeconds - a.listenedSeconds || b.plays - a.plays
    );

    return {
      ok: true,
      type: normalizedType,
      period,
      title,
      subtitle,
      plays,
      listenedSeconds,
      completions,
      skips,
      completionRate: plays ? completions / plays : 0,
      firstPlayedAt: Number.isFinite(firstPlayedAt) ? firstPlayedAt : 0,
      lastPlayedAt,
      tracks,
      albums,
      history,
      byDay: [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date))
    };
  }
}

module.exports = new ListeningStatisticsService();
