/** Library inventory analytics. Unlike listening statistics, this view describes indexed files and tags. */
class LibraryStatisticsManager {
  _t(key, fallback = '') {
    const value = window.i18n?.t?.(key);
    return value && value !== key ? value : (fallback || key);
  }
  _norm(value) { return String(value || '').normalize('NFKC').trim().toLocaleLowerCase(); }
  _path(track) { return String(track?.path || track?.filePath || ''); }
  _duration(track) {
    const value = Number(track?.duration ?? track?.durationSec ?? track?.length ?? 0);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }
  _year(track) {
    const raw = track?.year ?? track?.releaseYear ?? track?.date ?? track?.releaseDate ?? track?.originalYear;
    const match = String(raw ?? '').match(/(?:18|19|20)\d{2}/);
    return match ? Number(match[0]) : 0;
  }
  _artist(track) { return String(track?.albumArtist || track?.artist || track?.performer || '').split(/[;,/]/)[0].trim(); }
  _extension(track) {
    const match = this._path(track).match(/\.([a-z0-9]{2,6})$/i);
    return (match?.[1] || String(track?.format || track?.codec || 'Unknown')).toUpperCase();
  }
  _formatDuration(seconds) {
    const value = Math.max(0, Math.round(Number(seconds) || 0));
    const hours = Math.floor(value / 3600); const minutes = Math.floor((value % 3600) / 60);
    return hours ? `${hours} h ${minutes} min` : `${minutes} min`;
  }
  _aggregate() {
    const tracks = (window.state?.library || []).filter(track => track && !track.isSectionHeader);
    const playlists = (window.state?.playlists || []).filter(item => item && !item.smartGenerated);
    const artists = new Map(), albums = new Map(), genres = new Map(), formats = new Map(), decades = new Map(), folders = new Set(), bitrates = new Map(), sampleRates = new Map(), bitDepths = new Map(), channels = new Map(), audioTypes = new Map(), durationBands = new Map();
    const missing = { title: 0, artist: 0, album: 0, year: 0, genre: 0, path: 0 };
    const possibleDuplicates = new Map();
    let totalSeconds = 0, totalBytes = 0, bitrateSum = 0, bitrateCount = 0;
    for (const track of tracks) {
      const title = String(track.title || track.name || '').trim();
      const artist = this._artist(track);
      const album = String(track.album || '').trim();
      const genre = String(track.genre || track.genres || '').split(/[;,/]/)[0].trim();
      const path = this._path(track);
      const year = this._year(track);
      const duration = this._duration(track);
      totalSeconds += duration;
      if (!title || /^unknown track$/i.test(title)) missing.title++;
      if (!artist || /^unknown artist$/i.test(artist)) missing.artist++;
      if (!album || /^unknown album$/i.test(album)) missing.album++;
      if (!year) missing.year++;
      if (!genre) missing.genre++;
      if (!path) missing.path++;
      if (path) folders.add(path.replace(/[\\/][^\\/]+$/, ''));
      const size = Number(track.fileSize ?? track.sizeBytes ?? track.size ?? 0);
      if (Number.isFinite(size) && size > 0) totalBytes += size;
      if (artist) artists.set(artist, (artists.get(artist) || 0) + 1);
      if (album) {
        const key = `${this._norm(artist)}|${this._norm(album)}`;
        const existing = albums.get(key) || { name: album, artist, tracks: 0, seconds: 0, years: [] };
        existing.tracks++; existing.seconds += duration; if (year) existing.years.push(year); albums.set(key, existing);
      }
      if (genre) genres.set(genre, (genres.get(genre) || 0) + 1);
      const extension = this._extension(track); formats.set(extension, (formats.get(extension) || 0) + 1);
      if (year) { const decade = `${Math.floor(year / 10) * 10}s`; decades.set(decade, (decades.get(decade) || 0) + 1); }
      const losslessFormats = ['FLAC', 'WAV', 'ALAC', 'APE', 'AIFF', 'WAVPACK'];
      const formatLabel = String(track.container || extension || track.codec || '').toUpperCase();
      const losslessValue = typeof track.lossless === 'boolean' ? track.lossless : losslessFormats.includes(formatLabel) || losslessFormats.includes(String(track.codec || '').toUpperCase());
      const audioType = !formatLabel ? 'Unknown' : losslessValue ? 'Lossless' : 'Lossy';
      audioTypes.set(audioType, (audioTypes.get(audioType) || 0) + 1);
      const channelCount = Number(track.channels ?? track.numberOfChannels ?? 0);
      if (channelCount > 0) {
        const channelLabel = channelCount === 1 ? 'Mono' : channelCount === 2 ? 'Stereo' : `${channelCount} channels`;
        channels.set(channelLabel, (channels.get(channelLabel) || 0) + 1);
      }
      const durationLabel = duration < 180 ? '< 3 min' : duration <= 360 ? '3–6 min' : '> 6 min';
      durationBands.set(durationLabel, (durationBands.get(durationLabel) || 0) + 1);
      const bitrate = Number(track.bitrate ?? track.bitRate ?? track.bps ?? 0);
      if (bitrate > 0) { const kbps = bitrate > 10000 ? Math.round(bitrate / 1000) : Math.round(bitrate); bitrateSum += kbps; bitrateCount++; const bucket = `${Math.round(kbps / 64) * 64} kbps`; bitrates.set(bucket, (bitrates.get(bucket) || 0) + 1); }
      const sr = Number(track.sampleRate ?? track.sample_rate ?? track.sampleRateHz ?? 0);
      if (sr > 0) { const label = `${(sr / 1000).toFixed(1)} kHz`; sampleRates.set(label, (sampleRates.get(label) || 0) + 1); }
      const depth = Number(track.bitDepth ?? track.bitsPerSample ?? track.bit_depth ?? 0);
      if (depth > 0) { const label = `${depth}-bit`; bitDepths.set(label, (bitDepths.get(label) || 0) + 1); }
      if (title && artist) {
        const duplicateKey = `${this._norm(title)}|${this._norm(artist)}|${Math.round(duration / 3)}`;
        possibleDuplicates.set(duplicateKey, (possibleDuplicates.get(duplicateKey) || 0) + 1);
      }
    }
    const sorted = map => [...map.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    return {
      tracks, artists: sorted(artists), albums: [...albums.values()].sort((a,b) => b.tracks-a.tracks || a.name.localeCompare(b.name)),
      genres: sorted(genres), formats: sorted(formats), decades: sorted(decades), folders: folders.size,
      bitrates: sorted(bitrates), sampleRates: sorted(sampleRates), bitDepths: sorted(bitDepths), channels: sorted(channels), audioTypes: sorted(audioTypes), durationBands: sorted(durationBands), missing,
      playlists: playlists.length, totalSeconds, totalBytes, averageBitrate: bitrateCount ? bitrateSum / bitrateCount : 0,
      possibleDuplicates: [...possibleDuplicates.values()].filter(count => count > 1).reduce((sum, count) => sum + count - 1, 0)
    };
  }
  _barSection(title, rows, total, target) {
    const section = document.createElement('section'); section.className = 'libstat-panel';
    const heading = document.createElement('h3'); heading.textContent = title; section.appendChild(heading);
    if (!rows.length) { const empty = document.createElement('p'); empty.className = 'libstat-empty'; empty.textContent = this._t('libstat_no_data', 'No tagged data available.'); section.appendChild(empty); target.appendChild(section); return; }
    const list = document.createElement('div');
    list.className = 'libstat-bar-list';
    list.setAttribute('aria-label', title);
    rows.forEach(item => {
      const row = document.createElement('div'); row.className = 'libstat-bar-row';
      const label = document.createElement('span'); label.textContent = item.name;
      const value = document.createElement('strong'); value.textContent = `${item.count} · ${total ? Math.round(item.count / total * 100) : 0}%`;
      const track = document.createElement('div'); track.className = 'libstat-bar-track';
      const fill = document.createElement('i'); fill.style.width = `${Math.max(1, item.count / Math.max(1, rows[0].count) * 100)}%`; track.appendChild(fill);
      row.append(label, track, value); list.appendChild(row);
    });
    section.appendChild(list);
    target.appendChild(section);
  }
  async render(container, options = {}) {
    if (!container) return;
    const data = this._aggregate();
    container.replaceChildren();
    const root = document.createElement('section'); root.className = 'library-statistics';
    const header = document.createElement('header'); header.className = 'libstat-heading';
    const title = document.createElement('div'); title.innerHTML = `<span class="ls-kicker">ORPHIRA / LIBRARY INTELLIGENCE</span><h2>${this._t('libstat_title', 'Library statistics')}</h2><p>${this._t('libstat_subtitle', 'An inventory of your indexed music files and metadata. No listening history is used here.')}</p>`;
    const refresh = document.createElement('button'); refresh.type = 'button'; refresh.className = 'custom-btn'; refresh.textContent = this._t('libstat_refresh', 'Refresh'); refresh.addEventListener('click', () => this.render(container, options));
    header.append(title, refresh); root.appendChild(header);
    const kpis = document.createElement('div'); kpis.className = 'libstat-kpis';
    const cards = [
      [this._t('libstat_tracks', 'Tracks'), data.tracks.length, 'music'],
      [this._t('libstat_artists', 'Artists'), data.artists.length, 'artist'],
      [this._t('libstat_albums', 'Albums'), data.albums.length, 'disc'],
      [this._t('libstat_total_duration', 'Total duration'), this._formatDuration(data.totalSeconds), 'clock'],
      [this._t('libstat_folders', 'Folders'), data.folders, 'folder'],
      [this._t('libstat_playlists', 'Playlists'), data.playlists, 'list']
    ];
    const kpiIcons = {
      music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
      artist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="7.5" r="3.4"/><path d="M4.8 20c.7-3.6 3.2-5.5 7.2-5.5s6.5 1.9 7.2 5.5"/></svg>',
      disc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.2"/><path d="M12 3v2.2"/></svg>',
      clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/></svg>',
      folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5h7l2 2H21v9.8a1.7 1.7 0 0 1-1.7 1.7H4.7A1.7 1.7 0 0 1 3 18.3z"/></svg>',
      list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r=".8" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r=".8" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r=".8" fill="currentColor" stroke="none"/></svg>'
    };
    cards.forEach(([label, value, glyph]) => {
      const card = document.createElement('div'); card.className = 'libstat-kpi';
      const icon = document.createElement('span'); icon.className = 'libstat-kpi-icon';
      icon.innerHTML = kpiIcons[glyph] || kpiIcons.music;
      const name = document.createElement('span'); name.textContent = label;
      const val = document.createElement('strong'); val.textContent = String(value);
      card.append(icon, name, val); kpis.appendChild(card);
    });
    root.appendChild(kpis);
    const grid = document.createElement('div'); grid.className = 'libstat-grid';
    this._barSection(this._t('libstat_genres', 'Genres'), data.genres, data.tracks.length, grid);
    this._barSection(this._t('libstat_formats', 'File formats'), data.formats, data.tracks.length, grid);
    this._barSection(this._t('libstat_decades', 'Release decades'), data.decades, data.tracks.length, grid);
    this._barSection(this._t('libstat_sample_rates', 'Sample rates'), data.sampleRates, data.tracks.length, grid);
    this._barSection(this._t('libstat_bit_depths', 'Bit depth'), data.bitDepths, data.tracks.length, grid);
    this._barSection(this._t('libstat_bitrate_ranges', 'Bitrate ranges'), data.bitrates, data.tracks.length, grid);
    this._barSection(this._t('libstat_channels', 'Audio channels'), data.channels, data.tracks.length, grid);
    this._barSection(this._t('libstat_audio_type', 'Audio type'), data.audioTypes, data.tracks.length, grid);
    this._barSection(this._t('libstat_duration_ranges', 'Track duration'), data.durationBands, data.tracks.length, grid);
    this._barSection(this._t('libstat_top_artists', 'Largest artist collections'), data.artists, data.tracks.length, grid);
    root.appendChild(grid);
    const quality = document.createElement('section'); quality.className = 'libstat-panel libstat-quality';
    const qualityTitle = document.createElement('h3'); qualityTitle.textContent = this._t('libstat_metadata_quality', 'Metadata quality'); quality.appendChild(qualityTitle);
    const missingTotal = Object.values(data.missing).reduce((sum, value) => sum + value, 0);
    const totalMetadataFields = data.tracks.length * Object.keys(data.missing).length;
    const completeness = totalMetadataFields ? Math.max(0, Math.round((totalMetadataFields - missingTotal) / totalMetadataFields * 100)) : 0;
    const completenessRow = document.createElement('div'); completenessRow.className = 'libstat-completeness';
    const completenessHeading = document.createElement('div'); completenessHeading.className = 'libstat-completeness-heading';
    const completenessLabel = document.createElement('span'); completenessLabel.textContent = this._t('libstat_metadata_coverage', 'Metadata coverage');
    const completenessValue = document.createElement('strong'); completenessValue.textContent = `${completeness}%`;
    completenessHeading.append(completenessLabel, completenessValue);
    const completenessTrack = document.createElement('div'); completenessTrack.className = 'libstat-completeness-track';
    const completenessFill = document.createElement('i'); completenessFill.style.width = `${completeness}%`; completenessTrack.appendChild(completenessFill);
    completenessRow.append(completenessHeading, completenessTrack); quality.appendChild(completenessRow);
    const rows = [
      [this._t('libstat_missing_title', 'Missing title'), data.missing.title],
      [this._t('libstat_missing_artist', 'Missing artist'), data.missing.artist],
      [this._t('libstat_missing_album', 'Missing album'), data.missing.album],
      [this._t('libstat_missing_year', 'Missing release year'), data.missing.year],
      [this._t('libstat_missing_genre', 'Missing genre'), data.missing.genre],
      [this._t('libstat_missing_path', 'Missing file path'), data.missing.path],
      [this._t('libstat_possible_duplicates', 'Possible duplicate entries'), data.possibleDuplicates]
    ];
    rows.forEach(([label, value]) => { const row = document.createElement('div'); row.className = 'libstat-quality-row'; const text = document.createElement('span'); text.textContent = label; const val = document.createElement('strong'); val.textContent = String(value); row.append(text, val); quality.appendChild(row); });
    const foot = document.createElement('small'); foot.textContent = `${this._t('libstat_indexed_total', 'Indexed')}: ${data.tracks.length} · ${this._t('libstat_avg_bitrate', 'Average tagged bitrate')}: ${data.averageBitrate ? `${Math.round(data.averageBitrate)} kbps` : '—'} · ${this._t('libstat_size', 'Known file size')}: ${data.totalBytes ? `${(data.totalBytes / 1073741824).toFixed(2)} GB` : '—'}`; quality.appendChild(foot);
    root.appendChild(quality);
    container.appendChild(root);
  }
}
window.LibraryStatistics = new LibraryStatisticsManager();
