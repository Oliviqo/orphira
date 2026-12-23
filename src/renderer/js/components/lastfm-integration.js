class LastFmIntegrationManager {
  _t(key, fallback, values = {}) {
    const translated = window.i18n?.t?.(key);
    let value = translated && translated !== key ? translated : fallback;
    for (const [name, replacement] of Object.entries(values)) value = value.replaceAll(`{${name}}`, String(replacement));
    return value;
  }

  async status() { return window.api?.lastfm?.status?.() || { connected: false, enabled: false }; }

  async onTrackStart(track) {
    if (!track?.artist || !track?.title) return;
    try {
      await window.api?.lastfm?.updateNowPlaying?.({ artist: track.artist, title: track.title, album: track.album, duration: track.duration });
    } catch (error) { console.warn('[Last.fm] Now Playing update failed:', error); }
  }

  async createSmartRadio(track) {
    if (!track?.title || !track?.artist) return;
    const status = await this.status();
    if (!status.connected) { window.Toast?.warn?.(this._t('lastfm_smart_connect', 'Connect Last.fm first to create Smart Radio.')); return; }
    let suggestions = [];
    try { suggestions = await window.api.lastfm.similarTrack({ artist: track.artist, track: track.title }); }
    catch (error) { console.warn('[Last.fm] Similar track search failed:', error); }
    const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const library = window.state?.library || [];
    const used = new Set([track.id]);
    let matches = [];
    for (const suggestion of suggestions || []) {
      const wantedTitle = normalize(suggestion.title); const wantedArtist = normalize(suggestion.artist);
      const match = library.find(item => !used.has(item.id) && normalize(item.title) === wantedTitle && normalize(item.artist) === wantedArtist);
      if (match) { used.add(match.id); matches.push(match); }
    }
    if (matches.length < 5) {
      try {
        const relatedArtists = await window.api.lastfm.similarArtist({ artist: track.artist });
        for (const artist of relatedArtists || []) {
          const candidates = library.filter(item => !used.has(item.id) && normalize(item.artist) === normalize(artist.name));
          for (const candidate of candidates.slice(0, 2)) { used.add(candidate.id); matches.push(candidate); }
          if (matches.length >= 25) break;
        }
      } catch (error) { console.warn('[Last.fm] Similar artist search failed:', error); }
    }
    if (!matches.length) {
      window.Toast?.info?.(this._t('lastfm_smart_none', 'No similar tracks from your local library were found.'));
      return;
    }

    // Smart Radio is a playback deck, not an ordinary queue append. This makes
    // the source banner accurate and lets its close button return to the full library.
    if (typeof window.State?.playTrack !== 'function') {
      window.Toast?.error?.(this._t('lastfm_smart_not_ready', 'The player is not ready to start Smart Radio.'));
      return;
    }

    try {
      await window.State.playTrack(matches[0], false, 'lastfm-smart-radio', matches);
      window.Toast?.success?.(this._t('lastfm_smart_started', 'Smart Radio started · {count} tracks from your library.', { count: matches.length }));
    } catch (error) {
      console.error('[Last.fm] Could not start Smart Radio:', error);
      window.Toast?.error?.(this._t('lastfm_smart_failed', 'Could not start Smart Radio.'));
    }
  }
}
window.LastFmIntegration = new LastFmIntegrationManager();
