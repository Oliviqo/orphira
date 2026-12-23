/**
 * ORPHIRA - PLAYER TRACK MENU
 *
 * Выпадающее меню текущей композиции нижнего плеера.
 * Не изменяет источник воспроизведения и глобальную очередь.
 */
class PlayerTrackMenuManager {
 constructor() {
  this.initialized = false;
  this.button = null;
  this.menu = null;
  this.playlistSubmenu = null;
  this.isOpen = false;
  this.playlistOpen = false;
    this.closeTimer = null;
  this.gracePeriod = 350;
    this.hideTimer = null;
 }

 init() {
  if (this.initialized) return;

  this.button = document.getElementById('player-track-menu-toggle');
  this.menu = document.getElementById('player-track-dropdown');
  this.playlistSubmenu = document.getElementById('player-track-playlist-submenu');

  if (!this.button || !this.menu || !this.playlistSubmenu) return;

  this.initialized = true;

    this.button.addEventListener('mouseenter', () => {
   this.cancelCloseTimer();
  });

  this.button.addEventListener('mouseleave', () => {
   if (this.isOpen) {
    this.startCloseTimer();
   }
  });

  this.menu.addEventListener('mouseenter', () => {
   this.cancelCloseTimer();
  });

  this.menu.addEventListener('mouseleave', () => {
   this.startCloseTimer();
  });

  this.playlistSubmenu.addEventListener('mouseenter', () => {
   this.cancelCloseTimer();
  });

  this.playlistSubmenu.addEventListener('mouseleave', () => {
   this.startCloseTimer();
  });

  this.button.addEventListener('click', (event) => {
   event.preventDefault();
   event.stopPropagation();

   if (this.isOpen) {
    this.close();
   } else {
    this.open();
   }
  });

  document.getElementById('player-track-add-playlist')
   ?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    this.togglePlaylistSubmenu();
   });

  document.getElementById('player-track-open-album')
   ?.addEventListener('click', () => {
    this.openAlbum();
   });

  document.getElementById('player-track-open-artist')
   ?.addEventListener('click', () => {
    this.openArtist();
   });

  document.getElementById('player-track-details')
   ?.addEventListener('click', () => {
    this.openTrackDetails();
   });

  document.getElementById('player-track-show-folder')
   ?.addEventListener('click', () => {
    this.showFolder();
   });

  document.getElementById('player-track-delete-disk')?.addEventListener('click', () => this.deleteCurrentTrack());
  document.getElementById('player-track-smart-radio')?.addEventListener('click', () => {
   const track = this.getCurrentTrack();
   this.close();
   window.LastFmIntegration?.createSmartRadio?.(track);
  });

  document.addEventListener('pointerdown', (event) => {
   if (!this.isOpen) return;

   if (
    !this.menu.contains(event.target) &&
    !this.button.contains(event.target)
   ) {
    this.close();
   }
  });

  document.addEventListener('keydown', (event) => {
   if (event.key !== 'Escape' || !this.isOpen) return;

   if (this.playlistOpen) {
    this.hidePlaylistSubmenu();
   } else {
    this.close();
    this.button.focus();
   }
  });

  window.addEventListener('resize', () => {
   if (this.isOpen) {
    this.positionMenu();

    if (this.playlistOpen) {
     this.positionPlaylistSubmenu();
    }
   }
  });
 }

  startCloseTimer() {
  if (!this.isOpen) return;

  this.cancelCloseTimer();

  this.closeTimer = setTimeout(() => {
   this.close();
  }, this.gracePeriod);
 }

 cancelCloseTimer() {
  if (this.closeTimer) {
   clearTimeout(this.closeTimer);
   this.closeTimer = null;
  }
 }

 getCurrentTrack() {
  const state = window.state;

  if (!state?.currentTrackId) return null;

  const libraryTrack = state.library?.find(
   track => track.id === state.currentTrackId
  );

  if (libraryTrack) return libraryTrack;

  const playbackTrack = state.playbackList?.find(
   track => track.id === state.currentTrackId
  );

  if (playbackTrack) return playbackTrack;

  return state.queue?.find(
   track => track.id === state.currentTrackId
  ) || null;
 }

 getText(key, fallback) {
  const translated = window.i18n?.t(key);

  return translated && translated !== key
   ? translated
   : fallback;
 }

 open() {
      this.cancelCloseTimer();
        if (this.hideTimer) {
   clearTimeout(this.hideTimer);
   this.hideTimer = null;
  }

  this.menu.classList.remove('is-closing');
  const track = this.getCurrentTrack();

  if (!track) return;

  window.ContextMenu?.hideAll?.();

  document.getElementById('player-track-dropdown-title').textContent =
   track.title || this.getText('unknown_track', 'Unknown Track');

  document.getElementById('player-track-dropdown-artist').textContent =
   track.artist || this.getText('tray_unknown_artist', 'Unknown Artist');

  this.menu.classList.remove('hidden');
  this.menu.classList.add('is-open');

  this.isOpen = true;

  this.button.classList.add('active');
  this.button.setAttribute('aria-expanded', 'true');

  this.hidePlaylistSubmenu();
  this.positionMenu();
 }

 close() {
  if (!this.menu || !this.button) return;

  this.cancelCloseTimer();

  this.isOpen = false;

  this.menu.classList.remove('is-open');
  this.menu.classList.add('is-closing');

  this.button.classList.remove('active');
  this.button.setAttribute('aria-expanded', 'false');

  this.hidePlaylistSubmenu();

  if (this.hideTimer) {
   clearTimeout(this.hideTimer);
  }

  this.hideTimer = setTimeout(() => {
   this.menu.classList.add('hidden');
   this.menu.classList.remove('is-closing');
   this.hideTimer = null;
  }, 150);
 }

 positionMenu() {
  if (!this.button || !this.menu) return;

  const rect = this.button.getBoundingClientRect();
  const menuWidth = this.menu.offsetWidth;
  const menuHeight = this.menu.offsetHeight;

  const margin = 10;

  let left = rect.left + rect.width / 2 - menuWidth / 2;
  let top = rect.top - menuHeight - 12;

  left = Math.max(margin, left);
  left = Math.min(left, window.innerWidth - menuWidth - margin);

  top = Math.max(margin, top);

  this.menu.style.left = `${left}px`;
  this.menu.style.top = `${top}px`;
 }

 togglePlaylistSubmenu() {
  if (this.playlistOpen) {
   this.hidePlaylistSubmenu();
   return;
  }

  this.renderPlaylists();

  this.playlistSubmenu.classList.remove('hidden');
  this.playlistOpen = true;

  document.getElementById('player-track-add-playlist')
   ?.setAttribute('aria-expanded', 'true');

  this.positionPlaylistSubmenu();
 }

 hidePlaylistSubmenu() {
  if (!this.playlistSubmenu) return;

  this.playlistOpen = false;
  this.playlistSubmenu.classList.add('hidden');

  document.getElementById('player-track-add-playlist')
   ?.setAttribute('aria-expanded', 'false');
 }

 positionPlaylistSubmenu() {
  const parent = document.getElementById('player-track-add-playlist');

  if (!parent || !this.playlistSubmenu || !this.menu) return;

  const rect = parent.getBoundingClientRect();
  const menuRect = this.menu.getBoundingClientRect();

  const width = this.playlistSubmenu.offsetWidth;
  const height = this.playlistSubmenu.offsetHeight;

  const margin = 10;

  let left = rect.right + 8;

  if (left + width > window.innerWidth - margin) {
   left = rect.left - width - 8;
  }

  if (left < margin) {
   left = margin;
  }

  let top = rect.top;

  if (top + height > window.innerHeight - margin) {
   top = window.innerHeight - height - margin;
  }

  top = Math.max(margin, top);

  this.playlistSubmenu.style.left = `${left - menuRect.left}px`;
  this.playlistSubmenu.style.top = `${top - menuRect.top}px`;
 }

 renderPlaylists(filter = '') {
  const submenu = this.playlistSubmenu;

  if (!submenu) return;

  submenu.replaceChildren();

  const playlists = Array.isArray(window.state?.playlists)
   ? window.state.playlists
   : [];

  if (playlists.length === 0) {
   const empty = document.createElement('div');

   empty.className = 'player-track-playlist-empty';
   empty.textContent = this.getText(
    'player_track_menu_no_playlists',
    'No playlists'
   );

   submenu.appendChild(empty);
   return;
  }

  if (playlists.length > 4 && !filter) {
   const search = document.createElement('input');

   search.type = 'text';
   search.className = 'player-track-playlist-search';
   search.placeholder = this.getText(
    'player_track_menu_search',
    'Find playlist...'
   );

   search.addEventListener('input', () => {
    const value = search.value.toLowerCase();

    submenu.querySelectorAll('[data-playlist-name]').forEach(item => {
     item.classList.toggle(
      'hidden',
      !item.dataset.playlistName.includes(value)
     );
    });
   });

   search.addEventListener('click', event => {
    event.stopPropagation();
   });

   submenu.appendChild(search);
  }

  const list = document.createElement('div');
  list.className = 'player-track-playlist-list';

  const sortedPlaylists = [...playlists].sort((a, b) => {
   if (Boolean(a.pinned) !== Boolean(b.pinned)) {
    return a.pinned ? -1 : 1;
   }

   return 0;
  });

  sortedPlaylists.forEach(playlist => {
   const item = document.createElement('button');

   item.type = 'button';
   item.className = 'player-track-playlist-item';
   item.dataset.playlistName = String(
    playlist.name || ''
   ).toLowerCase();

   const name = document.createElement('span');
   name.className = 'player-track-playlist-name';
   name.textContent = playlist.name || '';

   item.appendChild(name);

   const currentTrack = this.getCurrentTrack();
   const alreadyAdded = currentTrack && Array.isArray(playlist.tracks) &&
    playlist.tracks.includes(currentTrack.id);

   if (alreadyAdded) {
    const check = document.createElement('span');
    check.className = 'player-track-playlist-check';
    check.textContent = '✓';
    item.appendChild(check);
   }

   item.addEventListener('click', async event => {
    event.preventDefault();
    event.stopPropagation();

    await this.addToPlaylist(playlist.id);
   });

   list.appendChild(item);
  });

  submenu.appendChild(list);
 }

 async addToPlaylist(playlistId) {
  const track = this.getCurrentTrack();

  if (!track) return;

  const playlist = window.state?.playlists?.find(
   item => String(item.id) === String(playlistId)
  );

  if (!playlist) return;

  if (!Array.isArray(playlist.tracks)) {
   playlist.tracks = [];
  }

  if (playlist.tracks.includes(track.id)) {
   this.close();
   return;
  }

  const previousTracks = [...playlist.tracks];

  playlist.tracks.push(track.id);

  try {
   await window.api.db.savePlaylists(window.state.playlists);

   window.Playlists?.render?.();

   if (window.Toast) {
    window.Toast.success(
     this.getText(
      'player_track_menu_added',
      'Added to playlist'
     ).replace('{name}', playlist.name)
    );
   }

   this.close();
  } catch (error) {
   playlist.tracks = previousTracks;
   console.error('[PlayerTrackMenu] Failed to save playlist:', error);
  }
 }

 async openAlbum() {
  const track = this.getCurrentTrack();

  if (!track?.album || !window.AlbumView) return;

  const library = window.state?.library || [];

  const normalize = value => String(value || '').trim().toLowerCase();

  const albumName = normalize(track.album);
  const albumArtist = normalize(track.albumArtist || track.artist);

  const tracks = library.filter(item => {
   if (normalize(item.album) !== albumName) return false;

   const itemArtist = normalize(item.albumArtist || item.artist);

   return itemArtist === albumArtist;
  });

  if (tracks.length === 0) return;

  const album = {
   id: `player-album:${albumName}:${albumArtist}`,
   title: track.album,
   artist: track.artist,
   albumArtist: track.albumArtist || track.artist,
   coverPath: tracks.find(item => item.coverPath)?.coverPath || null,
   year: track.year,
   tracks
  };

  this.close();

  await window.AlbumView.openAlbum(album);
 }

 async openArtist() {
  const track = this.getCurrentTrack();

  if (
   !track ||
   !window.ArtistView ||
   !window.ArtistIdentity
  ) {
   return;
  }

  const artist = window.ArtistIdentity.findForTrack(track);

  if (!artist) return;

  this.close();

  try {
   await window.ArtistView.openArtist(artist);
  } catch (error) {
   console.error('[PlayerTrackMenu] Failed to open artist:', error);
  }
 }

 openTrackDetails() {
  const track = this.getCurrentTrack();
  if (!track) return;
  this.close();
  if (typeof window.TrackDetailsPreview?.open === 'function') {
   window.TrackDetailsPreview.open(track);
   return;
  }
  window.Toast?.warn?.(this.getText('track_details_unavailable', 'Track details are not available.'));
 }

 async deleteCurrentTrack() {
  const track = this.getCurrentTrack();
  if (!track?.path) return;
  const title = track.title || this.getText('unknown_track', 'this track');
  const confirmText = this.getText('delete_track_confirm', 'Move “{title}” to the Recycle Bin?\n\nThe file will be removed from the library and can be restored from the Recycle Bin.').replace('{title}', title);
  this.close();
  const approved = await new Promise(resolve => {
    if (typeof window.showConfirm !== 'function') { resolve(false); return; }
    window.showConfirm(this.getText('delete_track_title', 'Move to Recycle Bin'), confirmText, true, resolve);
  });
  if (!approved) return;

  const state = window.state;
  const wasPlaying = state?.currentTrackId === track.id;
  const source = state?.playbackSource || 'library';
  const wasQueueTrack = Boolean(wasPlaying && state.currentQueueId);
  const previousDeck = [...(state?.playbackList || state?.library || [])];
  const oldIndex = Number.isInteger(state?.playbackIndex) && state.playbackIndex >= 0
    ? state.playbackIndex
    : previousDeck.findIndex(item => item.id === track.id);
  const deckNext = wasPlaying
    ? (previousDeck.slice(Math.max(0, oldIndex) + 1).find(item => item.id !== track.id)
      || previousDeck.slice(0, Math.max(0, oldIndex)).reverse().find(item => item.id !== track.id)
      || null)
    : null;
  const queueIndex = wasQueueTrack ? state.queue.findIndex(item => item.queueId === state.currentQueueId) : -1;
  let moved = false;
  try { moved = await window.api?.os?.trashItem?.(track.path); }
  catch (error) { console.error('[PlayerTrackMenu] Could not move file to Recycle Bin:', error); }
  if (!moved) { window.Toast?.error?.(this.getText('delete_track_failed', 'The file could not be moved to the Recycle Bin.')); return; }

  const sameTrack = item => item && (item.id === track.id || (item.path && item.path === track.path));
  const removeTrack = list => Array.isArray(list) ? list.filter(item => !sameTrack(item)) : [];
  state.library = removeTrack(state.library);
  state.currentList = removeTrack(state.currentList);
  state.playbackList = removeTrack(state.playbackList);
  state.playbackShuffledList = removeTrack(state.playbackShuffledList);
  if (!wasPlaying && state.currentTrackId) {
    state.playbackIndex = state.playbackList.findIndex(item => item.id === state.currentTrackId);
    state.currentIndex = state.currentList.findIndex(item => item.id === state.currentTrackId);
    if (state.playbackShuffledList.length) state.playbackShuffledIndex = state.playbackShuffledList.findIndex(item => item.id === state.currentTrackId);
  }
  if (wasQueueTrack && !state.config?.queueKeepPlayed && queueIndex >= 0) {
    state.queue = state.queue.slice(queueIndex + 1).filter(item => !sameTrack(item));
  } else {
    state.queue = removeTrack(state.queue);
  }
  state.playlists = (state.playlists || []).map(playlist => ({
    ...playlist,
    tracks: (playlist.tracks || []).filter(entry => typeof entry === 'string' ? entry !== track.id : !sameTrack(entry))
  }));
  if (typeof window.State?.saveQueueToConfig === 'function') window.State.saveQueueToConfig();

  try {
    await Promise.all([
      window.api.db.saveLibrary(state.library),
      window.api.db.savePlaylists(state.playlists),
      window.api.db.saveConfig(state.config)
    ]);
  } catch (error) { console.warn('[PlayerTrackMenu] Could not persist library cleanup:', error); }

  if (wasPlaying) {
    window.AudioEngine?.pause?.();
    [window.AudioEngine?.playerA?.audio, window.AudioEngine?.playerB?.audio].forEach(audio => {
      if (!audio) return;
      try { audio.removeAttribute('src'); audio.load(); } catch (_) {}
    });
    state.currentTrackId = null;
    state.currentQueueId = null;
    state.playbackIndex = -1;
    state.currentIndex = -1;
    window.State?.loadTrackToUI?.(null, false);
    window.Timeline?.resetTime?.(0);

    const nextInQueue = wasQueueTrack ? (state.queue.find(item => !item.played) || state.queue[0] || null) : null;
    if (nextInQueue) {
      await window.State?.playTrack?.(nextInQueue, true);
    } else {
      const remaining = source === 'library' || source === 'queue'
        ? [...state.library]
        : [...state.playbackList];
      const next = wasQueueTrack ? (deckNext && state.library.find(item => item.id === deckNext.id)) : (deckNext && remaining.find(item => item.id === deckNext.id));
      if (next) {
        const resolvedSource = source === 'queue' ? 'library' : source;
        const resolvedList = resolvedSource === 'library' ? [...state.library] : remaining;
        await window.State?.playTrack?.(next, false, resolvedSource, resolvedList);
      } else if (remaining.length) {
        const resolvedSource = source === 'queue' ? 'library' : source;
        await window.State?.playTrack?.(remaining[0], false, resolvedSource, remaining);
      }
    }
  } else if (state.currentTrackId === track.id) {
    state.currentTrackId = null;
  }

  window.Playlists?.render?.();
  window.Tracklist?.render?.();
  window.QueuePanel?.update?.();
  if (window.LibraryViews?.currentView === 'folders') window.LibraryViews.renderGrid('folders');
  window.PlaybackSourceBanner?.sync?.();
  this.close();
  window.Toast?.success?.(this.getText('delete_track_success', 'Moved “{title}” to the Recycle Bin.').replace('{title}', title));
 }

 async showFolder() {
  const track = this.getCurrentTrack();

  if (!track?.path) return;

  this.close();

  try {
   await window.api.os.showItem(track.path);
  } catch (error) {
   console.error('[PlayerTrackMenu] Failed to reveal track:', error);
  }
 }
}

window.PlayerTrackMenu = new PlayerTrackMenuManager();

document.addEventListener('DOMContentLoaded', () => {
 window.PlayerTrackMenu.init();
});