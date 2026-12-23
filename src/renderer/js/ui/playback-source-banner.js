class PlaybackSourceBannerManager {
  constructor() { this.el = null; this.labelEl = null; this.iconEl = null; this.bound = false; }
  _t(key, fallback) {
    const value = window.i18n?.t?.(key);
    return value && value !== key ? value : fallback;
  }
  init() {
    this.el = document.getElementById('playback-source-banner');
    this.labelEl = document.getElementById('playback-source-label');
    this.iconEl = document.getElementById('playback-source-icon');
    if (!this.el || this.bound) return;
    this.bound = true;
    document.getElementById('playback-source-clear')?.addEventListener('click', () => this.returnToLibrary());
    this.sync();
  }
  _resolve() {
    const state = window.state;
    const source = String(state?.playbackSource || 'library');
    const track = state?.library?.find(item => item.id === state.currentTrackId)
      || state?.playbackList?.find(item => item.id === state.currentTrackId)
      || state?.queue?.find(item => item.id === state.currentTrackId);
    if (!source || source === 'library') return null;
    if (source === 'voidwave') return { icon: '◌', label: `${this._t('source_voidwave', 'VOIDWAVE')} — ${window.Voidwave?.getActiveName?.() || 'Local radio'}` };
    if (source === 'queue') return { icon: '≡', label: this._t('source_queue', 'Queue') };
    if (source.startsWith('album:')) return { icon: '◉', label: `${this._t('source_album', 'Album')} · ${track?.album || source.slice(6) || this._t('source_unknown_album', 'Unknown album')}` };
    if (source.startsWith('artist:')) return { icon: '♬', label: `${this._t('source_artist', 'Artist')} · ${track?.artist || source.slice(7) || this._t('source_unknown_artist', 'Unknown artist')}` };
    if (source.startsWith('folder:')) {
      const folder = source.slice(7).replace(/[\\/]+$/, '').split(/[\\/]/).pop();
      return { icon: '▰', label: `${this._t('source_folder', 'Folder')} · ${folder || this._t('source_music_folder', 'Music folder')}` };
    }
    const playlist = state?.playlists?.find(item => String(item.id) === source);
    if (playlist) return { icon: '♫', label: `${this._t('source_playlist', 'Playlist')} · ${playlist.name}` };
    if (source === 'lastfm-smart-radio') return { icon: '✦', label: this._t('source_smart_radio', 'Smart Radio · Last.fm') };
    return { icon: '♫', label: `${this._t('source_playing_from', 'Playing from')} · ${source}` };
  }
  sync() {
    if (!this.el) this.init();
    if (!this.el) return;
    const source = this._resolve();
    this.el.classList.toggle('hidden', !source);
    if (!source) return;
    if (this.labelEl) this.labelEl.textContent = source.label;
    // A restrained profile glyph is used for every source type; the label carries the context.
    // Keep SVG markup constant and never interpolate user-controlled text into it.
    if (this.iconEl && !this.iconEl.querySelector('svg')) this.iconEl.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.4"></circle><path d="M5.2 20c.7-3.5 3.1-5.3 6.8-5.3s6.1 1.8 6.8 5.3"></path></svg>';
  }
  refreshLanguage() { this.sync(); }
  async returnToLibrary() {
    const state = window.state;
    const library = Array.isArray(state?.library) ? [...state.library] : [];
    if (!state || !library.length) return;

    window.Voidwave?.stopPlaybackSession?.();
    const currentId = String(state.currentTrackId || '');
    const currentIndex = library.findIndex(track => String(track.id) === currentId);
    const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % library.length : 0;
    const nextTrack = library[nextIndex];

    if (window.PlaybackContext) {
      window.PlaybackContext.stack = [];
      window.PlaybackContext.activeTemporaryType = null;
      window.PlaybackContext.activeTemporarySource = null;
    }

    state.playbackSource = 'library';
    state.playbackList = library;
    state.playbackIndex = nextIndex;
    state.playbackShuffledList = [];
    state.playbackShuffledIndex = -1;
    if (state.shuffle && window.State?.generateShuffledList) {
      window.State.generateShuffledList(nextTrack);
    }

    try {
      // Switch to the ordinary library deck and start a different track immediately.
      await window.State?.playTrack?.(nextTrack, false, 'library', library);
    } catch (error) {
      console.warn('[PlaybackSourceBanner] Could not return to the main library deck:', error);
    }
    window.State?.updateModeUI?.();
    window.Playlists?.updatePlayingHighlight?.();
    window.QueuePanel?.update?.();
    window.State?.saveQueueToConfig?.();
    this.sync();
  }
}
window.PlaybackSourceBanner = new PlaybackSourceBannerManager();
document.addEventListener('DOMContentLoaded', () => window.PlaybackSourceBanner.init());
