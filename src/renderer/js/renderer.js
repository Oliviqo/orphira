/**
 * ORPHIRA - MAIN RENDERER ENTRY POINT
 * Главная точка входа браузерного процесса Renderer: инициализация событий DOM и контроллеров
 */

window.addEventListener('beforeunload', () => {
  if (window.State?.saveQueueToConfig) {
    window.State.saveQueueToConfig();
  }
});

let isMiniPlayer = false;
let wasNormalLyricsOpen = false;

/** Переключение компоновки элементов при смене режима обычного / мини-плеера */
function applyMiniPlayerUI(active) {
  window.isMiniPlayer = active;
}

window.applyMiniPlayerUI = applyMiniPlayerUI;

function initWindowControls() {
  document.getElementById('btn-minimize')?.addEventListener('click', () => window.api.window.control('minimize'));
  document.getElementById('btn-maximize')?.addEventListener('click', () => window.api.window.control('maximize'));
  document.getElementById('btn-close')?.addEventListener('click', () => window.api.window.control('close'));

  // Кнопка настроек в Titlebar переключает сайдбар в режим Настроек
  document.getElementById('btn-settings')?.addEventListener('click', () => {
    document.getElementById('btn-mode-settings')?.click();
  });

  const titlebarCenter = document.querySelector('.titlebar-center');
  if (titlebarCenter) {
    titlebarCenter.addEventListener('dblclick', () => window.api.window.control('maximize'));
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F11') {
      e.preventDefault();
      window.api.window.control('toggle-fullscreen');
    }
  });
}

function initPlayerControls() {
  const btnPlay = document.getElementById('btn-play-pause');
  const btnNext = document.getElementById('btn-next');
  const btnPrev = document.getElementById('btn-prev');
  const btnShuffle = document.getElementById('btn-shuffle');
  const btnRepeat = document.getElementById('btn-repeat');
  const volume = document.getElementById('ui-volume');
  const btnMute = document.getElementById('btn-mute');

  btnPlay?.addEventListener('click', () => {
    if (window.AudioEngine.isPlaying) {
      window.AudioEngine.pause();
    } else {
      if (window.state.currentIndex !== -1 && !window.AudioEngine.audioElement.src) {
        window.State.playTrack(window.state.currentIndex, false);
      } else {
        window.AudioEngine.play();
      }
    }
  });

  btnNext?.addEventListener('click', () => window.State.playNext());
  btnPrev?.addEventListener('click', () => window.State.playPrev());

  btnShuffle?.addEventListener('click', () => {
    window.state.shuffle = !window.state.shuffle;
    window.state.config.lastState.shuffle = window.state.shuffle;
    window.api.db.saveConfig(window.state.config);
    if (window.state.shuffle) {
      const currentTrack = window.state.playbackList.find(t => t.id === window.state.currentTrackId);
      window.State.generateShuffledList(currentTrack);
    }
    window.State.updateModeUI();
  });

  btnRepeat?.addEventListener('click', () => {
    window.state.repeat = (window.state.repeat + 1) % 3;
    window.state.config.lastState.repeat = window.state.repeat;
    window.api.db.saveConfig(window.state.config);
    window.State.updateModeUI();
  });

  // Логика управления громкостью и динамической иконкой громкости
  const svgVolHigh = `<svg class="icon" id="icon-volume" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`;
  const svgVolMute = `<svg class="icon" id="icon-volume" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;

 let volumeSaveTimer = null;

 const scheduleVolumeSave = () => {
  if (volumeSaveTimer) {
   clearTimeout(
    volumeSaveTimer
   );
  }

  volumeSaveTimer =
   setTimeout(() => {
    volumeSaveTimer = null;

    if (
     window.state?.config
    ) {
     window.api.db.saveConfig(
      window.state.config
     );
    }
   }, 300);
 };

  const updateVolumeIcon = (val) => {
    if (!btnMute) return;
    btnMute.innerHTML = parseFloat(val) === 0 ? svgVolMute : svgVolHigh;
  };

 volume?.addEventListener('input', (e) => {
  const val =
   e.target.value;

  window.AudioEngine.setVolume(
   val / 100
  );

  window.state.config.lastState.volume =
   val;

  scheduleVolumeSave();
  updateVolumeIcon(
   val
  );

  if (
   window.FullscreenPlayer
  ) {
   window.FullscreenPlayer
    .syncVolumeUI();
  }
 });

  btnMute?.addEventListener('click', () => {
    if (parseFloat(volume.value) > 0) {
      volume.dataset.lastVol = volume.value;
      volume.value = 0;
      window.AudioEngine.setVolume(0);
      updateVolumeIcon(0);
    } else {
      const last = volume.dataset.lastVol || 50;
      volume.value = last;
      window.AudioEngine.setVolume(last / 100);
      updateVolumeIcon(last);
    }
    if (window.FullscreenPlayer) window.FullscreenPlayer.syncVolumeUI();
  });

  // Переключение текста песни с бесшовной версткой
  document.getElementById('btn-lyrics-toggle')?.addEventListener('click', () => {
    const lyricsPanel = document.getElementById('lyrics-panel');
    let isOpen = false;
    if (window.isMiniPlayer) {
      document.body.classList.toggle('mini-lyrics-open');
      lyricsPanel?.classList.remove('hidden');
      isOpen = document.body.classList.contains('mini-lyrics-open');
    } else {
      lyricsPanel?.classList.toggle('hidden');
      isOpen = !lyricsPanel?.classList.contains('hidden');
    }
    const currentTrack = window.state.library.find(t => t.id === window.state.currentTrackId);
    if (currentTrack && window.Lyrics) {
      window.Lyrics.parseAndRender(currentTrack);
      if (isOpen) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            window.Lyrics.scrollToCurrentLine(true);
          });
        });
      }
    }
  });

  document.getElementById('btn-close-lyrics')?.addEventListener('click', () => {
    document.getElementById('lyrics-panel')?.classList.add('hidden');
    document.body.classList.remove('mini-lyrics-open');
  });
}

/**
 * Расширяет область взаимодействия с тонкими регуляторами громкости,
 * не изменяя их визуальную толщину.
 */
function initVolumeHitAreas() {
    const setupVolumeHitArea = (input, wrapper) => {
        if (!input || !wrapper || wrapper.querySelector('.volume-hit-area')) {
            return;
        }

        const hitArea = document.createElement('div');
        hitArea.className = 'volume-hit-area';
        wrapper.appendChild(hitArea);

        const syncHitAreaGeometry = () => {
            const inputRect = input.getBoundingClientRect();
            const wrapperRect = wrapper.getBoundingClientRect();

            hitArea.style.left = `${inputRect.left - wrapperRect.left}px`;
            hitArea.style.top = `${inputRect.top - wrapperRect.top + (inputRect.height / 2) - 10}px`;
            hitArea.style.width = `${inputRect.width}px`;
        };

        const applyVolumeFromPointer = (clientX) => {
            const rect = hitArea.getBoundingClientRect();
            if (rect.width <= 0) {
                return;
            }

            const ratio = Math.min(
                1,
                Math.max(
                    0,
                    (clientX - rect.left) / rect.width
                )
            );

            input.value = String(ratio * 100);
            input.dispatchEvent(
                new Event('input', {
                    bubbles: true
                })
            );
        };

        const handlePointerDown = (event) => {
            if (
                event.button !== undefined &&
                event.button !== 0
            ) {
                return;
            }

            event.preventDefault();
            applyVolumeFromPointer(event.clientX);

            const handlePointerMove = (moveEvent) => {
                moveEvent.preventDefault();
                applyVolumeFromPointer(moveEvent.clientX);
            };

            const handlePointerUp = () => {
                window.removeEventListener(
                    'pointermove',
                    handlePointerMove
                );
                window.removeEventListener(
                    'pointerup',
                    handlePointerUp
                );
                window.removeEventListener(
                    'pointercancel',
                    handlePointerUp
                );
            };

            window.addEventListener(
                'pointermove',
                handlePointerMove,
                { passive: false }
            );
            window.addEventListener(
                'pointerup',
                handlePointerUp
            );
            window.addEventListener(
                'pointercancel',
                handlePointerUp
            );
        };

        hitArea.addEventListener(
            'pointerdown',
            handlePointerDown
        );

        syncHitAreaGeometry();

        if (typeof ResizeObserver === 'function') {
            const observer = new ResizeObserver(
                syncHitAreaGeometry
            );

            observer.observe(input);
            observer.observe(wrapper);
        }

        window.addEventListener(
            'resize',
            syncHitAreaGeometry
        );
    };

    setupVolumeHitArea(
        document.getElementById('ui-volume'),
        document.querySelector('.volume-control')
    );

    setupVolumeHitArea(
        document.getElementById('fs-volume'),
        document.querySelector('.fullscreen-volume-wrapper')
    );
}

function initSpeedControl() {
  // Audio Control Center использует единую систему аудионастроек.
  // Инициализация выполняется после создания AudioEngine.
  window.AudioSettingsController?.init();
  window.AudioControlCenter?.init();
}

// Главная инициализация приложения после загрузки DOM
document.addEventListener('DOMContentLoaded', async () => {
  try {
    window.SplashProgress?.init();
    window.SplashProgress?.setStage('splash_starting', 2);

    // 1. Инициализация главного состояния (загрузка БД, библиотеки и конфигурации)
 if (window.State) {
 await window.State.init();
 }
 if (
 window.ReferenceFullscreenPlayerTheme
 ) {
 window.ReferenceFullscreenPlayerTheme
 .applyConfiguredTheme();
 }

    // 2. Инициализация локализации с гарантированной загрузкой JSON-файла
    if (window.i18n) {
      const activeLang = window.state?.config?.language || 'en';
      await window.i18n.setLanguage(activeLang);
    }

 if (
  typeof window.createAudioEngine ===
  'function'
 ) {
  await window.StartupManager.runCritical(
   'audio-engine',
   () => {
    const audioEngine =
     window.createAudioEngine();
    const lastState =
     window.state?.config?.lastState ||
     {};
    const savedVolume =
     Number(lastState.volume);
    const normalizedVolume =
     Number.isFinite(savedVolume)
      ? Math.max(
       0,
       Math.min(
        100,
        savedVolume
       )
      )
      : 50;
    const savedPlaybackRate =
     Number(lastState.playbackRate);
    const normalizedPlaybackRate =
     Number.isFinite(savedPlaybackRate)
      ? Math.max(
       0.2,
       Math.min(
        2,
        savedPlaybackRate
       )
      )
      : 1.0;

    audioEngine.setVolume(
     normalizedVolume / 100
    );
    audioEngine.setPlaybackRate(
     normalizedPlaybackRate
    );
   },
   10000
  );
 }

  if (
 window.PowerResume
 ) {
 window.PowerResume.init();
 }

 const appName = window.state?.appIdentity?.name || 'Orphira';
    document.title = appName;

    const titlebarTitle = document.querySelector('.titlebar-title');
    if (titlebarTitle) {
      titlebarTitle.textContent = appName;
    }

    const splashAppName = document.getElementById('splash-app-name');
    if (splashAppName) {
      splashAppName.textContent = appName;
    }

    if (window.SplashProgress) {
      window.SplashProgress.refreshLanguage();
      window.SplashProgress.setStage('splash_interface', 74);
    }

    if (window.Playlists) window.Playlists.cleanOrphanTracks();
    initStars();
    initWindowControls();
 initPlayerControls();
 initVolumeHitAreas();
 initSpeedControl();
 window.ListeningStatistics?.init?.();
  window.SleepTimer?.init();

// Инициализация компонентов выполняется независимо, чтобы сбой одного модуля не останавливал запуск приложения.
if (window.Equalizer) {
 await window.StartupManager.runOptional(
  'equalizer',
  () => window.Equalizer.init()
 );
}

if (window.SettingsView) {
 await window.StartupManager.runOptional(
 'settings-view',
 () => window.SettingsView.init()
 );
}
window.Hotkeys?.init?.();
if (window.SettingsEnhancements) {
 await window.StartupManager.runOptional(
 'settings-enhancements',
 () => window.SettingsEnhancements.init()
 );
}

if (window.LibraryViewTransitions) {
 window.LibraryViewTransitions.init();
}

if (window.SettingsViewTransition) {
 window.SettingsViewTransition.init();
}

if (window.LibraryViews) {
 await window.StartupManager.runOptional(
  'library-views',
  () => window.LibraryViews.init()
 );
}

if (window.QueuePanel) {
 await window.StartupManager.runOptional(
  'queue-panel',
  () => window.QueuePanel.init()
 );
}

  window.SplashProgress?.setStage(
 'splash_audio',
 82
 );

 // Глобальная функция выхода из настроек
function applyExitSettings() {
 const btnSettings =
 document.getElementById(
 'btn-mode-settings'
 );
 const musicView =
 document.getElementById(
 'sidebar-music-view'
 );
 const settingsView =
 document.getElementById(
 'sidebar-settings-view'
 );
 const settingsContainer =
 document.getElementById(
 'settings-view-container'
 );
 const mainHeaderBar =
 document.getElementById(
 'main-header-bar'
 );
 const libraryTabs =
 document.getElementById(
 'library-tabs'
 );
 const gridView =
 document.getElementById(
 'library-grid-view'
 );
 const tracklistView =
 document.getElementById(
 'tracklist-view'
 );

 btnSettings?.classList.remove(
 'active'
 );
 settingsView?.classList.add(
 'hidden'
 );
 settingsContainer?.classList.add(
 'hidden'
 );
 musicView?.classList.remove(
 'hidden'
 );
 mainHeaderBar?.classList.remove(
 'hidden'
 );

 if (
 window.state.activeNav ===
 'library'
 ) {
 libraryTabs?.classList.remove(
 'hidden'
 );

 const currentView =
 window.LibraryViews
 ?.currentView ||
 'tracks';

 if (currentView === 'tracks') {
 gridView?.classList.add(
 'hidden'
 );
 tracklistView?.classList.remove(
 'hidden'
 );
 } else {
 tracklistView?.classList.add(
 'hidden'
 );
 gridView?.classList.remove(
 'hidden'
 );
 }
 } else {
 libraryTabs?.classList.add(
 'hidden'
 );
 gridView?.classList.add(
 'hidden'
 );
 tracklistView?.classList.remove(
 'hidden'
 );
 }

 if (window.Search) {
 if (window.Search.inputEl) {
 const queryToRestore =
 window.Search.savedLibraryQuery ||
 '';

 window.Search.inputEl.value =
 queryToRestore;

 window.Search._toggleClearButton(
 queryToRestore.length > 0
 );
 }

 window.Search.syncContext();
 window.Search.hideHistoryDropdown();
 }
}

function exitSettings() {
 if (window.SettingsViewTransition) {
 window.SettingsViewTransition.exit(
 () => {
 applyExitSettings();
 }
 );

 return;
 }

 applyExitSettings();
}

window.exitSettings = exitSettings;

const btnSettings = document.getElementById('btn-mode-settings');
const settingsView = document.getElementById('sidebar-settings-view');
const settingsContainer = document.getElementById('settings-view-container');
const musicView = document.getElementById('sidebar-music-view');

btnSettings?.addEventListener('click', () => {
 const isSettingsOpen =
 settingsContainer &&
 !settingsContainer.classList.contains(
 'hidden'
 );

 if (isSettingsOpen) {
 exitSettings();
 return;
 }

 const applySettingsView = () => {
 if (window.Search) {
 if (
 !window.Search.isSettingsActive() &&
 window.Search.inputEl
 ) {
 window.Search.savedLibraryQuery =
 window.Search.inputEl.value;
 }

 if (window.Search.inputEl) {
 window.Search.inputEl.value =
 '';
 }

 window.Search._toggleClearButton(
 false
 );
 window.Search.hideHistoryDropdown();
 }

 btnSettings.classList.add('active');
 settingsView?.classList.remove('hidden');
 musicView?.classList.add('hidden');

 // Скрываем верхнюю панель "Моя Музыка" при входе в Настройки
 document.getElementById(
 'main-header-bar'
 )?.classList.add('hidden');

 document.getElementById(
 'library-tabs'
 )?.classList.add('hidden');

 document.getElementById(
 'tracklist-view'
 )?.classList.add(
 'hidden'
 );

 document.getElementById(
 'library-grid-view'
 )?.classList.add(
 'hidden'
 );

 document.getElementById(
 'empty-state'
 )?.classList.add('hidden');

 settingsContainer?.classList.remove(
 'hidden'
 );

 if (window.Search) {
 window.Search.syncContext();
 }

 document.querySelectorAll(
 '#sidebar-settings-view .nav-item[data-settings-cat]'
 ).forEach(
 el =>
 el.classList.remove('active')
 );

 const rememberedCategory = window.SettingsView?.getRememberedCategory?.() || 'all';
 const rememberedItem = document.querySelector(
  `#sidebar-settings-view .nav-item[data-settings-cat="${rememberedCategory}"]`
 );
 (rememberedItem || document.querySelector('#sidebar-settings-view .nav-item[data-settings-cat="all"]'))?.classList.add('active');

 if (window.SettingsView) {
  window.SettingsView.renderCategory(rememberedCategory, { persist: false });
 }
 };

 if (window.SettingsViewTransition) {
 window.SettingsViewTransition.enter(
 applySettingsView
 );

 return;
 }

 applySettingsView();
});
  
 if (window.Timeline) {
 window.Timeline.init({
 onTrackEnd: () => {
 if (window.SleepTimer?.isWaitingForTrackEnd) {
 window.SleepTimer.handleTrackFinished();
 return;
 }
 window.State.playNext();
 },
 onTimeUpdate: (cTime) => window.Lyrics?.syncHighlight(cTime)
 });
 }


    if (window.Tracklist) window.Tracklist.init();
    if (window.Playlists) window.Playlists.init();
    if (window.Voidwave) window.Voidwave.init();
    if (window.Search) window.Search.init();
    if (window.DragDrop) window.DragDrop.init();
    if (window.ContextMenu) window.ContextMenu.init();
    if (window.Modals) window.Modals.init();
    if (window.IpcBridge) window.IpcBridge.init();

     window.SplashProgress?.setStage(
 'splash_session',
 90
 );

    // Восстановление последнего проигрываемого трека с точной позицией времени
    if (window.state.config.lastState?.trackId) {
      const trackIndex = window.state.library.findIndex(t => t.id === window.state.config.lastState.trackId);
      if (trackIndex !== -1) {
        const track = window.state.library[trackIndex];
        window.state.currentIndex = trackIndex;
        window.state.currentTrackId = track.id;
        if (window.state.config.lastState?.currentQueueId) {
          window.state.currentQueueId = window.state.config.lastState.currentQueueId;
        }
        window.State.loadTrackToUI(track, false);
        let restoredTime = window.state.config.lastState.currentTime || 0;
        if (track.duration && restoredTime >= track.duration - 1.5) {
          restoredTime = 0;
        }
        window.AudioEngine.loadTrack(track.path, false, false).then(() => {
          const audio = window.AudioEngine.audioElement;
          if (audio) {
            const applyTime = () => {
              try {
                audio.currentTime = restoredTime;
              } catch (e) {}
              if (window.Timeline) window.Timeline.updateUI(restoredTime, track.duration);
              if (window.FullscreenPlayer) window.FullscreenPlayer.syncProgress(restoredTime, track.duration);
            };
            if (audio.readyState >= 1) applyTime();
            else audio.addEventListener('loadedmetadata', applyTime, { once: true });
          }
        });
      }
    } 

 if (
 window.state.shuffle &&
 (
 !Array.isArray(
 window.state.playbackShuffledList
 ) ||
 window.state.playbackShuffledList.length ===
 0
 )
 ) {
 window.State.generateShuffledList();
 }

 window.SplashProgress?.setStage(
 'splash_session',
 96
 );

    window.State.updateModeUI();
    if (window.Tracklist) window.Tracklist.render();
    if (window.Playlists) window.Playlists.render();

 if (window.SplashProgress) {
   window.SplashProgress.complete();
   await window.SplashProgress.waitUntilComplete();
 }

 // Wait for the final interface frame and fonts before dismissing the splash.
 await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
 if (document.fonts?.ready) await Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 900))]);
 await new Promise(resolve => setTimeout(resolve, 180));

 window.StartupManager?.markReady();
 window.__ORPHIRA_STARTUP_READY__ = true;
 window.dispatchEvent(new Event('orphira:ready'));
 if (typeof window.hideSplash === 'function') window.hideSplash();

 // Nonessential services start after the first interactive frame so they cannot
 // compete with the initial library render and make the app feel frozen.
 const startDeferredServices = () => {
  if (window.UpdateUI) {
   window.StartupManager?.startOptional(
    'update-ui',
    () => window.UpdateUI.init(),
    5000
   );
  }
  if (window.PluginRuntime) {
   window.StartupManager?.startOptional(
    'plugins',
    () => window.PluginRuntime.init(),
    10000
   );
  }
 };
 if (typeof window.requestIdleCallback === 'function') {
  window.requestIdleCallback(startDeferredServices, { timeout: 1200 });
 } else {
  setTimeout(startDeferredServices, 320);
 }

 if (
  window.api?.shuffleDiagnostics?.writeLibrary &&
  Array.isArray(window.state?.library)
 ) {
  window.StartupManager?.startOptional(
   'library-analytics',
   () => {
    const analyticsLibrary =
     window.state.library.map(
      track => ({
       id: track.id,
       artist: track.artist,
       album: track.album,
       albumArtist: track.albumArtist,
       duration: track.duration,
       size: track.size,
       lossless: track.lossless,
       analyticsArtistCredits:
        window.ArtistIdentity
         ?.getTrackCredits(track)
         ?.map(credit => credit.name) ||
        [
         track.artist ||
         'Unknown Artist'
        ]
      })
     );

    return window.api.shuffleDiagnostics
     .writeLibrary(
      analyticsLibrary
     );
   },
   15000
  );
 }
 } catch (error) {
  console.error(
   '[Renderer Startup]',
   error
  );

  if (window.api?.logError) {
   window.api.logError(
    error?.stack ||
    error?.toString() ||
    String(error)
   );
  }

  window.__ORPHIRA_STARTUP_FAILED__ = true;
  const splash = document.getElementById('cosmicLoading');
  const splashText = splash?.querySelector('.loading-text');
  const retryButton = document.getElementById('splash-retry');
  if (splashText) splashText.textContent = window.i18n?.t?.('splash_startup_error') || 'Startup could not finish';
  if (retryButton) {
   retryButton.hidden = false;
   retryButton.addEventListener('click', () => window.location.reload(), { once: true });
  }
 }
});