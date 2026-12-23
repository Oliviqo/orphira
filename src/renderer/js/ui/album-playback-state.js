/**
 * ORPHIRA - ALBUM PLAYBACK STATE
 * Единое состояние Play / Pause для всех представлений альбома и артиста.
 */

class AlbumPlaybackStateManager {
  constructor() {
    this.playIcon = `
      <svg class="icon icon-sm" viewBox="0 0 24 24" fill="currentColor">
        <path d="M8.65 6.85C8.65 5.72 9.9 5.04 10.84 5.66L18.1 10.47C19.11 11.14 19.11 12.86 18.1 13.53L10.84 18.34C9.9 18.96 8.65 18.28 8.65 17.15V6.85Z"></path>
      </svg>
    `;

    this.pauseIcon = `
      <svg class="icon icon-sm" viewBox="0 0 24 24" fill="currentColor">
        <rect x="6.5" y="5" width="4" height="14" rx="1.4"></rect>
        <rect x="13.5" y="5" width="4" height="14" rx="1.4"></rect>
      </svg>
    `;
  }

  getCurrentTrackId() {
    return window.state?.currentTrackId ||
      null;
  }

  isPlaying() {
    return Boolean(
      window.AudioEngine
        ?.isActiveAudioPlaying
        ? window.AudioEngine
          .isActiveAudioPlaying()
        : window.AudioEngine
          ?.isPlaying
    );
  }

  /**
   * Возвращает уникальный ключ альбома без префикса источника
   */
  getAlbumKey(album) {
    if (!album || typeof album !== 'object') {
      return '';
    }

    const rawKey =
      album.id ||
      album.key ||
      (
        Array.isArray(album.tracks)
          ? album.tracks[0]?.id
          : ''
      ) ||
      album.title ||
      '';

    return String(rawKey)
      .trim()
      .replace(/^album:/i, '');
  }

  /**
   * Возвращает идентификатор источника воспроизведения для конкретного альбома
   */
  getAlbumSourceId(album) {
    const key = this.getAlbumKey(album);
    return key ? `album:${key}` : '';
  }

  /**
   * Возвращает уникальный ключ артиста без префикса источника
   */
  getArtistKey(artist) {
    if (!artist || typeof artist !== 'object') {
      return '';
    }

    const rawKey =
      artist.id ||
      artist.key ||
      artist.name ||
      '';

    return String(rawKey)
      .trim()
      .replace(/^artist:/i, '');
  }

  /**
   * Возвращает идентификатор источника воспроизведения для конкретного артиста
   */
  getArtistSourceId(artist) {
    const key = this.getArtistKey(artist);
    return key ? `artist:${key}` : '';
  }

  /**
   * Проверяет, запущено ли текущее воспроизведение именно из этого альбома
   */
  isAlbumSourceActive(album) {
    const expectedSourceId =
      this.getAlbumSourceId(album);

    if (!expectedSourceId) {
      return false;
    }

    const currentPlaybackSource =
      String(
        window.state?.playbackSource || ''
      );

    if (currentPlaybackSource === expectedSourceId) {
      return true;
    }

    const tempContext =
      window.PlaybackContext
        ?.getActiveTemporaryContext?.();

    if (
      currentPlaybackSource === 'queue' &&
      tempContext?.type === 'album' &&
      tempContext?.source === expectedSourceId
    ) {
      return true;
    }

    return false;
  }

  /**
   * Проверяет, запущено ли текущее воспроизведение именно из этого артиста
   */
  isArtistSourceActive(artist) {
    const expectedSourceId =
      this.getArtistSourceId(artist);

    if (!expectedSourceId) {
      return false;
    }

    const currentPlaybackSource =
      String(
        window.state?.playbackSource || ''
      );

    if (currentPlaybackSource === expectedSourceId) {
      return true;
    }

    const tempContext =
      window.PlaybackContext
        ?.getActiveTemporaryContext?.();

    if (
      currentPlaybackSource === 'queue' &&
      tempContext?.type === 'artist' &&
      tempContext?.source === expectedSourceId
    ) {
      return true;
    }

    return false;
  }

  albumContainsCurrentTrack(
    album
  ) {
    const currentTrackId =
      this.getCurrentTrackId();

    if (
      !currentTrackId ||
      !Array.isArray(
        album?.tracks
      )
    ) {
      return false;
    }

    return album.tracks.some(
      track =>
        track?.id ===
        currentTrackId
    );
  }

  artistContainsCurrentTrack(
    artist
  ) {
    const currentTrackId =
      this.getCurrentTrackId();

    if (!currentTrackId || !artist) {
      return false;
    }

    if (
      Array.isArray(artist.tracks) &&
      artist.tracks.some(track => track?.id === currentTrackId)
    ) {
      return true;
    }

    if (Array.isArray(artist.albums)) {
      return artist.albums.some(
        album =>
          Array.isArray(album?.tracks) &&
          album.tracks.some(track => track?.id === currentTrackId)
      );
    }

    return false;
  }

  getState(album) {
    const active =
      this.isAlbumSourceActive(album) &&
      this.albumContainsCurrentTrack(
        album
      );

    return {
      active,
      playing:
        active &&
        this.isPlaying(),
      paused:
        active &&
        !this.isPlaying()
    };
  }

  getArtistState(artist) {
    const active =
      this.isArtistSourceActive(artist) &&
      this.artistContainsCurrentTrack(artist);

    return {
      active,
      playing:
        active &&
        this.isPlaying(),
      paused:
        active &&
        !this.isPlaying()
    };
  }

  handleButton(
    album,
    startAlbum
  ) {
    const state =
      this.getState(
        album
      );

    if (state.active) {
      if (state.playing) {
        window.AudioEngine?.pause();
      } else {
        window.AudioEngine?.play();
      }

      return true;
    }

    if (
      typeof startAlbum ===
      'function'
    ) {
      startAlbum();
      return true;
    }

    return false;
  }

  handleArtistButton(
    artist,
    startArtist
  ) {
    const state =
      this.getArtistState(
        artist
      );

    if (state.active) {
      if (state.playing) {
        window.AudioEngine?.pause();
      } else {
        window.AudioEngine?.play();
      }

      return true;
    }

    if (
      typeof startArtist ===
      'function'
    ) {
      startArtist();
      return true;
    }

    return false;
  }

  syncButton(
    button,
    album
  ) {
    if (!button) {
      return;
    }

    const expectedSourceId =
      this.getAlbumSourceId(album);

    // Привязываем идентификатор текущего альбома напрямую к кнопке
    button.dataset.entityKey =
      expectedSourceId;

    const state =
      expectedSourceId &&
      button.dataset.entityKey === expectedSourceId
        ? this.getState(album)
        : { active: false, playing: false, paused: false };

    button.classList.toggle(
      'album-playback-active',
      state.active
    );

    button.classList.toggle(
      'album-playback-playing',
      state.playing
    );

    if (
      button.classList.contains(
        'library-list-play-btn'
      )
    ) {
      if (
        !button.querySelector(
          '.library-list-play-icon-play'
        )
      ) {
        button.innerHTML = `
          <svg class="library-list-play-icon library-list-play-icon-play" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8.65 6.85C8.65 5.72 9.9 5.04 10.84 5.66L18.1 10.47C19.11 11.14 19.11 12.86 18.1 13.53L10.84 18.34C9.9 18.96 8.65 18.28 8.65 17.15V6.85Z"></path>
          </svg>
          <svg class="library-list-play-icon library-list-play-icon-pause" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect x="7" y="5.5" width="3.7" height="13" rx="1.6"></rect>
            <rect x="13.3" y="5.5" width="3.7" height="13" rx="1.6"></rect>
          </svg>
        `;
      }
    } else if (
      button.id === 'album-btn-play' ||
      button.classList.contains('album-action-btn')
    ) {
      // Главная кнопка внутри Album View сохраняет иконку и локализованную подпись
      const labelKey =
        state.playing
          ? 'btn_pause'
          : 'album_play_all';
      const fallbackText =
        state.playing
          ? 'Pause'
          : 'Play';
      const labelText =
        window.i18n?.t(labelKey) ||
        fallbackText;

      button.innerHTML = `
        ${state.playing ? this.pauseIcon : this.playIcon}
        <span data-i18n="${labelKey}">${window.escapeHTML ? window.escapeHTML(labelText) : labelText}</span>
      `;
    } else {
      button.innerHTML =
        state.playing
          ? this.pauseIcon
          : this.playIcon;
    }

    button.setAttribute(
      'data-i18n-tooltip',
      state.playing
        ? 'btn_pause'
        : (
          state.active
            ? 'btn_resume'
            : 'album_play_all'
        )
    );
  }

  /**
   * Синхронизирует главную кнопку Play / Pause на экране артиста с привязкой к текущему артисту
   */
  syncArtistButton(
    button,
    artist
  ) {
    if (!button) {
      return;
    }

    const expectedSourceId =
      this.getArtistSourceId(artist);

    // Привязываем идентификатор текущего артиста напрямую к кнопке
    button.dataset.entityKey =
      expectedSourceId;

    const state =
      expectedSourceId &&
      button.dataset.entityKey === expectedSourceId
        ? this.getArtistState(artist)
        : { active: false, playing: false, paused: false };

    button.classList.toggle(
      'artist-playback-active',
      state.active
    );

    button.classList.toggle(
      'artist-playback-playing',
      state.playing
    );

    const labelKey =
      state.playing
        ? 'btn_pause'
        : 'artist_play_all';
    const fallbackText =
      state.playing
        ? 'Pause'
        : 'Play Artist';
    const labelText =
      window.i18n?.t(labelKey) ||
      fallbackText;

    button.innerHTML = `
      ${state.playing ? this.pauseIcon : this.playIcon}
      <span data-i18n="${labelKey}">${window.escapeHTML ? window.escapeHTML(labelText) : labelText}</span>
    `;

    button.setAttribute(
      'data-i18n-tooltip',
      state.playing
        ? 'btn_pause'
        : (
          state.active
            ? 'btn_resume'
            : 'artist_play_all'
        )
    );
  }

  syncEntity(
    host,
    button,
    album
  ) {
    if (!host) {
      return;
    }

    const state =
      this.getState(
        album
      );

    host.classList.toggle(
      'album-current',
      state.active
    );

    host.classList.toggle(
      'album-current-playing',
      state.playing
    );

    host.classList.toggle(
      'album-current-paused',
      state.paused
    );

    this.syncButton(
      button,
      album
    );
  }

  syncAll() {
    if (
      window.LibraryViews
        ?.currentView ===
        'albums' &&
      window.state?.activeNav ===
        'library'
    ) {
      window.LibraryViews
        .syncAlbumPlaybackState?.();
    }

    window.ArtistView
      ?.syncPlayingState?.();

    window.AlbumView
      ?.syncPlayingState?.();
  }
}

window.AlbumPlaybackState =
  new AlbumPlaybackStateManager();