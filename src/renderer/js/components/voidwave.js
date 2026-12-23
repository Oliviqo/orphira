/**
 * ORPHIRA - VOIDWAVE
 * Локальное музыкальное радио на основе библиотеки и собственной истории прослушивания.
 * Модуль использует только локальную библиотеку, настройки и историю прослушивания.
 */
class VoidwaveManager {
  constructor() {
    this.initialized = false;
    this.isVisible = false;
    this.sessionActive = false;
    this.sessionProfileId = 'soft-void';
    this.sessionProfile = null;
    this.sessionTracks = [];
    this.cursor = 0;
    this.recentTrackIds = [];
    this.historyTracks = [];
    this.historyCursor = -1;
    this.trackStats = new Map();
    this.historyLoaded = false;
    this.root = null;
    this.navItem = null;
    this.draft = null;
    this.audioBoundElement = null;
    this.builderSaveTimer = null;

    this.presets = [
      {
        id: 'soft-void',
        nameKey: 'vw_preset_soft_void',
        descriptionKey: 'vw_preset_soft_void_desc',
        symbol: '◌',
        energy: 16,
        tempo: 'slow',
        discovery: 'balanced',
        includeGenres: ['ambient'],
        excludeGenres: ['metal', 'rock', 'pop'],
        strictGenres: false
      },
      {
        id: 'focus',
        nameKey: 'vw_preset_focus',
        descriptionKey: 'vw_preset_focus_desc',
        symbol: '⌁',
        energy: 42,
        tempo: 'steady',
        discovery: 'balanced',
        includeGenres: ['ambient', 'rock', 'classical', 'soundtracks'],
        excludeGenres: ['metal', 'pop'],
        strictGenres: false
      },
      {
        id: 'energy',
        nameKey: 'vw_preset_energy',
        descriptionKey: 'vw_preset_energy_desc',
        symbol: '✳',
        energy: 86,
        tempo: 'fast',
        discovery: 'balanced',
        includeGenres: ['electronic', 'rock', 'metal', 'pop'],
        excludeGenres: ['ambient'],
        strictGenres: false
      },
      {
        id: 'heavy',
        nameKey: 'vw_preset_heavy',
        descriptionKey: 'vw_preset_heavy_desc',
        symbol: '⟁',
        energy: 78,
        tempo: 'any',
        discovery: 'balanced',
        includeGenres: ['metal'],
        excludeGenres: ['pop', 'ambient'],
        strictGenres: false
      }
    ];
  }

  _t(key, fallback = '', values = {}) {
    let value = window.i18n?.t?.(key);
    if (!value || value === key) value = fallback || key;
    return String(value).replace(/\{(\w+)\}/g, (match, name) =>
      Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match
    );
  }

  _escape(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  _normalize(value) {
    return String(value || '').normalize('NFKC').toLocaleLowerCase().trim();
  }

  _emptyBuilderProfile() {
    return {
      id: 'my-frequency',
      name: this._t('vw_my_frequency', 'My frequency'),
      energy: 50,
      tempo: 'any',
      discovery: 'balanced',
      source: 'library',
      includeGenres: [],
      excludeGenres: [],
      strictGenres: false,
      anchorTrackId: null
    };
  }

  _getStoredData() {
    const config = window.state?.config;
    if (!config || typeof config !== 'object') {
      return { customProfiles: [], feedback: {}, selectedProfileId: 'soft-void', builderProfile: this._emptyBuilderProfile() };
    }
    if (!config.voidwave || typeof config.voidwave !== 'object') config.voidwave = {};
    const stored = config.voidwave;
    if (!Array.isArray(stored.customProfiles)) stored.customProfiles = [];
    if (!stored.feedback || typeof stored.feedback !== 'object') stored.feedback = {};
    if (typeof stored.builderExpanded !== 'boolean') stored.builderExpanded = false;
    if (!stored.selectedProfileId) stored.selectedProfileId = 'soft-void';
    if (!stored.builderProfile || typeof stored.builderProfile !== 'object') {
      stored.builderProfile = this._emptyBuilderProfile();
    } else {
      stored.builderProfile = this._copyProfile({ ...this._emptyBuilderProfile(), ...stored.builderProfile });
    }
    return stored;
  }

  _saveBuilderDraft() {
    if (!this.draft) return;
    const stored = this._getStoredData();
    stored.builderProfile = this._copyProfile(this.draft);
    clearTimeout(this.builderSaveTimer);
    this.builderSaveTimer = setTimeout(() => this._saveStoredData(), 180);
  }

  _composePlayableProfile(selectedProfile, manualProfile) {
    const preset = this._copyProfile(selectedProfile);
    const manual = this._copyProfile(manualProfile || this._getStoredData().builderProfile);
    return this._copyProfile({
      ...preset,
      id: preset.id || 'soft-void',
      source: manual.source || 'library',
      includeGenres: [...new Set([...(preset.includeGenres || []), ...(manual.includeGenres || [])])],
      // User exclusions are absolute and remain active under every preset.
      excludeGenres: [...new Set([...(preset.excludeGenres || []), ...(manual.excludeGenres || [])])],
      strictGenres: Boolean(manual.strictGenres),
      anchorTrackId: manual.anchorTrackId || preset.anchorTrackId || null
    });
  }

  _saveStoredData() {
    if (!window.state?.config || !window.api?.db?.saveConfig) return;
    window.api.db.saveConfig(window.state.config).catch(error => {
      console.warn('[VOIDWAVE] Could not save local profile data:', error);
    });
  }

  init() {
    if (this.initialized) return;
    this.initialized = true;
    this.root = document.getElementById('voidwave-view');
    this.navItem = document.getElementById('nav-voidwave');
    if (!this.root || !this.navItem) return;

    const stored = this._getStoredData();
    this.selectedProfileId = stored.selectedProfileId;
    if (this.selectedProfileId !== 'custom' && !this._findProfile(this.selectedProfileId)) {
      this.selectedProfileId = 'soft-void';
    }
    this.draft = this._copyProfile(stored.builderProfile || this._emptyBuilderProfile());

    this.navItem.addEventListener('click', () => this.activate());
    this.navItem.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.activate();
      }
    });
    document.getElementById('nav-library')?.addEventListener('click', () => this.deactivate(), true);
    document.getElementById('playlists-container')?.addEventListener('click', event => {
      if (event.target.closest('.playlist-pin-icon')) return;
      if (event.target.closest('.playlist-item')) this.deactivate();
    }, true);
    document.getElementById('btn-mode-settings')?.addEventListener('click', () => this.deactivate(), true);

    this.root.addEventListener('click', event => this._handleClick(event));
    this.root.addEventListener('input', event => this._handleInput(event));
    this.root.addEventListener('change', event => this._handleChange(event));

    if (window.state?.playbackSource === 'voidwave') {
      window.state.playbackSource = 'library';
      window.state.playbackList = [...(window.state.library || [])];
      window.state.playbackIndex = window.state.currentTrackId
        ? window.state.playbackList.findIndex(track => track.id === window.state.currentTrackId)
        : -1;
    }

    this._bindAudioUpdates();
    this.render();
  }

  _findProfile(profileId) {
    const stored = this._getStoredData();
    return stored.customProfiles.find(profile => profile && profile.id === profileId) || null;
  }

  _getProfile(profileId = this.selectedProfileId) {
    const custom = this._findProfile(profileId);
    if (custom) return custom;
    return this.presets.find(profile => profile.id === profileId) || this.presets[0];
  }

  _copyProfile(profile) {
    const includeGenres = [...new Set((profile.includeGenres || []).map(genre => this._genreCategory(genre)))];
    const excludeGenres = [...new Set((profile.excludeGenres || []).map(genre => this._genreCategory(genre)))];
    const excludedSet = new Set(excludeGenres);
    return {
      id: profile.id || 'custom-draft',
      name: profile.name || '',
      nameKey: profile.nameKey || '',
      descriptionKey: profile.descriptionKey || '',
      symbol: profile.symbol || '◌',
      energy: Number.isFinite(Number(profile.energy)) ? Number(profile.energy) : 50,
      tempo: profile.tempo || 'any',
      discovery: profile.discovery || 'balanced',
      source: profile.source || 'library',
      includeGenres: includeGenres.filter(genre => !excludedSet.has(genre)),
      excludeGenres,
      strictGenres: Boolean(profile.strictGenres),
      anchorTrackId: profile.anchorTrackId || null
    };
  }

  _profileName(profile) {
    if (profile?.name) return profile.name;
    return this._t(profile?.nameKey, profile?.id || this._t('vw_custom_name', 'Custom wave'));
  }

  _libraryGenres() {
    const groups = new Set();
    (window.state?.library || []).forEach(track => {
      this._trackGenres(track).forEach(genre => groups.add(this._genreCategory(genre)));
    });
    const order = ['pop', 'rock', 'metal', 'electronic', 'hiphop', 'ambient', 'rnb', 'jazz', 'classical', 'folk', 'blues', 'reggae', 'soundtracks', 'other'];
    return order.filter(group => groups.has(group));
  }

  _trackGenres(track) {
    const raw = [];
    if (Array.isArray(track?.genres)) raw.push(...track.genres);
    if (typeof track?.genre === 'string') raw.push(...track.genre.split(/[;,/|]/));
    if (typeof track?.genre === 'number') raw.push(String(track.genre));
    return [...new Set(raw.map(value => String(value || '').trim()).filter(Boolean))];
  }

  _genreCategory(genre) {
    const value = this._normalize(genre);
    const compact = value.replace(/[^\p{L}\p{N}]+/gu, '');
    if (!compact) return 'other';

    if (/(deathmetal|blackmetal|thrashmetal|metalcore|deathcore|doommetal|powermetal|progressivemetal|symphonicmetal|folkmetal|alternativemetal|classicmetal|metal|djent|grindcore|nu-metal|numetal)/u.test(compact)) return 'metal';
    if (/(hiphop|rap|trap|grime|drill|boombap|cloudrap)/u.test(compact)) return 'hiphop';
    if (/(ambient|downtempo|triphop|chillout|chill|newage|lofi|drone|soundscape|slowcore|lounge|meditation)/u.test(compact)) return 'ambient';
    if (/(rnb|randb|rhythmblues|soul|funk|neo-soul|neosoul)/u.test(compact)) return 'rnb';
    if (/(jazz|bebop|swing|fusion|smoothjazz)/u.test(compact)) return 'jazz';
    if (/(classical|orchestral|opera|baroque|chamber|symphony|neoclassical)/u.test(compact)) return 'classical';
    if (/(soundtrack|filmscore|moviescore|gamescore|videogame|film|films|score|ost)/u.test(compact)) return 'soundtracks';
    if (/(country|folk|bluegrass|americana|singersongwriter|worldmusic)/u.test(compact)) return 'folk';
    if (/blues/u.test(compact)) return 'blues';
    if (/(reggae|ska|dub)/u.test(compact)) return 'reggae';
    if (/(pop|disco|kpop|jpop|hyperpop|synthpop|electropop|dancepop|indiepop|britpop|powerpop|teenpop|artpop)/u.test(compact)) return 'pop';
    if (/(dnb|drumandbass|electronic|electronics|electronica|edm|house|techno|trance|dubstep|breakbeat|garage|electro|synthwave|industrial|idm|hardstyle|dance|electrohouse|electropunk)/u.test(compact)) return 'electronic';
    if (/(rock|punk|postpunk|alternative|indie|grunge|emo|hardcore|metaladjacent|shoegaze|postrock|progressiverock|classicrock|allrock)/u.test(compact)) return 'rock';
    return 'other';
  }

  _genreLabel(category) {
    const labels = {
      pop: ['vw_genre_pop', 'Pop'],
      rock: ['vw_genre_rock', 'Rock'],
      metal: ['vw_genre_metal', 'Metal'],
      electronic: ['vw_genre_electronic', 'Electronic'],
      hiphop: ['vw_genre_hiphop', 'Hip-hop'],
      ambient: ['vw_genre_ambient', 'Ambient'],
      rnb: ['vw_genre_rnb', 'R&B / Soul'],
      jazz: ['vw_genre_jazz', 'Jazz'],
      classical: ['vw_genre_classical', 'Classical'],
      folk: ['vw_genre_folk', 'Folk / Country'],
      blues: ['vw_genre_blues', 'Blues'],
      reggae: ['vw_genre_reggae', 'Reggae'],
      soundtracks: ['vw_genre_soundtracks', 'Soundtracks'],
      other: ['vw_genre_other', 'Other']
    };
    const [key, fallback] = labels[category] || labels.other;
    return this._t(key, fallback);
  }

  _genreMatches(trackGenres, selectedGenre) {
    const selected = this._genreCategory(selectedGenre);
    if (!selected) return false;
    return trackGenres.some(genre => this._genreCategory(genre) === selected);
  }

  _getSourceOptions() {
    const options = [{ value: 'library', label: this._t('vw_source_library', 'Entire library') }];
    const playlists = window.state?.playlists || [];
    playlists.forEach(playlist => {
      if (!playlist?.id) return;
      options.push({
        value: `playlist:${String(playlist.id)}`,
        label: `${this._t('vw_source_playlist', 'Playlist')} — ${playlist.name || 'Untitled'}`
      });
    });

    const folders = new Map();
    (window.state?.library || []).forEach(track => {
      const filePath = String(track?.path || '').replace(/\\/g, '/');
      const separator = filePath.lastIndexOf('/');
      if (separator <= 0) return;
      const folderPath = filePath.slice(0, separator);
      const key = folderPath.toLocaleLowerCase();
      if (!folders.has(key)) folders.set(key, folderPath);
    });
    [...folders.values()]
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }))
      .forEach(folderPath => {
        options.push({
          value: `folder:${folderPath}`,
          label: `${this._t('vw_source_folder', 'Folder')} — ${folderPath.split('/').filter(Boolean).pop() || folderPath}`
        });
      });
    return options;
  }

  _getSourceTracks(profile) {
    const library = Array.isArray(window.state?.library) ? window.state.library : [];
    const source = String(profile?.source || 'library');
    if (source === 'library') return library;

    if (source.startsWith('playlist:')) {
      const playlistId = source.slice('playlist:'.length);
      const playlist = (window.state?.playlists || []).find(item => String(item.id) === playlistId);
      if (!playlist || !Array.isArray(playlist.tracks)) return [];
      const ids = new Set(playlist.tracks.map(id => String(id)));
      return library.filter(track => ids.has(String(track.id)));
    }

    if (source.startsWith('folder:')) {
      const folderPath = source.slice('folder:'.length).replace(/\\/g, '/').replace(/\/+$/, '').toLocaleLowerCase();
      if (!folderPath) return [];
      return library.filter(track => {
        const filePath = String(track?.path || '').replace(/\\/g, '/').toLocaleLowerCase();
        const separator = filePath.lastIndexOf('/');
        const trackFolder = separator > 0 ? filePath.slice(0, separator) : '';
        return trackFolder === folderPath || trackFolder.startsWith(`${folderPath}/`);
      });
    }
    return library;
  }

  _tempoBounds(tempo) {
    if (tempo === 'slow') return [0, 100];
    if (tempo === 'steady') return [72, 132];
    if (tempo === 'fast') return [118, 260];
    return [0, 260];
  }

  _genreEnergy(genres) {
    const low = ['ambient', 'lo-fi', 'lofi', 'downtempo', 'chillout', 'new age', 'drone', 'sleep', 'slowcore', 'trip-hop', 'classical', 'acoustic'];
    const high = ['metal', 'metalcore', 'hardcore', 'punk', 'hard rock', 'thrash', 'death', 'black metal', 'drum and bass', 'dnb', 'techno', 'trance', 'edm', 'dance'];
    let total = 0;
    let count = 0;
    genres.forEach(genre => {
      const normalized = this._normalize(genre);
      if (low.some(keyword => normalized.includes(keyword))) { total += 22; count += 1; }
      else if (high.some(keyword => normalized.includes(keyword))) { total += 84; count += 1; }
    });
    return count ? total / count : null;
  }

  _trackEnergy(track) {
    const bpm = Number(track?.bpm || track?.tempo || 0);
    const genreEnergy = this._genreEnergy(this._trackGenres(track));
    let bpmEnergy = null;
    if (Number.isFinite(bpm) && bpm > 0) {
      bpmEnergy = bpm < 58 ? 16 : bpm < 78 ? 27 : bpm < 98 ? 40 : bpm < 118 ? 54 : bpm < 138 ? 67 : bpm < 158 ? 79 : 91;
    }
    if (bpmEnergy !== null && genreEnergy !== null) return bpmEnergy * 0.62 + genreEnergy * 0.38;
    if (bpmEnergy !== null) return bpmEnergy;
    if (genreEnergy !== null) return genreEnergy;
    return null;
  }

  async _loadLocalHistory() {
    if (this.historyLoaded) return;
    this.historyLoaded = true;
    try {
      const summary = await window.api?.listeningStats?.getSummary?.({ period: 'all' });
      (summary?.topTracks || []).forEach(record => {
        const id = String(record.id || '');
        if (!id) return;
        this.trackStats.set(id, {
          plays: Number(record.listens || record.plays || 0),
          listenedSeconds: Number(record.listenedSeconds || 0),
          lastPlayedAt: Number(record.lastPlayedAt || 0),
          skips: Number(record.skips || 0),
          completions: Number(record.completions || 0)
        });
      });
    } catch (error) {
      console.warn('[VOIDWAVE] Local listening history is unavailable; using library metadata only.', error);
    }
  }

  _feedbackFor(profileId) {
    const stored = this._getStoredData();
    if (!stored.feedback[profileId] || typeof stored.feedback[profileId] !== 'object') {
      stored.feedback[profileId] = { more: [], less: [], excluded: [], anchorTrackId: null };
    }
    const feedback = stored.feedback[profileId];
    ['more', 'less', 'excluded'].forEach(key => {
      if (!Array.isArray(feedback[key])) feedback[key] = [];
    });
    return feedback;
  }

  _similarityScore(track, referenceTrack) {
    if (!track || !referenceTrack) return 0;
    if (String(track.id) === String(referenceTrack.id)) return 1;

    const features = [];
    const categoriesA = new Set(this._trackGenres(track).map(genre => this._genreCategory(genre)));
    const categoriesB = new Set(this._trackGenres(referenceTrack).map(genre => this._genreCategory(genre)));
    if (categoriesA.size && categoriesB.size) {
      const intersection = [...categoriesA].filter(item => categoriesB.has(item)).length;
      const union = new Set([...categoriesA, ...categoriesB]).size;
      features.push([0.48, union ? intersection / union : 0]);
    }

    const bpmA = Number(track.bpm || track.tempo || 0);
    const bpmB = Number(referenceTrack.bpm || referenceTrack.tempo || 0);
    if (bpmA > 0 && bpmB > 0) {
      const ratio = Math.max(bpmA, bpmB) / Math.min(bpmA, bpmB);
      const octaveAdjusted = Math.min(Math.abs(bpmA - bpmB), Math.abs(bpmA - bpmB * 2), Math.abs(bpmA * 2 - bpmB));
      const tempoScore = Math.max(0, 1 - octaveAdjusted / Math.max(45, Math.max(bpmA, bpmB) * 0.42));
      features.push([0.27, Math.max(tempoScore, ratio > 1.8 && ratio < 2.2 ? 0.72 : 0)]);
    }

    const durationA = Number(track.duration || 0);
    const durationB = Number(referenceTrack.duration || 0);
    if (durationA > 0 && durationB > 0) {
      features.push([0.10, Math.max(0, 1 - Math.abs(durationA - durationB) / Math.max(durationA, durationB))]);
    }

    const yearA = Number(track.year || 0);
    const yearB = Number(referenceTrack.year || 0);
    if (yearA > 0 && yearB > 0) features.push([0.07, Math.max(0, 1 - Math.abs(yearA - yearB) / 30)]);

    const artistA = this._normalize(track.albumArtist || track.artist || '');
    const artistB = this._normalize(referenceTrack.albumArtist || referenceTrack.artist || '');
    if (artistA && artistB) features.push([0.08, artistA === artistB ? 0.55 : 0]);

    if (!features.length) return 0;
    const weight = features.reduce((sum, item) => sum + item[0], 0);
    return features.reduce((sum, item) => sum + item[0] * item[1], 0) / weight;
  }

  _scoreTrack(track, profile, randomSeed = Math.random()) {
    const genres = this._trackGenres(track);
    const excludedGenreMatch = (profile.excludeGenres || []).some(genre => this._genreMatches(genres, genre));
    if (excludedGenreMatch) return null;

    const includeMatches = (profile.includeGenres || []).filter(genre => this._genreMatches(genres, genre));
    if (profile.strictGenres && profile.includeGenres?.length && includeMatches.length === 0) return null;

    const bpm = Number(track?.bpm || track?.tempo || 0);
    const [minBpm, maxBpm] = this._tempoBounds(profile.tempo);
    const trackEnergy = this._trackEnergy(track);
    const stats = this.trackStats.get(String(track.id)) || { plays: 0, listenedSeconds: 0, lastPlayedAt: 0, skips: 0, completions: 0 };
    let score = 48;

    // Energy is a smooth target, not a hard genre guess. Missing data stays neutral.
    if (trackEnergy !== null) {
      const deviation = Math.abs(trackEnergy - Number(profile.energy ?? 50));
      score += 32 * Math.exp(-Math.pow(deviation / 34, 2));
    }

    if (profile.includeGenres?.length) score += includeMatches.length ? Math.min(20, 10 + includeMatches.length * 3) : -4;
    if (bpm > 0) {
      if (bpm < minBpm || bpm > maxBpm) {
        const distance = bpm < minBpm ? minBpm - bpm : bpm - maxBpm;
        score -= Math.min(19, distance * 0.28);
      } else if (profile.tempo !== 'any') score += 7;
    }

    const plays = Math.max(0, Number(stats.plays) || 0);
    const listenedHours = Math.max(0, Number(stats.listenedSeconds) || 0) / 3600;
    const lastPlayed = Number(stats.lastPlayedAt) || 0;
    const ageDays = lastPlayed > 0 ? Math.max(0, (Date.now() - lastPlayed) / 86400000) : Infinity;
    if (profile.discovery === 'familiar') {
      score += Math.min(15, Math.log2(plays + 1) * 4 + Math.min(2, listenedHours * 0.3));
    } else if (profile.discovery === 'forgotten') {
      score += plays === 0 ? 17 : Math.min(15, Math.log2(ageDays === Infinity ? 20 : ageDays + 1) * 2.4) - Math.min(6, Math.log2(plays + 1) * 1.7);
    } else {
      score += plays === 0 ? 3 : Math.min(5, Math.log2(plays + 1));
      if (ageDays < 2) score -= 4;
    }

    // A skip is only a light fatigue signal; it is never interpreted as dislike.
    if (ageDays < 0.5) score -= 7;
    else if (ageDays < 2) score -= 3;

    const feedback = this._feedbackFor(profile.id || this.sessionProfileId);
    const trackId = String(track.id);
    if (feedback.more.includes(trackId)) score += 28;
    if (feedback.less.includes(trackId)) score -= 30;

    const library = window.state?.library || [];
    (feedback.more || []).slice(-10).forEach(referenceId => {
      if (String(referenceId) === trackId) return;
      const referenceTrack = library.find(item => String(item.id) === String(referenceId));
      if (referenceTrack) score += this._similarityScore(track, referenceTrack) * 19;
    });
    (feedback.less || []).slice(-10).forEach(referenceId => {
      if (String(referenceId) === trackId) return;
      const referenceTrack = library.find(item => String(item.id) === String(referenceId));
      if (referenceTrack) score -= this._similarityScore(track, referenceTrack) * 21;
    });

    if (feedback.anchorTrackId) {
      const anchor = library.find(item => String(item.id) === String(feedback.anchorTrackId));
      if (anchor && String(anchor.id) !== trackId) score += this._similarityScore(track, anchor) * 25;
    }

    // Slight controlled variation keeps repeated runs from producing the same order.
    score += (randomSeed - 0.5) * 5;
    return { track, score, stats, confidence: (genres.length ? 0.6 : 0.15) + (bpm > 0 ? 0.25 : 0) + (trackEnergy !== null ? 0.15 : 0) };
  }

  _buildBatch(profile, limit = 12, extraExcluded = []) {
    const library = this._getSourceTracks(profile);
    if (!library.length) return [];
    const feedback = this._feedbackFor(profile.id || this.sessionProfileId);
    const excludedIds = new Set([...(feedback.excluded || []), ...extraExcluded].map(String));
    const ranked = [];

    library.forEach(track => {
      if (!track?.id || excludedIds.has(String(track.id))) return;
      const rankedTrack = this._scoreTrack(track, profile);
      if (rankedTrack) ranked.push(rankedTrack);
    });

    ranked.sort((a, b) => b.score - a.score);
    if (!ranked.length) return [];

    const selected = [];
    const remaining = [...ranked];
    const artistCounts = new Map();
    const albumCounts = new Map();
    while (selected.length < Math.min(limit, ranked.length) && remaining.length) {
      let bestIndex = 0;
      let bestScore = -Infinity;
      remaining.forEach((candidate, index) => {
        const artist = this._normalize(candidate.track.albumArtist || candidate.track.artist || '');
        const album = this._normalize(candidate.track.album || '');
        let adjusted = candidate.score;
        if (artist && artistCounts.has(artist)) adjusted -= 21 * artistCounts.get(artist);
        if (album && albumCounts.has(album)) adjusted -= 12 * albumCounts.get(album);
        if (selected.length) {
          const closest = Math.max(...selected.map(item => this._similarityScore(candidate.track, item)));
          adjusted -= Math.max(0, closest - 0.58) * 14;
        }
        if (adjusted > bestScore) { bestScore = adjusted; bestIndex = index; }
      });
      const [chosen] = remaining.splice(bestIndex, 1);
      selected.push(chosen.track);
      const artist = this._normalize(chosen.track.albumArtist || chosen.track.artist || '');
      const album = this._normalize(chosen.track.album || '');
      if (artist) artistCounts.set(artist, (artistCounts.get(artist) || 0) + 1);
      if (album) albumCounts.set(album, (albumCounts.get(album) || 0) + 1);
    }
    return selected;
  }

  async start(profileId = this.selectedProfileId) {
    if (!window.state?.library?.length) {
      window.Toast?.warning?.(this._t('vw_no_library', 'Add music to your library before starting VOIDWAVE.'));
      return;
    }
    this.selectedProfileId = profileId;
    const stored = this._getStoredData();
    const selected = this._copyProfile(this._getProfile(profileId));
    const profile = this._composePlayableProfile(selected, this.draft || stored.builderProfile);
    profile.id = profileId;
    await this._loadLocalHistory();
    stored.selectedProfileId = profileId;
    this._saveStoredData();
    await this.startWithProfile(profile, profileId);
    this._syncProfileCards();
  }

  shouldHandleNext() {
    return Boolean(this.sessionActive && this.sessionProfile && this.sessionTracks.length);
  }

  async playNext() {
    if (!this.shouldHandleNext()) return false;
    if (window.state?.repeat === 2 && window.state.currentTrackId) {
      const current = (window.state.library || []).find(track => String(track.id) === String(window.state.currentTrackId));
      if (current) {
        await window.State?.playTrack?.(current);
        return true;
      }
    }

    if (this.historyCursor < this.historyTracks.length - 1) {
      this.historyCursor += 1;
      const historyTrack = this.historyTracks[this.historyCursor];
      const historyIndex = this.sessionTracks.findIndex(track => String(track.id) === String(historyTrack?.id));
      if (historyIndex !== -1) this.cursor = historyIndex;
      else {
        this.sessionTracks = [historyTrack, ...this.sessionTracks.slice(this.cursor + 1)];
        this.cursor = 0;
      }
      await window.State?.playTrack?.(historyTrack, false, 'voidwave', this.sessionTracks);
      this._syncNowPlaying();
      return true;
    }

    let nextIndex = this.cursor + 1;
    if (nextIndex >= this.sessionTracks.length) {
      const currentTrack = (window.state?.library || []).find(track => String(track.id) === String(this.sessionTracks[this.cursor]?.id))
        || this.sessionTracks[this.cursor];
      const moreTracks = this._buildBatch(this.sessionProfile, 12, this.recentTrackIds.slice(-18));
      let nextBatch = moreTracks;
      if (!nextBatch.length) nextBatch = this._buildBatch(this.sessionProfile, 12, currentTrack?.id ? [String(currentTrack.id)] : []);
      if (!nextBatch.length) {
        this.stopPlaybackSession();
        window.Toast?.info?.(this._t('vw_stream_ended', 'There are no more eligible tracks for this wave.'));
        return false;
      }
      this.sessionTracks = currentTrack ? [currentTrack, ...nextBatch] : nextBatch;
      this.cursor = currentTrack ? 0 : -1;
      nextIndex = this.cursor + 1;
    }

    const nextTrack = this.sessionTracks[nextIndex];
    if (!nextTrack) return false;
    this.cursor = nextIndex;
    this._rememberTrack(nextTrack);
    await window.State?.playTrack?.(nextTrack, false, 'voidwave', this.sessionTracks);
    this._syncNowPlaying();
    return true;
  }

  _rememberTrack(track) {
    if (!track?.id) return;
    const id = String(track.id);
    if (this.historyCursor < this.historyTracks.length - 1) {
      this.historyTracks = this.historyTracks.slice(0, this.historyCursor + 1);
    }
    if (String(this.historyTracks[this.historyTracks.length - 1]?.id || '') !== id) {
      this.historyTracks.push(track);
    }
    if (this.historyTracks.length > 80) this.historyTracks.shift();
    this.historyCursor = this.historyTracks.length - 1;
    this.recentTrackIds.push(id);
    this.recentTrackIds = this.recentTrackIds.slice(-40);
  }

  async playPrev() {
    if (!this.shouldHandleNext() || this.historyCursor <= 0) return false;
    this.historyCursor -= 1;
    const previousTrack = this.historyTracks[this.historyCursor];
    if (!previousTrack) return false;
    const forwardHistory = this.historyTracks.slice(this.historyCursor + 1);
    const pendingTracks = this.sessionTracks.slice(this.cursor + 1);
    this.sessionTracks = [previousTrack, ...forwardHistory, ...pendingTracks.filter(track =>
      !forwardHistory.some(item => String(item.id) === String(track.id))
    )];
    this.cursor = 0;
    await window.State?.playTrack?.(previousTrack, false, 'voidwave', this.sessionTracks);
    this._syncNowPlaying();
    return true;
  }

  stopPlaybackSession() {
    this.sessionActive = false;
    this.sessionProfile = null;
    this.sessionTracks = [];
    this.cursor = 0;
    this.historyTracks = [];
    this.historyCursor = -1;
    if (window.state?.playbackSource === 'voidwave') {
      const currentTrack = (window.state.library || []).find(track => String(track.id) === String(window.state.currentTrackId));
      window.state.playbackSource = 'library';
      window.state.playbackList = [...(window.state.library || [])];
      window.state.playbackIndex = currentTrack ? window.state.playbackList.findIndex(track => track.id === currentTrack.id) : -1;
      window.state.playbackShuffledList = [];
      window.state.playbackShuffledIndex = -1;
      window.Playlists?.updatePlayingHighlight?.();
      window.PlaybackSourceBanner?.sync?.();
    }
    this._syncNowPlaying();
  }

  notifyExternalPlayback(sourceId) {
    const source = String(sourceId || '');
    if (!source || source === 'voidwave') return;
    this.sessionActive = false;
    this.sessionProfile = null;
    this.sessionTracks = [];
    this.cursor = 0;
    this.historyTracks = [];
    this.historyCursor = -1;
    this._syncNowPlaying();
  }

  getActiveName() {
    return this._profileName(this.sessionProfile || this._getProfile(this.sessionProfileId));
  }

  activate() {
    if (!this.root || this.isVisible) return;
    this.isVisible = true;
    this.root.classList.remove('hidden', 'vw-page-leaving');
    document.querySelectorAll('#sidebar-music-view .nav-item, #sidebar-music-view .playlist-item').forEach(item => {
      item.classList.remove('active');
      item.removeAttribute('aria-current');
    });
    this.navItem?.classList.add('active');
    this.navItem?.setAttribute('aria-current', 'page');
    document.getElementById('btn-mode-settings')?.classList.remove('active');

    document.getElementById('main-header-bar')?.classList.add('hidden');
    document.getElementById('playback-source-banner')?.classList.add('hidden');
    document.getElementById('library-tabs')?.classList.add('hidden');
    document.getElementById('tracklist-view')?.classList.add('hidden');
    document.getElementById('library-grid-view')?.classList.add('hidden');
    document.getElementById('settings-view-container')?.classList.add('hidden');
    document.getElementById('empty-state')?.classList.add('hidden');

    this.draft = this._copyProfile(this._getStoredData().builderProfile || this._emptyBuilderProfile());
    if (this.root.querySelector('.vw-shell')) {
      this._syncDraftControls();
      this._syncProfileCards();
      this._syncGenreSelection();
      this._syncNowPlaying();
    } else {
      this.render();
    }
    requestAnimationFrame(() => this.root?.classList.add('vw-page-entering'));
  }

  deactivate() {
    if (!this.isVisible || !this.root) return;
    this.isVisible = false;
    this.root.classList.remove('vw-page-entering');
    this.root.classList.add('vw-page-leaving');
    this.navItem?.classList.remove('active');
    this.navItem?.removeAttribute('aria-current');

    const activeNav = String(window.state?.activeNav || 'library');
    const isLibrary = activeNav === 'library';
    const isSettingsVisible = !document.getElementById('settings-view-container')?.classList.contains('hidden');
    const libraryTabs = document.getElementById('library-tabs');
    const tracklist = document.getElementById('tracklist-view');
    const grid = document.getElementById('library-grid-view');
    const header = document.getElementById('main-header-bar');

    if (!isSettingsVisible) {
      header?.classList.remove('hidden');
      if (isLibrary) {
        const currentView = window.LibraryViews?.currentView || 'tracks';
        libraryTabs?.classList.remove('hidden');
        if (currentView === 'tracks') {
          tracklist?.classList.remove('hidden');
          grid?.classList.add('hidden');
        } else {
          tracklist?.classList.add('hidden');
          grid?.classList.remove('hidden');
        }
      } else {
        libraryTabs?.classList.add('hidden');
        tracklist?.classList.remove('hidden');
        grid?.classList.add('hidden');
      }
    }

    document.querySelectorAll('#sidebar-music-view .nav-item, #sidebar-music-view .playlist-item').forEach(item => item.classList.remove('active'));
    if (isLibrary) document.getElementById('nav-library')?.classList.add('active');
    else document.querySelector(`#playlists-container .playlist-item[data-id="${CSS.escape(activeNav)}"]`)?.classList.add('active');

    window.PlaybackSourceBanner?.sync?.();
    window.Search?.syncContext?.();
    window.LibraryViews?._queueScrollTopUpdate?.();

    const finish = () => {
      this.root?.classList.add('hidden');
      this.root?.classList.remove('vw-page-leaving');
    };
    if (document.body.classList.contains('no-transitions') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      finish();
    } else {
      this.root.addEventListener('animationend', event => {
        if (event.target === this.root && event.animationName === 'vw-page-out') finish();
      }, { once: true });
      setTimeout(finish, 260);
    }
  }

  _dropdownMarkup(id, value, options) {
    const selected = options.find(option => option.value === value) || options[0];
    const optionMarkup = options.map(option => `<button type="button" class="vw-dropdown-option ${option.value === selected.value ? 'is-selected' : ''}" role="option" aria-selected="${option.value === selected.value}" data-vw-action="choose-option" data-vw-select-id="${this._escape(id)}" data-vw-value="${this._escape(option.value)}">${this._escape(option.label)}</button>`).join('');
    return `<div class="vw-custom-select" data-vw-select="${this._escape(id)}"><button type="button" class="vw-select-trigger" data-vw-action="toggle-dropdown" data-vw-select-id="${this._escape(id)}" aria-haspopup="listbox" aria-expanded="false"><span class="vw-custom-select-value">${this._escape(selected?.label || '')}</span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 6 4.5 4 4.5-4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="vw-dropdown-menu" role="listbox">${optionMarkup}</div></div>`;
  }

  render() {
    if (!this.root) return;
    const profile = this.draft || this._copyProfile(this._getProfile());
    const libraryCount = window.state?.library?.length || 0;
    const builderExpanded = Boolean(this._getStoredData().builderExpanded);
    const genres = this._libraryGenres();
    const sourceOptions = this._getSourceOptions();
    const tempoOptions = [
      { value: 'any', label: this._t('vw_tempo_any', 'Any tempo') },
      { value: 'slow', label: this._t('vw_tempo_slow', 'Slow') },
      { value: 'steady', label: this._t('vw_tempo_steady', 'Steady') },
      { value: 'fast', label: this._t('vw_tempo_fast', 'Fast') }
    ];
    const discoveryOptions = [
      { value: 'balanced', label: this._t('vw_discovery_balanced', 'Balanced') },
      { value: 'familiar', label: this._t('vw_discovery_familiar', 'Familiar tracks') },
      { value: 'forgotten', label: this._t('vw_discovery_forgotten', 'Rediscover forgotten music') }
    ];
    const modes = this.presets.map(item => {
      const isActive = item.id === this.selectedProfileId;
      return `<button type="button" class="vw-preset-card ${isActive ? 'is-selected' : ''}" data-vw-action="select-profile" data-profile-id="${this._escape(item.id)}" aria-pressed="${isActive}">
        <span class="vw-preset-symbol" aria-hidden="true">${item.symbol}</span>
        <span class="vw-preset-copy"><strong>${this._escape(this._profileName(item))}</strong><small>${this._escape(this._t(item.descriptionKey, 'Ready-made listening mode'))}</small></span>
        <span class="vw-preset-check" aria-hidden="true">${isActive ? '✓' : '＋'}</span>
      </button>`;
    }).join('');
    const customProfiles = this._getStoredData().customProfiles;
    const customCards = customProfiles.map(item => {
      const active = item.id === this.selectedProfileId;
      return `<button type="button" class="vw-preset-card vw-custom-profile ${active ? 'is-selected' : ''}" data-vw-action="select-profile" data-profile-id="${this._escape(item.id)}" aria-pressed="${active}">
        <span class="vw-preset-symbol" aria-hidden="true">${this._escape(item.symbol || '◌')}</span>
        <span class="vw-preset-copy"><strong>${this._escape(this._profileName(item))}</strong><small>${this._escape(this._t('vw_custom_profile', 'Your saved frequency'))}</small></span>
        <span class="vw-preset-check" aria-hidden="true">${active ? '✓' : '＋'}</span>
      </button>`;
    }).join('');
    const includeChips = genres.length ? genres.map(genre => {
      const active = (profile.includeGenres || []).some(item => this._normalize(item) === this._normalize(genre));
      return `<button type="button" class="vw-genre-chip ${active ? 'is-active' : ''}" data-vw-action="toggle-genre" data-genre-type="include" data-genre="${this._escape(genre)}" aria-pressed="${active}">${this._escape(this._genreLabel(genre))}</button>`;
    }).join('') : `<span class="vw-empty-hint">${this._escape(this._t('vw_no_genres', 'No genre tags found in this library yet.'))}</span>`;
    const excludeChips = genres.length ? genres.map(genre => {
      const active = (profile.excludeGenres || []).some(item => this._normalize(item) === this._normalize(genre));
      return `<button type="button" class="vw-genre-chip vw-genre-exclude ${active ? 'is-active' : ''}" data-vw-action="toggle-genre" data-genre-type="exclude" data-genre="${this._escape(genre)}" aria-pressed="${active}">${this._escape(this._genreLabel(genre))}</button>`;
    }).join('') : `<span class="vw-empty-hint">${this._escape(this._t('vw_no_genres', 'No genre tags found in this library yet.'))}</span>`;
    const nowTrack = this._getNowPlayingTrack();

    this.root.innerHTML = `
      <div class="vw-shell">
        <div class="vw-page-content">
          <header class="vw-hero">
            <div class="vw-hero-copy">
              <div class="vw-eyebrow"><span class="vw-eyebrow-mark">O</span> ORPHIRA <span class="vw-eyebrow-divider">/</span> ${this._escape(this._t('vw_personal_audio', 'PERSONAL AUDIO'))}</div>
              <h1>VOID<span>WAVE</span></h1>
              <p class="vw-hero-tagline">${this._escape(this._t('vw_tagline', 'Your music. Your frequency.'))}</p>
              <p class="vw-hero-description">${this._escape(this._t('vw_intro', 'Choose a mood. Press play.'))}</p>
              <div class="vw-hero-meta"><span>${this._escape(this._t('vw_library_tracks', '{count} tracks', { count: libraryCount.toLocaleString() }))}</span></div>
            </div>
            <div class="vw-orbit-art" aria-hidden="true"><div class="vw-orbit-glow"></div><div class="vw-orbit-wave">${Array.from({ length: 25 }, (_, index) => `<i style="--bar:${5 + ((index * 13 + 7) % 17)}px;--delay:${(index % 7) * -0.11}s"></i>`).join('')}</div></div>
          </header>

          <section class="vw-now-card" aria-live="polite">
            <div class="vw-now-art"><img id="vw-now-cover" class="vw-now-cover" alt="" draggable="false"><span class="vw-now-art-letter">${nowTrack ? this._escape((nowTrack.title || '♪').slice(0, 1).toUpperCase()) : 'V'}</span></div>
            <div class="vw-now-details">
              <div class="vw-section-kicker">${this._escape(this._t('vw_now_tuning', 'NOW PLAYING'))}</div>
              <h2 id="vw-now-title">${this._escape(nowTrack?.title || this._t('vw_ready_title', 'Find your frequency'))}</h2>
              <p id="vw-now-artist">${this._escape(nowTrack?.artist || this._t('vw_ready_desc', 'Choose a mood. VOIDWAVE will take it from here.'))}</p>
              <div class="vw-now-mode"><span id="vw-now-mode">${this._escape(this.sessionActive ? this._t('vw_streaming', 'Playing') : this._t('vw_standby', 'Ready'))}</span><b id="vw-now-profile">${this._escape(this.sessionActive ? this.getActiveName() : this._profileName(this._getProfile()))}</b></div>
            </div>
            <div class="vw-now-actions">
              <button type="button" class="vw-primary-button" data-vw-action="start"><span class="vw-button-play">▶</span>${this._escape(this._t('vw_start_wave', 'Start wave'))}</button>
              <button type="button" class="vw-secondary-button ${this.sessionActive ? '' : 'is-muted'}" data-vw-action="stop" ${this.sessionActive ? '' : 'disabled'}>${this._escape(this._t('vw_stop_wave', 'Stop'))}</button>
            </div>
            <div class="vw-feedback-row ${this._isCurrentWaveTrack(nowTrack) ? 'is-visible' : ''}" id="vw-feedback-row">
              <span>${this._escape(this._t('vw_shape_wave', 'Shape this wave'))}</span>
              <button type="button" data-vw-action="feedback" data-feedback="more" title="${this._escape(this._t('vw_more_title', 'More like this'))}">＋ ${this._escape(this._t('vw_more', 'More like this'))}</button>
              <button type="button" data-vw-action="feedback" data-feedback="less" title="${this._escape(this._t('vw_less_title', 'Less like this'))}">− ${this._escape(this._t('vw_less', 'Less like this'))}</button>
              <button type="button" data-vw-action="feedback" data-feedback="exclude">⊘ ${this._escape(this._t('vw_exclude', 'Not for this wave'))}</button>
              <button type="button" data-vw-action="feedback" data-feedback="anchor">◇ ${this._escape(this._t('vw_anchor', 'Find similar'))}</button>
            </div>
          </section>

          <section class="vw-section">
            <div class="vw-section-heading"><div><div class="vw-section-kicker">${this._escape(this._t('vw_choose_frequency', 'CHOOSE A FREQUENCY'))}</div><h2>${this._escape(this._t('vw_presets_title', 'What are you in the mood for?'))}</h2><p>${this._escape(this._t('vw_presets_desc', 'Start with a ready-made profile, then shape it to your taste.'))}</p></div></div>
            <div class="vw-preset-grid">${modes}${customCards}</div>
          </section>

          <section class="vw-builder-section ${builderExpanded ? 'is-open' : ''}" aria-expanded="${builderExpanded ? 'true' : 'false'}">
            <div class="vw-section-heading vw-builder-heading"><div><div class="vw-section-kicker">${this._escape(this._t('vw_builder_kicker', 'MAKE IT YOURS'))}</div><h2>${this._escape(this._t('vw_builder_title', 'My frequency'))}</h2></div><button type="button" class="vw-builder-toggle" data-vw-action="toggle-builder" aria-controls="vw-builder-panel" aria-expanded="${builderExpanded ? 'true' : 'false'}"><span>${this._escape(this._t('vw_customize_frequency', 'Customize'))}</span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 6 4.5 4 4.5-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>
            <div class="vw-builder-card" id="vw-builder-panel" aria-hidden="${builderExpanded ? 'false' : 'true'}" ${builderExpanded ? '' : 'inert'}>
              <div class="vw-builder-top"><div><span class="vw-builder-live-mark">◈</span><div><strong>${this._escape(this._t('vw_draft_title', 'Wave studio'))}</strong><small>${this._escape(this._t('vw_draft_subtitle', 'Fine-tune your wave'))}</small></div></div><span class="vw-draft-name">${this._escape(this._t('vw_my_frequency', 'My frequency'))}</span></div>
              <div class="vw-builder-grid">
                <div class="vw-control-column">
                  <label class="vw-control-label" for="vw-energy-range"><span>${this._escape(this._t('vw_energy', 'Energy'))}</span><strong id="vw-energy-value">${Math.round(profile.energy)}%</strong></label>
                  <input id="vw-energy-range" class="vw-range" type="range" min="0" max="100" step="1" value="${Math.round(profile.energy)}">
                  <div class="vw-range-labels"><span>${this._escape(this._t('vw_energy_calm', 'Calm'))}</span><span>${this._escape(this._t('vw_energy_intense', 'Intense'))}</span></div>
                  <div class="vw-control-field"><span class="vw-control-label">${this._escape(this._t('vw_tempo', 'Tempo'))}</span>${this._dropdownMarkup('tempo', profile.tempo, tempoOptions)}</div>
                  <div class="vw-control-field"><span class="vw-control-label">${this._escape(this._t('vw_discovery', 'Discovery'))}</span>${this._dropdownMarkup('discovery', profile.discovery, discoveryOptions)}</div>
                  <div class="vw-control-field"><span class="vw-control-label">${this._escape(this._t('vw_source', 'Music source'))}</span>${this._dropdownMarkup('source', profile.source || 'library', sourceOptions)}</div>
                  <button type="button" class="vw-switch-row" role="switch" aria-checked="${profile.strictGenres ? 'true' : 'false'}" data-vw-action="toggle-strict"><span><strong>${this._escape(this._t('vw_strict_genres', 'Use preferred genres only'))}</strong><small>${this._escape(this._t('vw_strict_hint', 'Only use the genres selected above'))}</small></span><i class="vw-switch-track"><b></b></i></button>
                </div>
                <div class="vw-genre-columns">
                  <div class="vw-genre-group"><div class="vw-genre-heading"><strong>${this._escape(this._t('vw_prefer_genres', 'Prefer genres'))}</strong><small>${this._escape(this._t('vw_prefer_hint', 'Increase the chance'))}</small></div><div class="vw-genre-chips">${includeChips}</div></div>
                  <div class="vw-genre-group"><div class="vw-genre-heading"><strong>${this._escape(this._t('vw_exclude_genres', 'Never play'))}</strong><small>${this._escape(this._t('vw_exclude_hint', 'Hard exclusions'))}</small></div><div class="vw-genre-chips">${excludeChips}</div></div>
                  <p class="vw-data-note">ⓘ ${this._escape(this._t('vw_metadata_note', 'Genre and tempo matching use tags stored in your local files. Untagged tracks remain possible unless you enable preferred genres only.'))}</p>
                </div>
              </div>
              <div class="vw-builder-footer"><label class="vw-save-profile-field"><span>${this._escape(this._t('vw_profile_name', 'Save this profile as'))}</span><input id="vw-profile-name" type="text" maxlength="42" placeholder="${this._escape(this._t('vw_profile_name_placeholder', 'e.g. Night drive'))}"></label><div class="vw-builder-actions"><button type="button" class="vw-secondary-button" data-vw-action="reset-draft">${this._escape(this._t('vw_reset', 'Reset'))}</button><button type="button" class="vw-secondary-button" data-vw-action="save-profile">${this._escape(this._t('vw_save_profile', 'Save profile'))}</button><button type="button" class="vw-primary-button" data-vw-action="play-draft">${this._escape(this._t('vw_play_custom', 'Play this wave'))}</button></div></div>
            </div>
          </section>

        </div>
      </div>`;

    this._syncNowPlaying();
  }

  _getNowPlayingTrack() {
    const id = window.state?.currentTrackId;
    return (window.state?.library || []).find(track => String(track.id) === String(id))
      || (window.state?.playbackList || []).find(track => String(track.id) === String(id))
      || (window.state?.queue || []).find(track => String(track.id) === String(id))
      || null;
  }

  _isCurrentWaveTrack(track = this._getNowPlayingTrack()) {
    if (!this.sessionActive || !track?.id) return false;
    return this.sessionTracks.some(item => String(item.id) === String(track.id));
  }

  _explainTrack(track, profile) {
    if (!track || !profile) return this._t('vw_why_empty', 'Each selection is built from local tags, tempo and your listening history.');
    const reasons = [];
    const genres = this._trackGenres(track);
    const matches = (profile.includeGenres || []).filter(genre => this._genreMatches(genres, genre));
    if (matches.length) reasons.push(this._t('vw_reason_genre', 'genre: {genre}', { genre: matches.slice(0, 2).join(', ') }));
    const bpm = Number(track.bpm || track.tempo || 0);
    if (bpm > 0) reasons.push(this._t('vw_reason_tempo', '{bpm} BPM fits your tempo range', { bpm: Math.round(bpm) }));
    const energy = this._trackEnergy(track);
    if (energy !== null) reasons.push(this._t('vw_reason_energy', 'energy estimate: {energy}%', { energy: Math.round(energy) }));
    if (profile.discovery === 'forgotten' && !(this.trackStats.get(String(track.id))?.plays)) reasons.push(this._t('vw_reason_unplayed', 'not played before'));
    if (!reasons.length) return this._t('vw_reason_general', 'A close match for the frequency you selected.');
    return `${this._t('vw_why_prefix', 'Selected because')} ${reasons.join(' — ')}.`;
  }

  _handleClick(event) {
    const button = event.target.closest?.('[data-vw-action]');
    if (!button || !this.root?.contains(button)) return;
    const action = button.dataset.vwAction;

    if (action === 'select-profile') {
      const id = button.dataset.profileId;
      if (!id) return;
      // Presets are independent one-click modes. They never rewrite the My Frequency draft.
      this.selectedProfileId = id;
      this._getStoredData().selectedProfileId = id;
      this._saveStoredData();
      this._syncProfileCards();
      this.start(id);
    } else if (action === 'toggle-builder') {
      const section = this.root.querySelector('.vw-builder-section');
      if (!section) return;
      const expanded = !section.classList.contains('is-open');
      section.classList.toggle('is-open', expanded);
      section.setAttribute('aria-expanded', String(expanded));
      button.setAttribute('aria-expanded', String(expanded));
      const panel = section.querySelector('#vw-builder-panel');
      if (panel) {
        panel.setAttribute('aria-hidden', String(!expanded));
        panel.inert = !expanded;
      }
      this._getStoredData().builderExpanded = expanded;
      this._saveStoredData();
    } else if (action === 'toggle-dropdown') {
      const id = button.dataset.vwSelectId;
      const select = this.root.querySelector(`[data-vw-select="${CSS.escape(id || '')}"]`);
      const wasOpen = select?.classList.contains('is-open');
      this.root.querySelectorAll('.vw-custom-select.is-open').forEach(item => item.classList.remove('is-open'));
      this.root.querySelectorAll('.vw-select-trigger[aria-expanded="true"]').forEach(item => item.setAttribute('aria-expanded', 'false'));
      if (select && !wasOpen) {
        select.classList.add('is-open');
        button.setAttribute('aria-expanded', 'true');
      }
    } else if (action === 'choose-option') {
      const id = button.dataset.vwSelectId;
      const value = button.dataset.vwValue;
      const key = ({ tempo: 'tempo', discovery: 'discovery', source: 'source' })[id];
      if (!key || !this.draft) return;
      this.draft[key] = value;
      this.root.querySelectorAll('.vw-custom-select.is-open').forEach(item => item.classList.remove('is-open'));
      this._syncDraftControls();
      this._saveBuilderDraft();
    } else if (action === 'toggle-strict') {
      if (!this.draft) return;
      this.draft.strictGenres = !this.draft.strictGenres;
      this._syncDraftControls();
      this._saveBuilderDraft();
    } else if (action === 'start') {
      this.start(this.selectedProfileId);
    } else if (action === 'stop') {
      this.stopPlaybackSession();
    } else if (action === 'toggle-genre') {
      const genre = button.dataset.genre;
      const type = button.dataset.genreType;
      if (!genre || !['include', 'exclude'].includes(type)) return;
      const category = this._genreCategory(genre);
      const key = type === 'include' ? 'includeGenres' : 'excludeGenres';
      const otherKey = type === 'include' ? 'excludeGenres' : 'includeGenres';
      const current = this.draft?.[key] || [];
      const exists = current.some(item => this._genreCategory(item) === category);
      this.draft[key] = exists
        ? current.filter(item => this._genreCategory(item) !== category)
        : [...current.filter(item => this._genreCategory(item) !== category), category];
      this.draft[otherKey] = (this.draft[otherKey] || []).filter(item => this._genreCategory(item) !== category);
      this._syncGenreSelection();
      this._saveBuilderDraft();
    } else if (action === 'reset-draft') {
      this.draft = this._emptyBuilderProfile();
      this._saveBuilderDraft();
      this._syncDraftControls();
      this._syncGenreSelection();
    } else if (action === 'save-profile') {
      this._saveDraftAsProfile();
    } else if (action === 'play-draft') {
      // My Frequency has its own identity and feedback history, unrelated to presets.
      const profile = this._copyProfile(this.draft || this._emptyBuilderProfile());
      profile.id = 'my-frequency';
      this.startWithProfile(profile, 'my-frequency');
    } else if (action === 'feedback') {
      this._applyFeedback(button.dataset.feedback);
    }
  }

  _profileCardMarkup(profile, active = false) {
    return `<button type="button" class="vw-preset-card vw-custom-profile ${active ? 'is-selected' : ''}" data-vw-action="select-profile" data-profile-id="${this._escape(profile.id)}" aria-pressed="${active}">
      <span class="vw-preset-symbol" aria-hidden="true">${this._escape(profile.symbol || '◇')}</span>
      <span class="vw-preset-copy"><strong>${this._escape(this._profileName(profile))}</strong><small>${this._escape(this._t('vw_custom_profile', 'Your saved frequency'))}</small></span>
      <span class="vw-preset-check" aria-hidden="true">${active ? '✓' : '＋'}</span>
    </button>`;
  }

  _syncProfileCards() {
    this.root?.querySelectorAll('[data-vw-action="select-profile"]').forEach(card => {
      const active = card.dataset.profileId === this.selectedProfileId;
      card.classList.toggle('is-selected', active);
      card.setAttribute('aria-pressed', String(active));
      const check = card.querySelector('.vw-preset-check');
      if (check) check.textContent = active ? '✓' : '＋';
    });
  }

  _syncDraftControls() {
    if (!this.root || !this.draft) return;
    const profile = this.draft;
    const energy = this.root.querySelector('#vw-energy-range');
    const energyValue = this.root.querySelector('#vw-energy-value');
    if (energy) energy.value = String(Math.round(profile.energy));
    if (energyValue) energyValue.textContent = `${Math.round(profile.energy)}%`;
    const values = { tempo: profile.tempo, discovery: profile.discovery, source: profile.source || 'library' };
    Object.entries(values).forEach(([id, value]) => {
      const select = this.root.querySelector(`[data-vw-select="${id}"]`);
      if (!select) return;
      const option = Array.from(select.querySelectorAll('.vw-dropdown-option')).find(item => item.dataset.vwValue === value);
      const label = select.querySelector('.vw-custom-select-value');
      if (label && option) label.textContent = option.textContent;
      select.querySelectorAll('.vw-dropdown-option').forEach(item => {
        const active = item.dataset.vwValue === value;
        item.classList.toggle('is-selected', active);
        item.setAttribute('aria-selected', String(active));
      });
      select.classList.remove('is-open');
      select.querySelector('.vw-select-trigger')?.setAttribute('aria-expanded', 'false');
    });
    const strict = this.root.querySelector('[data-vw-action="toggle-strict"]');
    if (strict) {
      strict.classList.toggle('is-enabled', Boolean(profile.strictGenres));
      strict.setAttribute('aria-checked', String(Boolean(profile.strictGenres)));
    }
    const name = this.root.querySelector('.vw-draft-name');
    if (name) name.textContent = this._t('vw_my_frequency', 'My frequency');
  }

  _syncGenreSelection() {
    if (!this.root || !this.draft) return;
    const preferred = new Set(this.draft.includeGenres || []);
    const excluded = new Set(this.draft.excludeGenres || []);
    this.root.querySelectorAll('[data-vw-action="toggle-genre"]').forEach(button => {
      const genre = button.dataset.genre;
      const type = button.dataset.genreType;
      const active = type === 'include' ? preferred.has(genre) : excluded.has(genre);
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  _handleInput(event) {
    if (event.target?.id === 'vw-energy-range') {
      const value = Number(event.target.value);
      if (this.draft) this.draft.energy = value;
      const output = this.root.querySelector('#vw-energy-value');
      if (output) output.textContent = `${Math.round(value)}%`;
      this._saveBuilderDraft();
    }
  }

  _handleChange(event) {
    const target = event.target;
    if (!target || !this.draft) return;
    if (target.id === 'vw-energy-range') {
      this.draft.energy = Number(target.value);
      this._saveBuilderDraft();
    }
  }

  _saveDraftAsProfile() {
    const input = this.root?.querySelector('#vw-profile-name');
    const name = input?.value.trim();
    if (!name) {
      input?.focus();
      window.Toast?.warning?.(this._t('vw_name_required', 'Enter a name for your profile first.'));
      return;
    }
    const stored = this._getStoredData();
    const profile = this._copyProfile(this.draft || this._getProfile());
    profile.id = `custom-${Date.now().toString(36)}`;
    profile.name = name;
    profile.nameKey = '';
    profile.symbol = '◇';
    stored.customProfiles.push(profile);
    stored.selectedProfileId = profile.id;
    this.selectedProfileId = profile.id;
    this.draft = this._copyProfile(profile);
    stored.builderProfile = this._copyProfile(this.draft);
    this._saveStoredData();
    const grid = this.root?.querySelector('.vw-preset-grid');
    if (grid) grid.insertAdjacentHTML('beforeend', this._profileCardMarkup(profile, true));
    this._syncProfileCards();
    this._syncDraftControls();
    this._syncGenreSelection();
    const nameField = this.root?.querySelector('#vw-profile-name');
    if (nameField) nameField.value = '';
    window.Toast?.success?.(this._t('vw_profile_saved', 'Your wave profile has been saved.'));
  }

  async startWithProfile(profile, profileId = 'custom-draft') {
    if (!window.state?.library?.length) {
      window.Toast?.warning?.(this._t('vw_no_library', 'Add music to your library before starting VOIDWAVE.'));
      return;
    }
    await this._loadLocalHistory();
    profile.id = profileId;
    let tracks = this._buildBatch(profile, 12, this.recentTrackIds.slice(-16));
    if (!tracks.length) tracks = this._buildBatch(profile, 12, []);
    if (!tracks.length) {
      window.Toast?.warning?.(this._t('vw_no_matches', 'No tracks match this wave. Change the genre exclusions or settings.'));
      return;
    }
    this.sessionActive = true;
    this.sessionProfileId = profileId;
    this.sessionProfile = this._copyProfile(profile);
    this.sessionTracks = tracks;
    this.cursor = 0;
    this.historyTracks = [];
    this.historyCursor = -1;
    this._rememberTrack(tracks[0]);
    this._syncNowPlaying();
    await window.State?.playTrack?.(tracks[0], false, 'voidwave', tracks);
    this._syncNowPlaying();
  }

  _applyFeedback(kind) {
    const track = this._getNowPlayingTrack();
    if (!this._isCurrentWaveTrack(track)) return;
    const feedback = this._feedbackFor(this.sessionProfileId);
    const id = String(track.id);
    if (kind === 'more') {
      feedback.more = [...new Set([...feedback.more, id])].slice(-24);
      feedback.less = feedback.less.filter(item => item !== id);
      window.Toast?.success?.(this._t('vw_feedback_more_saved', 'This sound will appear more often in this wave.'));
    } else if (kind === 'less') {
      feedback.less = [...new Set([...feedback.less, id])].slice(-24);
      feedback.more = feedback.more.filter(item => item !== id);
      window.Toast?.info?.(this._t('vw_feedback_less_saved', 'This sound will appear less often in this wave.'));
    } else if (kind === 'exclude') {
      feedback.excluded = [...new Set([...feedback.excluded, id])];
      window.Toast?.info?.(this._t('vw_feedback_excluded', 'This track is excluded from this profile.'));
      this.playNext();
    } else if (kind === 'anchor') {
      feedback.anchorTrackId = id;
      window.Toast?.success?.(this._t('vw_feedback_anchor_saved', 'The wave will look for tracks with a similar sound.'));
    } else return;
    this._saveStoredData();
    this._syncNowPlaying();
  }

  _bindAudioUpdates() {
    const audio = window.AudioEngine?.audioElement;
    if (!audio || this.audioBoundElement === audio) return;
    this.audioBoundElement = audio;
    audio.addEventListener('loadedmetadata', () => this._syncNowPlaying());
    audio.addEventListener('play', () => this._syncNowPlaying());
  }

  _syncNowPlaying() {
    if (!this.root) return;
    const track = this._getNowPlayingTrack();
    const title = this.root.querySelector('#vw-now-title');
    const artist = this.root.querySelector('#vw-now-artist');
    const mode = this.root.querySelector('#vw-now-mode');
    const profile = this.root.querySelector('#vw-now-profile');
    const feedback = this.root.querySelector('#vw-feedback-row');
    const why = this.root.querySelector('#vw-why-track');
    if (title) title.textContent = track?.title || this._t('vw_ready_title', 'Find your frequency');
    if (artist) artist.textContent = track?.artist || this._t('vw_ready_desc', 'Choose a mood. VOIDWAVE will take it from here.');
    if (mode) mode.textContent = this.sessionActive ? this._t('vw_streaming', 'STREAMING') : this._t('vw_standby', 'STANDING BY');
    if (profile) profile.textContent = this.sessionActive ? this.getActiveName() : this._profileName(this._getProfile());
    if (feedback) feedback.classList.toggle('is-visible', this._isCurrentWaveTrack(track));
    if (why) why.textContent = this.sessionActive ? this._explainTrack(track, this.sessionProfile) : this._t('vw_why_empty', 'Each selection is built from local tags, tempo and your listening history.');
    const letter = this.root.querySelector('.vw-now-art-letter');
    const cover = this.root.querySelector('#vw-now-cover');
    if (letter) letter.textContent = track ? String(track.title || '♪').slice(0, 1).toUpperCase() : 'V';
    if (cover) {
      const coverUrl = track?.coverPath ? `media://${encodeURIComponent(track.coverPath)}` : '';
      if (coverUrl && cover.dataset.coverPath !== coverUrl) {
        cover.dataset.coverPath = coverUrl;
        cover.onload = () => { cover.classList.add('is-loaded'); letter?.classList.add('is-hidden'); };
        cover.onerror = () => { cover.classList.remove('is-loaded'); letter?.classList.remove('is-hidden'); };
        cover.src = coverUrl;
      } else if (!coverUrl) {
        cover.removeAttribute('src');
        cover.dataset.coverPath = '';
        cover.classList.remove('is-loaded');
        letter?.classList.remove('is-hidden');
      }
      if (coverUrl && cover.complete && cover.naturalWidth > 0) {
        cover.classList.add('is-loaded');
        letter?.classList.add('is-hidden');
      }
    }
    const stopButton = this.root.querySelector('[data-vw-action="stop"]');
    if (stopButton) {
      stopButton.disabled = !this.sessionActive;
      stopButton.classList.toggle('is-muted', !this.sessionActive);
    }
    const startButton = this.root.querySelector('[data-vw-action="start"]');
    if (startButton) startButton.classList.toggle('is-playing', this.sessionActive);
  }
}

window.Voidwave = new VoidwaveManager();
