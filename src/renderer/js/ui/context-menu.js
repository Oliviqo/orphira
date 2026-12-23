/**
 * COSMIC PLAYER - CONTEXT MENU MANAGER
 * Контекстные меню для треков и плейлистов
 */

window.contextPlaylistId = null;

class ContextMenuManager {
  constructor() {
    this.closeTimer = null;
    this.gracePeriod = 350;
    this.activeTrackRow = null;
    this.trackMenu = null;
    this.plMenu = null;
    this.contextOptions = null;
  }

  init() {
    this.trackMenu = document.getElementById('custom-context-menu');
    this.plMenu = document.getElementById('playlist-context-menu');

    // Right-clicking the Library navigation item exports the complete local library.
    document.getElementById('nav-library')?.addEventListener('contextmenu', event => {
      event.preventDefault();
      event.stopPropagation();
      const tracks = Array.isArray(window.state?.library) ? window.state.library : [];
      this.showTrackMenu(event, tracks[0] || null, tracks, {
        type: 'library',
        collectionName: window.i18n?.t?.('nav_library') || 'Music library'
      });
    });

    document.getElementById('ctx-export-list')?.addEventListener('click', () => {
      const tracks = Array.isArray(window.state?.contextTracks) ? window.state.contextTracks : [];
      const name = this.contextOptions?.collectionName || this.contextOptions?.folder?.name ||
        this.contextOptions?.album?.name || this.contextOptions?.artist?.name || 'ORPHIRA Music List';
      this.hideAll();
      this._openExportDialog(tracks, name);
    });

    document.getElementById('ctx-pl-export')?.addEventListener('click', () => {
      const playlistId = window.contextPlaylistId;
      const playlist = window.state?.playlists?.find(item => item.id === playlistId);
      const tracks = playlist && window.Playlists ? window.Playlists.getPlaylistTracks(playlistId) : [];
      this.hideAll();
      this._openExportDialog(tracks || [], playlist?.name || 'ORPHIRA Playlist');
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.context-menu')) this.hideAll();
    });

    if (this.trackMenu) {
      this.trackMenu.addEventListener('mouseenter', () => this._cancelCloseTimer());
      this.trackMenu.addEventListener('mouseleave', () => this._startCloseTimer());
    }
    if (this.plMenu) {
      this.plMenu.addEventListener('mouseenter', () => this._cancelCloseTimer());
      this.plMenu.addEventListener('mouseleave', () => this._startCloseTimer());
    }

     const playlistSubmenuTrigger = document.querySelector(
 '#custom-context-menu .has-submenu'
 );

 if (playlistSubmenuTrigger) {
 playlistSubmenuTrigger.addEventListener('mouseenter', () => {
 requestAnimationFrame(() => {
 this._positionPlaylistSubmenu();
 });
 });
 }

    document.getElementById('ctx-play-next')?.addEventListener('click', () => {
      const targets = (window.state.contextTracks && window.state.contextTracks.length > 0)
        ? window.state.contextTracks
        : (window.state.contextTrack ? [window.state.contextTrack] : []);
      if (targets.length > 0 && window.State) {
        window.State.addToQueueNext(targets);
        this.hideAll();
      }
    });

    document.getElementById('ctx-add-queue-end')?.addEventListener('click', () => {
      const targets = (window.state.contextTracks && window.state.contextTracks.length > 0)
        ? window.state.contextTracks
        : (window.state.contextTrack ? [window.state.contextTrack] : []);
      if (targets.length > 0 && window.State) {
        window.State.addToQueueEnd(targets);
        this.hideAll();
      }
    });

    document.getElementById('ctx-remove-playlist')?.addEventListener('click', () => {
      const track = window.state.contextTrack;
      const currentPlId = window.state.activeNav;
      if (track && currentPlId !== 'library' && currentPlId !== 'queue') {
        if (window.Playlists) window.Playlists.removeTrackFromPlaylist(currentPlId, track.id);
      }
      this.hideAll();
    });

    document.getElementById('ctx-open-album')?.addEventListener('click', async () => {
      const track = window.state.contextTrack;
      const albumObj = this.contextOptions?.album;
      this.hideAll();
      if (albumObj) {
        if (window.EntitySurfaceManager) {
          window.EntitySurfaceManager.openAlbum(albumObj);
          return;
        }
        if (window.AlbumView) {
          window.AlbumView.openAlbum(albumObj);
          return;
        }
      }
      if (!track || !window.PlayerTrackMenu) return;
      const originalGetCurrentTrack = window.PlayerTrackMenu.getCurrentTrack;
      try {
        window.PlayerTrackMenu.getCurrentTrack = () => track;
        await window.PlayerTrackMenu.openAlbum();
      } finally {
        window.PlayerTrackMenu.getCurrentTrack = originalGetCurrentTrack;
      }
    });
    document.getElementById('ctx-open-artist')?.addEventListener('click', async () => {
      const track = window.state.contextTrack;
      const artistObj = this.contextOptions?.artist;
      this.hideAll();
      if (artistObj) {
        if (window.EntitySurfaceManager) {
          window.EntitySurfaceManager.openArtist(artistObj);
          return;
        }
        if (window.ArtistView && typeof window.ArtistView.openArtist === 'function') {
          window.ArtistView.openArtist(artistObj);
          return;
        }
      }
      if (!track || !window.PlayerTrackMenu) return;
      const originalGetCurrentTrack = window.PlayerTrackMenu.getCurrentTrack;
      try {
        window.PlayerTrackMenu.getCurrentTrack = () => track;
        await window.PlayerTrackMenu.openArtist();
      } finally {
        window.PlayerTrackMenu.getCurrentTrack = originalGetCurrentTrack;
      }
    });

    document.getElementById('ctx-track-details')?.addEventListener('click', () => {
      const track = window.state.contextTrack;

      this.hideAll();

      if (track) {
        window.TrackDetailsPreview?.open(track);
      }
    });

  document.getElementById('ctx-show-folder')?.addEventListener('click', async () => {
    const folder = this.contextOptions?.type === 'folder' ? this.contextOptions.folder : null;
    const tracks = (Array.isArray(window.state.contextTracks) && window.state.contextTracks.length > 0)
      ? window.state.contextTracks
      : (window.state.contextTrack ? [window.state.contextTrack] : []);
    this.hideAll();
    if (folder?.path && window.api?.os?.openFolder) {
      await window.api.os.openFolder(folder.path);
      return;
    }
    const paths = tracks.map(t => t?.path).filter(Boolean);
    if (paths.length > 1 && window.api?.os?.showItems) {
      window.api.os.showItems(paths);
    } else if (paths.length > 0) {
      window.api.os.showItem(paths[0]);
    }
  });

    document.getElementById('ctx-delete-disk')?.addEventListener('click', () => {
      const trackToDelete = window.state.contextTrack;
      this.hideAll();
      if (trackToDelete) {
        showConfirm('DANGER: Delete from Disk', `Are you sure you want to permanently delete "${trackToDelete.title}"?`, true, async (yes) => {
          if (yes) {
            const isCurrentPlaying = trackToDelete.id === window.state.currentTrackId;

            // Если удаляемый трек играет прямо сейчас — останавливаем плеер и освобождаем файл
            if (isCurrentPlaying && window.AudioEngine) {
              window.AudioEngine.pause();
              if (window.AudioEngine.playerA?.audio) window.AudioEngine.playerA.audio.src = '';
              if (window.AudioEngine.playerB?.audio) window.AudioEngine.playerB.audio.src = '';
            }

            // 1. Корректировка Shuffle-колоды
            if (Array.isArray(window.state.playbackShuffledList)) {
              const deleteShuffledIdx = window.state.playbackShuffledList.findIndex(t => t.id === trackToDelete.id);
              if (deleteShuffledIdx !== -1) {
                if (deleteShuffledIdx < window.state.playbackShuffledIndex) {
                  window.state.playbackShuffledIndex--;
                }
                window.state.playbackShuffledList = window.state.playbackShuffledList.filter(t => t.id !== trackToDelete.id);
              }
            }

            // 2. Вырезаем трек из всех списков
            window.state.library = window.state.library.filter(t => t.id !== trackToDelete.id);
            window.state.queue = window.state.queue.filter(t => t.id !== trackToDelete.id);
            window.state.playbackList = window.state.playbackList.filter(t => t.id !== trackToDelete.id);
            window.api.db.saveLibrary(window.state.library);

            // 3. Если играл этот трек — переключаем на следующий
            if (isCurrentPlaying) {
              if (window.state.playbackList.length > 0) {
                window.State.playNext();
              } else {
                window.state.currentTrackId = null;
                window.state.currentIndex = -1;
                window.State.loadTrackToUI(null, true);
              }
            }

            // 4. Обновляем отображение UI
            if (window.Playlists) {
              window.Playlists.cleanOrphanTracks();
              window.Playlists.switchNav(window.state.activeNav, document.querySelector('.active'));
            }
            if (window.Tracklist) window.Tracklist.render();

            if (window.Toast) window.Toast.warn(`Файл "${trackToDelete.title}" удален`);

            // 5. Физическое удаление файла с диска
            await window.api.os.trashItem(trackToDelete.path);
          }
        });
      }
    });

        document.getElementById('ctx-pl-add-queue-next')?.addEventListener('click', () => {
      const plId = window.contextPlaylistId;
      this.hideAll();
      if (plId && window.Playlists && window.State) {
        const tracks = window.Playlists.getPlaylistTracks(plId);
        if (tracks && tracks.length > 0) {
          window.State.addToQueueNext(tracks);
        }
      }
    });

    document.getElementById('ctx-pl-add-queue-end')?.addEventListener('click', () => {
      const plId = window.contextPlaylistId;
      this.hideAll();
      if (plId && window.Playlists && window.State) {
        const tracks = window.Playlists.getPlaylistTracks(plId);
        if (tracks && tracks.length > 0) {
          window.State.addToQueueEnd(tracks);
        }
      }
    });

    document.getElementById('ctx-pl-rename')?.addEventListener('click', () => {
      const pl = window.state.playlists.find(p => p.id === window.contextPlaylistId);
      this.hideAll();
      if (pl) {
        showPrompt('Rename Playlist:', pl.name, (newName) => {
          if (newName && newName.trim() !== '') {
            pl.name = newName.trim();
            window.api.db.savePlaylists(window.state.playlists);
            if (window.Playlists) window.Playlists.render();
             if (
 window.PluginRuntime
 ?.ready
 ) {
 window.PluginRuntime.emit(
 'library.ready',
 {
 count:
 window.state
 ?.library
 ?.length ||
 0
 }
 );

 window.PluginRuntime.emit(
 'queue.changed',
 {
 count:
 window.state
 ?.queue
 ?.length ||
 0
 }
 );
 }
          }
        });
      }
    });

    document.getElementById('ctx-pl-pin')?.addEventListener('click', () => {
      const pl = window.state.playlists.find(p => p.id === window.contextPlaylistId);
      this.hideAll();
      if (pl && window.Playlists) window.Playlists.togglePin(pl.id);
    });

    document.getElementById('ctx-pl-download-covers')?.addEventListener('click', () => {
      const plId = window.contextPlaylistId;
      this.hideAll();
      if (plId && window.Modals?.openBatchModal) {
        window.Modals.openBatchModal('covers', plId);
      }
    });

    document.getElementById('ctx-pl-enrich-meta')?.addEventListener('click', () => {
      const plId = window.contextPlaylistId;
      this.hideAll();
      if (plId && window.Modals?.openBatchModal) {
        window.Modals.openBatchModal('metadata', plId);
      }
    });

    document.getElementById('ctx-pl-clear-cache')?.addEventListener('click', () => {
      const pl = window.state.playlists.find(p => p.id === window.contextPlaylistId);
      this.hideAll();
      if (pl) {
        const modal = document.getElementById('clear-cache-modal');
        if (modal) {
          modal.dataset.plId = pl.id;

          const titleEl = modal.querySelector('.modal-header span');
          const descEl = modal.querySelector('p');
          if (titleEl) titleEl.textContent = `Очистка данных: «${pl.name}»`;
          if (descEl) descEl.textContent = `Выберите, что именно вы хотите удалить для треков из плейлиста «${pl.name}». Музыкальные файлы на ПК останутся нетронутыми.`;

          const cbLib = document.getElementById('cb-cache-library')?.closest('label');
          const cbFolders = document.getElementById('cb-cache-folders')?.closest('label');
          if (cbLib) cbLib.style.display = 'none';
          if (cbFolders) cbFolders.style.display = 'none';

          modal.classList.remove('hidden');
        }
      }
    });

    document.getElementById('ctx-pl-delete')?.addEventListener('click', () => {      const pl = window.state.playlists.find(p => p.id === window.contextPlaylistId);
      this.hideAll();
      if (pl) {
        showConfirm('Delete Playlist', `Delete playlist "${pl.name}"? The tracks will remain in your library.`, false, (yes) => {
          if (yes) {
            window.state.playlists = window.state.playlists.filter(p => p.id !== window.contextPlaylistId);
            window.api.db.savePlaylists(window.state.playlists);
            if (window.Playlists) {
              window.Playlists.render();
              if (window.state.activeNav === window.contextPlaylistId) {
                window.Playlists.switchNav('library', document.getElementById('nav-library'));
              }
            }
          }
        });
      }
    });
  }

   _positionRootMenu(menu, clientX, clientY) {
 if (!menu) return;

 const viewportPadding = 10;

 const previousDisplay = menu.style.display;
 const previousVisibility = menu.style.visibility;
 const previousOpacity = menu.style.opacity;
 const previousPointerEvents = menu.style.pointerEvents;

 menu.style.left = '0px';
 menu.style.top = '0px';
 menu.style.display = 'block';
 menu.style.visibility = 'hidden';
 menu.style.opacity = '0';
 menu.style.pointerEvents = 'none';

 const rect = menu.getBoundingClientRect();
 const menuWidth = rect.width;
 const menuHeight = rect.height;

 let left = clientX;
 let top = clientY;

 if (left + menuWidth > window.innerWidth - viewportPadding) {
 left = clientX - menuWidth;
 }

 if (left < viewportPadding) {
 left = viewportPadding;
 }

 if (top + menuHeight > window.innerHeight - viewportPadding) {
 top = clientY - menuHeight;
 }

 if (top < viewportPadding) {
 top = viewportPadding;
 }

 if (menuWidth > window.innerWidth - (viewportPadding * 2)) {
 left = viewportPadding;
 }

 if (menuHeight > window.innerHeight - (viewportPadding * 2)) {
 top = viewportPadding;
 }

 menu.style.left = `${left}px`;
 menu.style.top = `${top}px`;

 menu.style.display = previousDisplay;
 menu.style.visibility = previousVisibility;
 menu.style.opacity = previousOpacity;
 menu.style.pointerEvents = previousPointerEvents;
 }

  showTrackMenu(e, track, tracksArray = null, options = {}) {
    this._cancelCloseTimer();
    this.contextOptions = options || {};
    window.state.contextTrack = track;
    window.state.contextTracks = (Array.isArray(tracksArray) && tracksArray.length > 0)
      ? tracksArray
      : (track ? [track] : []);
    this._highlightTrackRow(e.target.closest('.track-row, .library-list-row, .artist-track-row, .album-track-row'));
    if (!this.trackMenu) return;
    const removeBtn = document.getElementById('ctx-remove-playlist');
    const isInsidePlaylist = window.state.activeNav !== 'library' && window.state.activeNav !== 'queue';
    if (removeBtn) {
      if (isInsidePlaylist && (!options.type || options.type === 'track')) removeBtn.classList.remove('hidden');
      else removeBtn.classList.add('hidden');
    }

    const type = options.type || 'track';
    const isArtist = (type === 'artist');
    const isAlbum = (type === 'album');
    const isFolder = (type === 'folder');
    const isLibrary = (type === 'library');
    const isTrack = (type === 'track');

    const exportBtn = document.getElementById('ctx-export-list');
    if (exportBtn) exportBtn.classList.toggle('hidden', !window.state.contextTracks?.length);
    const showFolderBtn = document.getElementById('ctx-show-folder');
    if (showFolderBtn) showFolderBtn.classList.toggle('hidden', isLibrary || isFolder);

    const openAlbumBtn = document.getElementById('ctx-open-album');
    const openArtistBtn = document.getElementById('ctx-open-artist');
    const trackDetailsBtn = document.getElementById('ctx-track-details');
    const deleteDiskBtn = document.getElementById('ctx-delete-disk');

    const isAlbumOverlayActive = Boolean(window.AlbumView?.isOpen && !document.getElementById('album-overlay')?.classList.contains('hidden'));
    const isArtistOverlayActive = Boolean(window.ArtistView?.isOpen && !document.getElementById('artist-overlay')?.classList.contains('hidden'));

    if (openAlbumBtn) {
      if (isArtist || isFolder || isLibrary) {
        openAlbumBtn.classList.add('hidden');
      } else if (isAlbum) {
        openAlbumBtn.classList.toggle('hidden', isAlbumOverlayActive);
      } else {
        openAlbumBtn.classList.toggle('hidden', isAlbumOverlayActive);
      }
    }

    if (openArtistBtn) {
      if (isFolder || isLibrary) {
        openArtistBtn.classList.add('hidden');
      } else if (isArtist) {
        openArtistBtn.classList.toggle('hidden', isArtistOverlayActive);
      } else {
        openArtistBtn.classList.toggle('hidden', isArtistOverlayActive);
      }
    }

    if (trackDetailsBtn) {
      trackDetailsBtn.classList.toggle('hidden', !isTrack);
    }

    if (deleteDiskBtn) {
      deleteDiskBtn.classList.toggle('hidden', !isTrack);
    }

    const dividers = this.trackMenu.querySelectorAll('.ctx-divider:not(.plugin-context-action)');
    if (dividers.length >= 2) {
      const isNavSectionVisible = Boolean(
        (openAlbumBtn && !openAlbumBtn.classList.contains('hidden')) ||
        (openArtistBtn && !openArtistBtn.classList.contains('hidden')) ||
        (trackDetailsBtn && !trackDetailsBtn.classList.contains('hidden'))
      );
      dividers[0].classList.toggle('hidden', !isNavSectionVisible);
    }

    const subMenu = document.getElementById('ctx-playlist-submenu');
    if (subMenu) {
      subMenu.innerHTML = '';
      const targets = (window.state.contextTracks && window.state.contextTracks.length > 0)
        ? window.state.contextTracks
        : (track ? [track] : []);

      // Если плейлистов больше 4 — добавляем быстрый поиск
      if (window.state.playlists.length > 4) {
        const searchInput = document.createElement('input');
        searchInput.type = 'text';
        searchInput.className = 'ctx-pl-search';
        searchInput.placeholder = 'Поиск плейлиста...';
        searchInput.addEventListener('click', (e) => e.stopPropagation());
        searchInput.addEventListener('input', (e) => {
          const filterQ = e.target.value.trim().toLowerCase();
          const convQ = window.convertKeyboardLayout ? window.convertKeyboardLayout(filterQ).toLowerCase() : '';
          
          subMenu.querySelectorAll('li:not(.ctx-search-container)').forEach(li => {
            const name = (li.textContent || '').toLowerCase();
            const match = !filterQ || name.includes(filterQ) || (convQ && name.includes(convQ)) || (window.fuzzyMatch && window.fuzzyMatch(name, filterQ).match);
            li.style.display = match ? 'block' : 'none';
          });
        });
        subMenu.appendChild(searchInput);
      }

      window.state.playlists.forEach(pl => {
        const li = document.createElement('li');
        li.textContent = pl.name;
        li.addEventListener('click', () => {
          let addedCount = 0;
          targets.forEach(t => {
            if (t && t.id && !pl.tracks.includes(t.id)) {
              pl.tracks.push(t.id);
              addedCount++;
            }
          });
          if (addedCount > 0) {
            window.api.db.savePlaylists(window.state.playlists);
            if (window.Playlists) window.Playlists.render();
            if (window.Toast) {
              const msg = targets.length > 1
                ? `Добавлено ${addedCount} трек(ов) в плейлист "${pl.name}"`
                : `Добавлено в плейлист "${pl.name}"`;
              window.Toast.success(msg);
            }
          } else if (window.Toast) {
            window.Toast.info(`Все треки уже в плейлисте "${pl.name}"`);
          }
          this.hideAll();
        });
        subMenu.appendChild(li);
      });

      if (window.state.playlists.length === 0) {
        subMenu.innerHTML = '<li style="opacity:0.5">No playlists</li>';
      }
    }

     this._renderPluginTrackActions(
 track
 );

    if (this.plMenu) {
      this.plMenu.classList.remove('visible');
      this.plMenu.classList.add('hidden');
    }
 this.trackMenu.classList.remove('hidden');
 this.trackMenu.classList.add('visible');

 this._positionRootMenu(
 this.trackMenu,
 e.clientX,
 e.clientY
 );
 }

 _positionPlaylistSubmenu() {
 const subMenu = document.getElementById('ctx-playlist-submenu');
 if (!subMenu) return;

 const parentItem = subMenu.closest('.has-submenu');
 if (!parentItem) return;

 const viewportPadding = 10;

 subMenu.style.top = '-6px';
 subMenu.style.bottom = 'auto';
 subMenu.style.left = '100%';
 subMenu.style.right = 'auto';
 subMenu.style.maxHeight = '';
 subMenu.style.overflowY = '';

 const parentRect = parentItem.getBoundingClientRect();

 const previousDisplay = subMenu.style.display;
 const previousVisibility = subMenu.style.visibility;
 const previousOpacity = subMenu.style.opacity;
 const previousPointerEvents = subMenu.style.pointerEvents;

 subMenu.style.display = 'block';
 subMenu.style.visibility = 'hidden';
 subMenu.style.opacity = '0';
 subMenu.style.pointerEvents = 'none';

 const naturalHeight = subMenu.scrollHeight;
 const subMenuWidth = subMenu.getBoundingClientRect().width;

 const maxAvailableHeight = Math.max(
 120,
 window.innerHeight - (viewportPadding * 2)
 );

 const renderedHeight = Math.min(
 naturalHeight,
 maxAvailableHeight
 );

 if (naturalHeight > maxAvailableHeight) {
 subMenu.style.maxHeight = `${maxAvailableHeight}px`;
 subMenu.style.overflowY = 'auto';
 }

 let viewportTop = parentRect.top - 6;

 if (
 viewportTop + renderedHeight >
 window.innerHeight - viewportPadding
 ) {
 viewportTop =
 window.innerHeight -
 viewportPadding -
 renderedHeight;
 }

 if (viewportTop < viewportPadding) {
 viewportTop = viewportPadding;
 }

 subMenu.style.top =
 `${viewportTop - parentRect.top}px`;

 const availableRight =
 window.innerWidth -
 parentRect.right -
 viewportPadding;

 const availableLeft =
 parentRect.left -
 viewportPadding;

 if (availableRight >= subMenuWidth) {
 subMenu.style.left = '100%';
 subMenu.style.right = 'auto';
 } else if (availableLeft >= subMenuWidth) {
 subMenu.style.left = 'auto';
 subMenu.style.right = '100%';
 } else {
 const desiredViewportLeft = Math.max(
 viewportPadding,
 Math.min(
 parentRect.right,
 window.innerWidth -
 viewportPadding -
 subMenuWidth
 )
 );

 subMenu.style.left =
 `${desiredViewportLeft - parentRect.left}px`;

 subMenu.style.right = 'auto';
 }

 subMenu.style.display = previousDisplay;
 subMenu.style.visibility = previousVisibility;
 subMenu.style.opacity = previousOpacity;
 subMenu.style.pointerEvents = previousPointerEvents;
 }

  _openExportDialog(tracks, name) {
    if (!Array.isArray(tracks) || tracks.length === 0) {
      window.Toast?.warn?.(window.i18n?.t?.('export_list_empty') || 'There are no tracks to export.');
      return;
    }
    document.getElementById('track-export-dialog')?.remove();
    const t = (key, fallback) => window.i18n?.t?.(key) || fallback;
    const fields = [
      { id: 'number', label: t('export_field_number', 'Track number'), group: 'basic', checked: true },
      { id: 'title', label: t('export_field_title', 'Title'), group: 'basic', checked: true },
      { id: 'artist', label: t('export_field_artist', 'Artist'), group: 'basic', checked: true },
      { id: 'album', label: t('export_field_album', 'Album'), group: 'basic', checked: true },
      { id: 'albumArtist', label: t('export_field_album_artist', 'Album artist'), group: 'basic', checked: false },
      { id: 'genre', label: t('export_field_genre', 'Genre'), group: 'basic', checked: false },
      { id: 'duration', label: t('export_field_duration', 'Duration'), group: 'basic', checked: true },
      { id: 'year', label: t('export_field_year', 'Year'), group: 'basic', checked: false },
      { id: 'trackNumber', label: t('export_field_track_number', 'Track number in album'), group: 'details', checked: false },
      { id: 'discNumber', label: t('export_field_disc_number', 'Disc number'), group: 'details', checked: false },
      { id: 'bpm', label: 'BPM', group: 'details', checked: false },
      { id: 'format', label: t('export_field_format', 'Audio format'), group: 'details', checked: false },
      { id: 'bitrate', label: t('export_field_bitrate', 'Bitrate'), group: 'details', checked: false },
      { id: 'sampleRate', label: t('export_field_sample_rate', 'Sample rate'), group: 'details', checked: false },
      { id: 'fileSize', label: t('export_field_file_size', 'File size'), group: 'details', checked: false },
      { id: 'dateAdded', label: t('export_field_date_added', 'Date added'), group: 'details', checked: false },
      { id: 'path', label: t('export_field_path', 'File path'), group: 'file', checked: false }
    ];
    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
    const fieldMarkup = group => fields.filter(field => field.group === group).map(field => `
      <label class="track-export-field"><input type="checkbox" value="${field.id}" ${field.checked ? 'checked' : ''}><span class="track-export-check" aria-hidden="true"></span><span>${escapeHtml(field.label)}</span></label>`).join('');
    const formats = [
      { value: 'txt', label: `TXT · ${t('export_format_text', 'Plain text')}` },
      { value: 'md', label: 'MD · Markdown' },
      { value: 'pdf', label: `PDF · ${t('export_format_pdf', 'Document')}` },
      { value: 'csv', label: `CSV · ${t('export_format_table', 'Spreadsheet')}` },
      { value: 'json', label: `JSON · ${t('export_format_data', 'Structured data')}` },
      { value: 'html', label: `HTML · ${t('export_format_web', 'Web document')}` }
    ];
    const formatOptionsMarkup = formats.map((format, index) => `
      <button type="button" class="dropdown-option ${index === 0 ? 'active' : ''}" role="option" aria-selected="${index === 0 ? 'true' : 'false'}" data-export-format-option="${format.value}">${escapeHtml(format.label)}</button>`).join('');
    const overlay = document.createElement('div');
    overlay.id = 'track-export-dialog';
    overlay.className = 'track-export-overlay';
    overlay.innerHTML = `
      <section class="track-export-dialog" role="dialog" aria-modal="true" aria-labelledby="track-export-title">
        <header class="track-export-header">
          <div class="track-export-heading-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3"/></svg></div>
          <div class="track-export-heading-copy"><span class="track-export-eyebrow">ORPHIRA / EXPORT</span><h2 id="track-export-title">${escapeHtml(t('export_dialog_title', 'Export track list'))}</h2><p>${escapeHtml(name)} · ${tracks.length} ${escapeHtml(t('tracks_count_label', 'tracks'))}</p></div>
          <button type="button" class="track-export-close" data-export-close aria-label="${escapeHtml(t('close', 'Close'))}">×</button>
        </header>
        <div class="track-export-body">
          <div class="track-export-preview"><div class="track-export-preview-icon"><svg viewBox="0 0 24 24"><path d="M8 5h12M8 12h12M8 19h12M3 5h.01M3 12h.01M3 19h.01"/></svg></div><div><strong>${escapeHtml(t('export_preview_title', 'Your export'))}</strong><span>${escapeHtml(tracks[0]?.title || tracks[0]?.name || '—')}${tracks.length > 1 ? ` · +${tracks.length - 1}` : ''}</span></div></div>
          <label class="track-export-format-label" id="track-export-format-label">${escapeHtml(t('export_format_label', 'File format'))}</label>
          <div class="track-export-format-wrap">
            <div class="custom-dropdown settings-dropdown track-export-format-dropdown" id="track-export-format-dropdown">
              <button type="button" class="dropdown-selected" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="track-export-format-label track-export-format-value-label"><span id="track-export-format-value-label">${escapeHtml(formats[0].label)}</span><svg class="caret-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
              <div class="dropdown-options" role="listbox" aria-labelledby="track-export-format-label">${formatOptionsMarkup}</div>
              <input type="hidden" id="track-export-format" value="txt">
            </div>
          </div>
          <div class="track-export-fields-head"><div><strong>${escapeHtml(t('export_fields_title', 'Include in each row'))}</strong><span>${escapeHtml(t('export_fields_hint', 'Choose the information to write next to each track.'))}</span></div><div class="track-export-quick-actions"><button type="button" data-export-essential>${escapeHtml(t('export_essential', 'Essentials'))}</button><button type="button" data-export-all>${escapeHtml(t('select_all', 'All'))}</button></div></div>
          <div class="track-export-fields-grid">
            <section class="track-export-field-group"><h3>${escapeHtml(t('export_group_basic', 'Track information'))}</h3>${fieldMarkup('basic')}</section>
            <section class="track-export-field-group"><h3>${escapeHtml(t('export_group_details', 'Audio details'))}</h3>${fieldMarkup('details')}</section>
            <section class="track-export-field-group"><h3>${escapeHtml(t('export_group_file', 'File'))}</h3>${fieldMarkup('file')}</section>
          </div>
        </div>
        <footer class="track-export-footer"><span class="track-export-selected-count">${escapeHtml(t('export_selected_prefix', 'Selected'))} <strong data-export-count>5</strong> ${escapeHtml(t('export_fields_suffix', 'fields'))}</span><div><button type="button" class="track-export-cancel" data-export-close>${escapeHtml(t('cancel', 'Cancel'))}</button><button type="button" class="track-export-save" data-export-save><svg viewBox="0 0 24 24"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3"/></svg>${escapeHtml(t('export_save_button', 'Choose location & export'))}</button></div></footer>
      </section>`;
    document.body.appendChild(overlay);

    const checkboxList = () => [...overlay.querySelectorAll('.track-export-field input[type="checkbox"]')];
    const countEl = overlay.querySelector('[data-export-count]');
    const saveButton = overlay.querySelector('[data-export-save]');
    const formatDropdown = overlay.querySelector('#track-export-format-dropdown');
    const formatTrigger = formatDropdown?.querySelector('.dropdown-selected');
    const formatMenu = formatDropdown?.querySelector('.dropdown-options');
    const formatValue = overlay.querySelector('#track-export-format');
    const formatLabel = overlay.querySelector('#track-export-format-value-label');
    const closeFormatDropdown = () => {
      formatDropdown?.classList.remove('open');
      formatMenu?.classList.remove('show');
      formatTrigger?.setAttribute('aria-expanded', 'false');
    };
    formatTrigger?.addEventListener('click', event => {
      event.stopPropagation();
      const shouldOpen = !formatMenu?.classList.contains('show');
      overlay.querySelectorAll('.track-export-format-dropdown .dropdown-options.show').forEach(menu => menu.classList.remove('show'));
      if (shouldOpen) {
        formatDropdown.classList.add('open');
        formatMenu?.classList.add('show');
        formatTrigger.setAttribute('aria-expanded', 'true');
      } else closeFormatDropdown();
    });
    formatMenu?.querySelectorAll('[data-export-format-option]').forEach(option => {
      option.addEventListener('click', event => {
        event.stopPropagation();
        const value = option.dataset.exportFormatOption;
        if (!formats.some(format => format.value === value)) return;
        if (formatValue) formatValue.value = value;
        if (formatLabel) formatLabel.textContent = option.textContent.trim();
        formatMenu.querySelectorAll('[data-export-format-option]').forEach(item => {
          const active = item === option;
          item.classList.toggle('active', active);
          item.setAttribute('aria-selected', String(active));
        });
        closeFormatDropdown();
      });
    });
    const onFormatOutside = event => {
      if (formatDropdown && !formatDropdown.contains(event.target)) closeFormatDropdown();
    };
    document.addEventListener('pointerdown', onFormatOutside, true);
    const updateSelection = () => {
      const selectedCount = checkboxList().filter(input => input.checked).length;
      if (countEl) countEl.textContent = String(selectedCount);
      if (saveButton) saveButton.disabled = selectedCount === 0;
    };
    checkboxList().forEach(input => input.addEventListener('change', updateSelection));
    overlay.querySelector('[data-export-essential]')?.addEventListener('click', () => {
      checkboxList().forEach(input => { input.checked = ['number', 'title', 'artist', 'album', 'duration'].includes(input.value); });
      updateSelection();
    });
    overlay.querySelector('[data-export-all]')?.addEventListener('click', () => {
      checkboxList().forEach(input => { input.checked = true; });
      updateSelection();
    });
    const close = () => {
      overlay.classList.add('is-closing');
      const remove = () => { overlay.remove(); document.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerdown', onFormatOutside, true); };
      overlay.addEventListener('animationend', event => { if (event.target === overlay) remove(); }, { once: true });
      setTimeout(remove, 190);
    };
    const onKey = event => {
      if (event.key === 'Escape' && overlay.isConnected) { event.preventDefault(); if (formatMenu?.classList.contains('show')) { closeFormatDropdown(); return; } close(); }
    };
    document.addEventListener('keydown', onKey, true);
    overlay.querySelectorAll('[data-export-close]').forEach(button => button.addEventListener('click', close));
    overlay.addEventListener('pointerdown', event => { if (event.target === overlay) close(); });
    saveButton?.addEventListener('click', async () => {
      const selectedFields = checkboxList().filter(input => input.checked).map(input => input.value);
      if (!selectedFields.length) return;
      saveButton.disabled = true;
      saveButton.classList.add('is-loading');
      try {
        const saved = await this._exportTrackList(tracks, name, {
          fields: selectedFields,
          format: formatValue?.value || 'txt'
        });
        if (saved) close();
      } finally {
        if (saveButton.isConnected) {
          saveButton.disabled = false;
          saveButton.classList.remove('is-loading');
        }
      }
    });
    updateSelection();
    overlay.querySelector('.track-export-close')?.focus();
  }

  async _exportTrackList(tracks, name, options = {}) {
    if (!Array.isArray(tracks) || tracks.length === 0) {
      window.Toast?.warn?.(window.i18n?.t?.('export_list_empty') || 'There are no tracks to export.');
      return;
    }
    const payload = {
      name,
      language: String(window.state?.config?.language || 'en').toLowerCase().split('-')[0],
      format: options.format || 'txt',
      fields: Array.isArray(options.fields) ? options.fields : [],
      tracks: tracks.map(track => ({
        title: track?.title || track?.name || '',
        artist: track?.artist || track?.albumArtist || '',
        album: track?.album || '',
        albumArtist: track?.albumArtist || '',
        genre: track?.genre || track?.genres || '',
        duration: track?.duration ?? track?.durationSec ?? track?.length ?? 0,
        year: track?.year || '',
        trackNumber: track?.trackNumber || track?.track || '',
        discNumber: track?.discNumber || track?.disc || '',
        bpm: track?.bpm || track?.tempo || '',
        format: track?.format || track?.codec || (track?.path ? String(track.path).split('.').pop() : ''),
        bitrate: track?.bitrate || '',
        sampleRate: track?.sampleRate || '',
        fileSize: track?.fileSize || track?.size || '',
        dateAdded: track?.dateAdded || track?.addedAt || '',
        path: track?.path || ''
      }))
    };
    try {
      const result = await window.api?.library?.exportTrackList?.(payload);
      if (!result || result.canceled) return false;
      window.Toast?.success?.(window.i18n?.t?.('export_list_saved') || 'Track list exported.');
      return true;
    } catch (error) {
      console.error('[ContextMenu] Track list export failed:', error);
      window.Toast?.error?.(window.i18n?.t?.('export_list_failed') || 'Could not export the track list.');
      return false;
    }
  }

  showPlaylistMenu(e, plId) {
    this._cancelCloseTimer();
    window.contextPlaylistId = plId;

    const pinBtn = document.getElementById('ctx-pl-pin');
    if (pinBtn) {
      const pl = window.state.playlists.find(p => p.id === plId);
      if (pl) {
        const key = pl.pinned ? 'ctx_pl_unpin' : 'ctx_pl_pin';
        const fallback = pl.pinned ? 'Открепить плейлист' : 'Закрепить плейлист';
        pinBtn.textContent = window.i18n?.t(key) || fallback;
      }
    }

    if (!this.plMenu) return;
    const exportPlaylistButton = document.getElementById('ctx-pl-export');
    const playlistTracks = window.Playlists?.getPlaylistTracks?.(plId) || [];
    if (exportPlaylistButton) exportPlaylistButton.classList.toggle('hidden', playlistTracks.length === 0);

    if (this.trackMenu) {
      this.trackMenu.classList.remove('visible');
      this.trackMenu.classList.add('hidden');
    }
 this.plMenu.classList.remove('hidden');
 this.plMenu.classList.add('visible');

 this._positionRootMenu(
 this.plMenu,
 e.clientX,
 e.clientY
 );
  }

  hideAll() {
    this._cancelCloseTimer();
    this._clearHighlight();
    if (this.trackMenu) {
      this.trackMenu.classList.remove('visible');
      this.trackMenu.classList.add('hidden');
    }
    if (this.plMenu) {
      this.plMenu.classList.remove('visible');
      this.plMenu.classList.add('hidden');
    }
  }

  _highlightTrackRow(rowEl) {
    this._clearHighlight();
    if (rowEl) {
      this.activeTrackRow = rowEl;
      this.activeTrackRow.classList.add('context-active');
      this.activeTrackRow._onMouseLeave = () => this._startCloseTimer();
      this.activeTrackRow._onMouseEnter = () => this._cancelCloseTimer();
      this.activeTrackRow.addEventListener('mouseleave', this.activeTrackRow._onMouseLeave);
      this.activeTrackRow.addEventListener('mouseenter', this.activeTrackRow._onMouseEnter);
    }
  }

  _clearHighlight() {
    if (this.activeTrackRow) {
      if (this.activeTrackRow._onMouseLeave) {
        this.activeTrackRow.removeEventListener('mouseleave', this.activeTrackRow._onMouseLeave);
      }
      if (this.activeTrackRow._onMouseEnter) {
        this.activeTrackRow.removeEventListener('mouseenter', this.activeTrackRow._onMouseEnter);
      }
      this.activeTrackRow.classList.remove('context-active');
      this.activeTrackRow = null;
    }
  }

  _startCloseTimer() {
    this._cancelCloseTimer();
    this.closeTimer = setTimeout(() => {
      this.hideAll();
    }, this.gracePeriod);
  }

  _cancelCloseTimer() {
    if (this.closeTimer) {
      clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }
  }

 _renderPluginTrackActions(
 track
 ) {
 if (!this.trackMenu) {
 return;
 }

 this.trackMenu
 .querySelectorAll(
 '.plugin-context-action'
 )
 .forEach(
 element =>
 element.remove()
 );

 if (!track) {
   return;
 }

 const actions =
 window.PluginRuntime
 ?.getContextActions?.() ||
 [];

 if (
 actions.length === 0
 ) {
 return;
 }

 const divider =
 document.createElement(
 'div'
 );

 divider.className =
 'ctx-divider plugin-context-action';

 this.trackMenu
 .appendChild(
 divider
 );

 for (
 const action
 of actions
 ) {
 const item =
 document.createElement(
 'li'
 );

 item.className =
 'plugin-context-action';

 item.textContent =
 action.title;

 item.addEventListener(
 'click',
 async () => {
 this.hideAll();

 await window.PluginRuntime
 ?.invokeCallback(
 action,
 {
 track:
 window
 .OrphiraPluginApi
 .safeTrack(track)
 }
 );
 }
 );

 this.trackMenu
 .appendChild(item);
 }
 }
  
}

window.ContextMenu = new ContextMenuManager();