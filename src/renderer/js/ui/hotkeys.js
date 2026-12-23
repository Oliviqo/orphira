/* ORPHIRA — centralized, keyboard-layout-independent shortcuts */
class OrphiraHotkeysManager {
  constructor() {
    this.initialized = false;
    this.captureAction = null;
    this.captureButton = null;
    this.defaults = {
      playPause: { key: ' ', code: 'Space', ctrl: false, alt: false, shift: false, meta: false },
      next: { key: 'ArrowRight', code: 'ArrowRight', ctrl: true, alt: false, shift: false, meta: false },
      previous: { key: 'ArrowLeft', code: 'ArrowLeft', ctrl: true, alt: false, shift: false, meta: false },
      seekBackward: { key: 'ArrowLeft', code: 'ArrowLeft', ctrl: false, alt: false, shift: false, meta: false },
      seekForward: { key: 'ArrowRight', code: 'ArrowRight', ctrl: false, alt: false, shift: false, meta: false },
      volumeUp: { key: 'ArrowUp', code: 'ArrowUp', ctrl: false, alt: false, shift: false, meta: false },
      volumeDown: { key: 'ArrowDown', code: 'ArrowDown', ctrl: false, alt: false, shift: false, meta: false },
      mute: { key: 'm', code: 'KeyM', ctrl: false, alt: false, shift: false, meta: false },
      search: { key: 'k', code: 'KeyK', ctrl: true, alt: false, shift: false, meta: false },
      tracks: { key: '1', code: 'Digit1', ctrl: true, alt: false, shift: false, meta: false },
      albums: { key: '2', code: 'Digit2', ctrl: true, alt: false, shift: false, meta: false },
      artists: { key: '3', code: 'Digit3', ctrl: true, alt: false, shift: false, meta: false },
      folders: { key: '4', code: 'Digit4', ctrl: true, alt: false, shift: false, meta: false },
      settings: { key: ',', code: 'Comma', ctrl: true, alt: false, shift: false, meta: false },
      statistics: { key: 's', code: 'KeyS', ctrl: true, alt: false, shift: true, meta: false },
      voidwave: { key: '5', code: 'Digit5', ctrl: true, alt: false, shift: false, meta: false },
      fullscreen: { key: 'f', code: 'KeyF', ctrl: false, alt: false, shift: false, meta: false },
      queue: { key: 'q', code: 'KeyQ', ctrl: true, alt: false, shift: false, meta: false },
      sleepTimer: { key: 's', code: 'KeyS', ctrl: false, alt: true, shift: false, meta: false },
      equalizer: { key: 'e', code: 'KeyE', ctrl: false, alt: true, shift: false, meta: false }
    };
    this.definitions = [
      ['playPause','hotkeys_play_pause','Play / Pause','Toggle playback'],
      ['next','hotkeys_next','Next track','Play the next track'],
      ['previous','hotkeys_previous','Previous track','Play the previous track'],
      ['seekBackward','hotkeys_seek_back','Seek backward','Seek backward 5 seconds'],
      ['seekForward','hotkeys_seek_forward','Seek forward','Seek forward 5 seconds'],
      ['volumeUp','hotkeys_volume_up','Volume up','Increase volume'],
      ['volumeDown','hotkeys_volume_down','Volume down','Decrease volume'],
      ['mute','hotkeys_mute','Mute','Toggle mute'],
      ['search','hotkeys_search','Search','Focus music search'],
      ['tracks','hotkeys_tracks','Tracks','Open the track list'],
      ['albums','hotkeys_albums','Albums','Open album view'],
      ['artists','hotkeys_artists','Artists','Open artist view'],
      ['folders','hotkeys_folders','Folders','Open folder view'],
      ['settings','hotkeys_settings','Settings','Open or close settings'],
      ['statistics','hotkeys_statistics','Statistics','Open listening statistics'],
      ['voidwave','hotkeys_voidwave','VOIDWAVE','Open the local music radio'],
      ['fullscreen','hotkeys_fullscreen','Fullscreen player','Toggle the fullscreen player'],
      ['queue','hotkeys_queue','Queue','Open or close the playback queue'],
      ['sleepTimer','hotkeys_sleep_timer','Sleep timer','Open the sleep timer'],
      ['equalizer','hotkeys_equalizer','Equalizer','Open or close the equalizer']
    ].map(([id,labelKey,label,description]) => ({ id,labelKey,label,descriptionKey:`${labelKey}_desc`,description }));
  }

  init() {
    if (this.initialized) return;
    this.initialized = true;
    window.addEventListener('keydown', event => this._handleKeydown(event), true);
    document.addEventListener('click', event => {
      const capture = event.target.closest?.('[data-hotkey-capture]');
      if (capture) this._beginCapture(capture);
      if (event.target.closest?.('[data-hotkeys-reset]')) this.resetDefaults();
    });
  }

  _stored() {
    const config = window.state?.config;
    if (!config) return { ...this.defaults };
    if (!config.hotkeys || typeof config.hotkeys !== 'object') config.hotkeys = {};
    const merged = {};
    Object.keys(this.defaults).forEach(id => {
      const item = config.hotkeys[id];
      merged[id] = item && typeof item === 'object' ? { ...this.defaults[id], ...item } : { ...this.defaults[id] };
      if (!merged[id].code) merged[id].code = this._keyToCode(merged[id].key);
    });
    return merged;
  }

  getActionDefinitions() { return this.definitions; }

  _keyToCode(key) {
    const value = String(key ?? '');
    if (value === ' ') return 'Space';
    if (/^[a-z]$/i.test(value)) return `Key${value.toUpperCase()}`;
    if (/^[0-9]$/.test(value)) return `Digit${value}`;
    if (value === ',') return 'Comma';
    if (value === '.') return 'Period';
    if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','Comma','Period','Escape','Enter','Tab','Backspace'].includes(value)) return value;
    return '';
  }

  _keyLabel(binding) {
    const code = binding.code || this._keyToCode(binding.key);
    if (code === 'Space') return 'Space';
    if (code?.startsWith('Key')) return code.slice(3);
    if (code?.startsWith('Digit')) return code.slice(5);
    if (code === 'Comma') return ',';
    if (code === 'Period') return '.';
    if (code?.startsWith('Arrow')) return code.slice(5);
    return String(binding.key || code || '—').toUpperCase();
  }

  formatBinding(id) {
    const binding = this._stored()[id] || this.defaults[id];
    if (!binding) return '—';
    const keys = [];
    if (binding.ctrl) keys.push('Ctrl');
    if (binding.alt) keys.push('Alt');
    if (binding.shift) keys.push('Shift');
    if (binding.meta) keys.push('⌘');
    keys.push(this._keyLabel(binding));
    return keys.join(' + ');
  }

  _save(bindings) {
    if (!window.state?.config) return;
    Object.keys(this.defaults).forEach(id => {
      const item = bindings[id];
      if (item && !item.code) item.code = this._keyToCode(item.key);
    });
    window.state.config.hotkeys = bindings;
    window.api?.db?.saveConfig?.(window.state.config)?.catch?.(error => console.warn('[Hotkeys] Could not save shortcuts:', error));
    document.querySelectorAll('[data-hotkey-value]').forEach(element => {
      element.textContent = this.formatBinding(element.dataset.hotkeyValue);
    });
  }

  _beginCapture(button) {
    this._cancelCapture();
    this.captureButton = button;
    this.captureAction = button.dataset.hotkeyCapture;
    button.classList.add('is-capturing');
    button.querySelector('small')?.replaceChildren(document.createTextNode(window.i18n?.t?.('hotkeys_press_keys') || 'Press keys…'));
  }

  _cancelCapture() {
    if (!this.captureButton) return;
    this.captureButton.classList.remove('is-capturing');
    const small = this.captureButton.querySelector('small');
    if (small) small.textContent = window.i18n?.t?.('hotkeys_change') || 'Change';
    this.captureButton = null;
    this.captureAction = null;
  }

  _capture(event) {
    if (event.code === 'Escape' || event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      this._cancelCapture();
      return;
    }
    if (['Control','Alt','Shift','Meta'].includes(event.key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const bindings = this._stored();
    const code = event.code || this._keyToCode(event.key);
    bindings[this.captureAction] = {
      key: this._keyLabel({ key: event.key, code }).toLowerCase(),
      code,
      ctrl: Boolean(event.ctrlKey),
      alt: Boolean(event.altKey),
      shift: Boolean(event.shiftKey),
      meta: Boolean(event.metaKey)
    };
    this._save(bindings);
    this._cancelCapture();
  }

  resetDefaults() {
    this._save(JSON.parse(JSON.stringify(this.defaults)));
    window.Toast?.success?.(window.i18n?.t?.('hotkeys_reset_done') || 'Keyboard shortcuts restored.');
  }

  _isEditable(target) {
    return Boolean(target?.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]'));
  }

  _matches(event, binding) {
    if (!binding) return false;
    const expectedCode = binding.code || this._keyToCode(binding.key);
    const keyMatches = expectedCode && event.code && event.code !== 'Unidentified'
      ? event.code === expectedCode
      : String(event.key).toLowerCase() === String(binding.key).toLowerCase();
    return keyMatches &&
      Boolean(event.ctrlKey) === Boolean(binding.ctrl) &&
      Boolean(event.altKey) === Boolean(binding.alt) &&
      Boolean(event.shiftKey) === Boolean(binding.shift) &&
      Boolean(event.metaKey) === Boolean(binding.meta);
  }

  _handleEscape(event) {
    if (window.FullscreenPlayer?.isOpen) return true;

    const searchInput = window.Search?.inputEl || document.getElementById('search-input');
    const isSearchFocused = Boolean(searchInput && (event.target === searchInput || searchInput.contains?.(event.target)));
    if (isSearchFocused) {
      window.Search?.handleCascadeEscape?.(event);
      if (!event.defaultPrevented) {
        event.preventDefault();
        window.Search?.hideHistoryDropdown?.();
        searchInput.blur();
      } else {
        searchInput.blur();
      }
      event.stopImmediatePropagation();
      return true;
    }

    if (this._hasBlockingOverlay()) return true;
    if (window.Voidwave?.isVisible) {
      event.preventDefault();
      window.Voidwave.deactivate();
      window.Playlists?.switchNav?.('library', document.getElementById('nav-library'));
      event.stopImmediatePropagation();
      return true;
    }
    if (String(window.state?.activeNav || 'library') !== 'library') {
      event.preventDefault();
      window.Playlists?.switchNav?.('library', document.getElementById('nav-library'));
      event.stopImmediatePropagation();
      return true;
    }
    if (window.LibraryViews?.currentView && window.LibraryViews.currentView !== 'tracks') {
      event.preventDefault();
      const apply = () => window.LibraryViews.switchView('tracks');
      window.LibraryViewTransitions?.switch?.('tracks', apply) || apply();
      event.stopImmediatePropagation();
      return true;
    }
    return false;
  }

  _handleKeydown(event) {
    if (this.captureAction) { this._capture(event); return; }
    if (event.defaultPrevented || event.isComposing) return;

    if (event.code === 'Escape' || event.key === 'Escape') {
      this._handleEscape(event);
      return;
    }

    const bindings = this._stored();
    const action = Object.keys(bindings).find(id => this._matches(event, bindings[id]));
    if (!action) return;

    const repeatableActions = new Set(['seekBackward', 'seekForward', 'volumeUp', 'volumeDown']);
    if (event.repeat && !repeatableActions.has(action)) return;

    const targetIsRange = Boolean(event.target?.matches?.('input[type="range"]'));
    const hasModifier = Boolean(event.ctrlKey || event.altKey || event.metaKey);
    if (this._isEditable(event.target) && !targetIsRange && !hasModifier) return;
    if (targetIsRange && !['volumeUp','volumeDown','seekBackward','seekForward'].includes(action)) return;

    const fullscreenOpen = Boolean(window.FullscreenPlayer?.isOpen);
    const transportActions = new Set(['playPause','next','previous','seekBackward','seekForward','volumeUp','volumeDown','mute','fullscreen']);
    if (fullscreenOpen && !transportActions.has(action)) return;

    const equalizerOpen = Boolean(document.querySelector('#eq-modal:not(.hidden)'));
    const anotherBlockingOverlay = this._hasBlockingOverlay();
    if (anotherBlockingOverlay) {
      const onlyEqualizerIsOpen = equalizerOpen && !document.querySelector('#playlist-modal:not(.hidden), #sleep-timer-modal:not(.hidden), .ls-modal:not(.hidden), .modal-overlay:not(.hidden):not(#eq-modal), .artist-story-overlay:not(.hidden)');
      const sleepTimerOpen = Boolean(document.querySelector('#sleep-timer-modal:not(.hidden)'));
      const onlySleepTimerIsOpen = sleepTimerOpen && !document.querySelector('#eq-modal:not(.hidden), #playlist-modal:not(.hidden), .ls-modal:not(.hidden), .modal-overlay:not(.hidden):not(#sleep-timer-modal), .artist-story-overlay:not(.hidden)');
      if (!(action === 'equalizer' && onlyEqualizerIsOpen) && !(action === 'sleepTimer' && onlySleepTimerIsOpen) && !transportActions.has(action)) return;
    }

    const handled = this._run(action);
    if (handled) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  _hasBlockingOverlay() {
    return Boolean(document.querySelector(
      '#eq-modal:not(.hidden), #playlist-modal:not(.hidden), #sleep-timer-modal:not(.hidden), .ls-modal:not(.hidden), .modal-overlay:not(.hidden), .artist-story-overlay:not(.hidden)'
    ));
  }

  _run(action) {
    const state = window.state;
    const openLibraryView = view => {
      const run = () => {
        if (String(window.state?.activeNav || 'library') !== 'library') {
          window.Playlists?.switchNav?.('library', document.getElementById('nav-library'));
        }
        if (view === 'voidwave') {
          window.Voidwave?.activate?.();
          return;
        }
        document.querySelector(`.library-tab[data-view="${view}"]`)?.click();
      };
      const settings = document.getElementById('settings-view-container');
      if (settings && !settings.classList.contains('hidden')) {
        document.getElementById('btn-mode-settings')?.click();
        setTimeout(run, 240);
      } else {
        run();
      }
    };
    switch (action) {
      case 'playPause':
        if (window.AudioEngine?.isPlaying) window.AudioEngine.pause();
        else if (window.AudioEngine?.audioElement?.src) window.AudioEngine.play();
        else if (state?.currentIndex >= 0) window.State?.playTrack?.(state.currentIndex, false);
        else return false;
        return true;
      case 'next': window.State?.playNext?.(); return true;
      case 'previous': window.State?.playPrev?.(); return true;
      case 'search': openLibraryView('tracks'); setTimeout(() => (window.Search?.inputEl || document.querySelector('#search-input'))?.focus(), 360); return true;
      case 'tracks': case 'albums': case 'artists': case 'folders':
        if (window.Voidwave?.isVisible) window.Voidwave.deactivate();
        openLibraryView(action); return true;
      case 'settings': document.getElementById('btn-mode-settings')?.click(); return true;
      case 'statistics': document.getElementById('btn-open-statistics')?.click(); return true;
      case 'voidwave': openLibraryView('voidwave'); return Boolean(window.Voidwave);
      case 'fullscreen':
        if (!window.FullscreenPlayer) return false;
        window.FullscreenPlayer.toggleMode(!window.FullscreenPlayer.isOpen);
        return true;
      case 'queue': window.QueuePanel?.toggle?.(); return Boolean(window.QueuePanel);
      case 'sleepTimer':
        if (window.SleepTimer?.toggleModal) {
          window.SleepTimer.toggleModal();
          return true;
        }
        document.getElementById('btn-sleep-timer')?.click();
        return true;
      case 'equalizer': {
        const eqModal = document.getElementById('eq-modal');
        if (eqModal && !eqModal.classList.contains('hidden')) {
          document.getElementById('btn-close-eq')?.click();
          return true;
        }
        const openButton = document.getElementById('btn-eq-toggle');
        if (!openButton) return false;
        openButton.click();
        return true;
      }
      case 'seekBackward':
      case 'seekForward': {
        const audio = window.AudioEngine?.audioElement;
        if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return false;
        const delta = action === 'seekForward' ? 5 : -5;
        const nextTime = Math.max(0, Math.min(audio.duration, (Number(audio.currentTime) || 0) + delta));
        audio.currentTime = nextTime;
        window.Timeline?.resetTime?.(nextTime);
        window.Timeline?.updateUI?.(nextTime, audio.duration);
        window.FullscreenPlayer?.syncHighlight?.(nextTime, true);
        return true;
      }
      case 'volumeUp':
      case 'volumeDown': {
        const volume = document.getElementById('ui-volume');
        if (!volume) return false;
        const current = Number(volume.value) || 0;
        const nextValue = Math.max(0, Math.min(100, current + (action === 'volumeUp' ? 5 : -5)));
        volume.value = String(nextValue);
        volume.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
      case 'mute':
        document.getElementById('btn-mute')?.click();
        return Boolean(document.getElementById('btn-mute'));
      default: return false;
    }
  }
}
window.Hotkeys = new OrphiraHotkeysManager();
