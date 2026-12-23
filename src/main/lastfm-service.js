const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { app, shell, net, safeStorage } = require('electron');
const log = require('electron-log');
const { getUserAgent } = require('./app-identity');

const API_URL = 'https://ws.audioscrobbler.com/2.0/';
const AUTH_URL = 'https://www.last.fm/api/auth/';

class LastFmService {
  constructor() {
    this.filePath = path.join(app.getPath('userData'), 'lastfm-auth.json');
    this.queuePath = path.join(app.getPath('userData'), 'lastfm-pending-scrobbles.json');
    this.preferencePath = path.join(app.getPath('userData'), 'lastfm-preferences.json');
    this.credentials = null;
    this.pendingToken = null;
    this.enabled = true;
    this.pendingScrobbles = [];
    this.loaded = false;
  }

  _load() {
    try {
      const preferences = JSON.parse(fs.readFileSync(this.preferencePath, 'utf8'));
      if (typeof preferences.enabled === 'boolean') this.enabled = preferences.enabled;
    } catch (error) {
      if (error.code !== 'ENOENT') log.warn('[Last.fm] Could not load sync preferences:', error.message);
    }
    try {
      const data = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      const decrypt = value => value ? safeStorage.decryptString(Buffer.from(value, 'base64')) : '';
      if (safeStorage.isEncryptionAvailable()) {
        this.credentials = { apiKey: decrypt(data.apiKey), apiSecret: decrypt(data.apiSecret), sessionKey: decrypt(data.sessionKey), username: data.username || '' };
        this.pendingToken = decrypt(data.pendingToken) || null;
        if (!fs.existsSync(this.preferencePath)) this.enabled = data.enabled !== false;
      }
    } catch (error) {
      if (error.code !== 'ENOENT') log.warn('[Last.fm] Could not load credentials:', error.message);
    }
    try { this.pendingScrobbles = JSON.parse(fs.readFileSync(this.queuePath, 'utf8')) || []; }
    catch (_) { this.pendingScrobbles = []; }
  }

  _save() {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure credential storage is not available on this system.');
    const encrypt = value => safeStorage.encryptString(String(value || '')).toString('base64');
    const data = this.credentials || {};
    const file = { apiKey: encrypt(data.apiKey), apiSecret: encrypt(data.apiSecret), sessionKey: encrypt(data.sessionKey), pendingToken: encrypt(this.pendingToken), username: data.username || '', enabled: this.enabled };
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(`${this.filePath}.tmp`, JSON.stringify(file, null, 2), 'utf8');
    fs.renameSync(`${this.filePath}.tmp`, this.filePath);
  }

  _savePreferences() {
    try {
      fs.mkdirSync(path.dirname(this.preferencePath), { recursive: true });
      fs.writeFileSync(`${this.preferencePath}.tmp`, JSON.stringify({ enabled: this.enabled }, null, 2), 'utf8');
      fs.renameSync(`${this.preferencePath}.tmp`, this.preferencePath);
    } catch (error) {
      log.warn('[Last.fm] Could not save sync preferences:', error.message);
      throw error;
    }
  }

  _saveQueue() {
    try { fs.writeFileSync(`${this.queuePath}.tmp`, JSON.stringify(this.pendingScrobbles.slice(-500), null, 2), 'utf8'); fs.renameSync(`${this.queuePath}.tmp`, this.queuePath); }
    catch (error) { log.warn('[Last.fm] Could not save pending queue:', error.message); }
  }

  _signature(params) {
    const source = Object.keys(params).filter(key => !['format', 'callback', 'api_sig'].includes(key)).sort().map(key => `${key}${params[key]}`).join('') + this.credentials.apiSecret;
    return crypto.createHash('md5').update(source, 'utf8').digest('hex');
  }

  async _request(method, values = {}, { auth = false, post = false } = {}) {
    if (!this.credentials?.apiKey) throw new Error('Last.fm API key is not configured.');
    const params = { method, api_key: this.credentials.apiKey, format: 'json', ...values };
    if (auth) {
      if (!this.credentials.sessionKey) throw new Error('Last.fm account is not authorized.');
      params.sk = this.credentials.sessionKey;
    }
    params.api_sig = this._signature(params);
    const url = new URL(API_URL);
    let body;
    const headers = { 'User-Agent': getUserAgent() };
    if (post) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      body = new URLSearchParams(params).toString();
    } else {
      for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
    }
    const response = await net.fetch(post ? API_URL : url.toString(), { method: post ? 'POST' : 'GET', headers, body });
    if (!response.ok) throw new Error(`Last.fm HTTP ${response.status}`);
    const data = await response.json();
    if (data.error) throw new Error(`Last.fm ${data.error}: ${data.message || 'API error'}`);
    return data;
  }

  async beginAuth({ apiKey, apiSecret } = {}) {
    const key = String(apiKey || '').trim();
    const secret = String(apiSecret || '').trim();
    if (!key || !secret) throw new Error('Enter your Last.fm API key and secret.');
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure credential storage is unavailable.');
    this.credentials = { apiKey: key, apiSecret: secret, sessionKey: '', username: '' };
    const result = await this._request('auth.getToken');
    this.pendingToken = result.token;
    await shell.openExternal(`${AUTH_URL}?api_key=${encodeURIComponent(key)}&token=${encodeURIComponent(this.pendingToken)}`);
    this._save();
    return { ok: true, message: 'Authorize Orphira in your browser, then return and finish connection.' };
  }

  async completeAuth() {
    if (!this.pendingToken || !this.credentials?.apiKey) throw new Error('No pending authorization. Start the connection again.');
    const result = await this._request('auth.getSession', { token: this.pendingToken });
    this.credentials.sessionKey = result.session.key;
    this.credentials.username = result.session.name;
    this.pendingToken = null;
    this._save();
    return this.getStatus();
  }

  start() {
    if (!this.loaded) {
      this._load();
      this.loaded = true;
    }
    if (this.retryTimer) return;
    this.retryTimer = setInterval(() => {
      this.retryPending().catch(error => log.warn('[Last.fm] Pending scrobble retry failed:', error.message));
    }, 5 * 60 * 1000);
  }

  stop() { if (this.retryTimer) clearInterval(this.retryTimer); this.retryTimer = null; }

  getStatus() {
    return {
      connected: Boolean(this.credentials?.sessionKey),
      username: this.credentials?.username || '',
      enabled: this.enabled,
      hasApiKey: Boolean(this.credentials?.apiKey),
      pendingAuthorization: Boolean(this.pendingToken),
      pendingScrobbles: this.pendingScrobbles.length,
      canStoreSettings: true
    };
  }

  setEnabled(value) { this.enabled = Boolean(value); this._savePreferences(); return this.getStatus(); }

  disconnect() {
    this.credentials = null; this.pendingToken = null; this.enabled = false; this.pendingScrobbles = []; this.loaded = true;
    this._savePreferences();
    for (const file of [this.filePath, this.queuePath]) { try { fs.unlinkSync(file); } catch (_) {} }
    return { connected: false, enabled: false };
  }

  async updateNowPlaying(track = {}) {
    if (!this.enabled || !this.credentials?.sessionKey) return { ok: false, skipped: true };
    const artist = String(track.artist || '').trim(); const title = String(track.title || '').trim();
    if (!artist || !title) return { ok: false, skipped: true };
    return this._request('track.updateNowPlaying', { artist, track: title, album: String(track.album || ''), duration: Math.max(0, Math.round(Number(track.duration) || 0)) }, { auth: true, post: true });
  }

  async scrobble(track = {}) {
    if (!this.enabled || !this.credentials?.sessionKey) return { ok: false, skipped: true };
    const artist = String(track.artist || '').trim(); const title = String(track.title || '').trim();
    if (!artist || !title) return { ok: false, skipped: true };
    const payload = { artist, track: title, timestamp: String(Math.floor((Number(track.timestamp) || Date.now()) / 1000)), album: String(track.album || ''), duration: String(Math.max(0, Math.round(Number(track.duration) || 0)) ) };
    try {
      const result = await this._request('track.scrobble', payload, { auth: true, post: true });
      const accepted = Number(result.scrobbles?.['@attr']?.accepted);
      if (Number.isFinite(accepted) && accepted <= 0) throw new Error('Last.fm did not accept the scrobble.');
      return { ok: true, result };
    } catch (error) {
      this.pendingScrobbles.push(payload); this.pendingScrobbles = this.pendingScrobbles.slice(-500); this._saveQueue();
      return { ok: false, queued: true, error: error.message };
    }
  }

  async retryPending() {
    if (!this.enabled || !this.credentials?.sessionKey || !this.pendingScrobbles.length) return { accepted: 0 };
    let accepted = 0;
    const remaining = [];
    const batch = this.pendingScrobbles.slice(0, 30);
    const deferred = this.pendingScrobbles.slice(30);
    for (const payload of batch) {
      try {
        const result = await this._request('track.scrobble', payload, { auth: true, post: true });
        if (Number(result.scrobbles?.['@attr']?.accepted) > 0) accepted++;
        else remaining.push(payload);
      } catch (_) { remaining.push(payload); }
    }
    remaining.push(...deferred);
    this.pendingScrobbles = remaining; this._saveQueue(); return { accepted, pending: remaining.length };
  }

  async artistInfo({ artist, language = 'en' } = {}) {
    const result = await this._request('artist.getInfo', { artist: String(artist || ''), lang: language === 'ru' ? 'ru' : 'en', autocorrect: 1 });
    const info = result.artist || {};
    return { success: Boolean(info.name), artist: info.name, name: info.name, biography: String(info.bio?.content || info.bio?.summary || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), summary: String(info.bio?.summary || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), image: info.image?.find(item => item.size === 'extralarge')?.['#text'] || '', url: info.url || '', tags: (info.tags?.tag || []).map(tag => tag.name).filter(Boolean), similar: (info.similar?.artist || []).map(item => ({ name: item.name, url: item.url, image: item.image?.find(img => img.size === 'medium')?.['#text'] || '' })) };
  }

  async similarTrack({ artist, track } = {}) {
    const result = await this._request('track.getSimilar', { artist: String(artist || ''), track: String(track || ''), limit: 30, autocorrect: 1 });
    return (result.similartracks?.track || []).map(item => ({ title: item.name, artist: item.artist?.name || '', match: Number(item.match) || 0, url: item.url }));
  }

  async similarArtist({ artist } = {}) {
    const result = await this._request('artist.getSimilar', { artist: String(artist || ''), limit: 30, autocorrect: 1 });
    return (result.similarartists?.artist || []).map(item => ({ name: item.name, match: Number(item.match) || 0, url: item.url }));
  }
}

module.exports = new LastFmService();
