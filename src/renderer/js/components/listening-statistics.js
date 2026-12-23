/** Local listening analytics. All raw history stays in the app's local userData store. */
class ListeningStatisticsManager {
  constructor() {
    this.timer = null;
    this.active = null;
    this.pendingSeconds = 0;
    this.lastTick = 0;
    this.lastTickMono = 0;
    this.lastFlush = 0;
    this.lastFlushMono = 0;
    this.lastScrobbleAttempt = false;
    this.period = 'all';
    this.initialized = false;
    this.ticking = false;
    this.lastScrobbleAttemptAt = 0;
    this.container = null;
    this.detailRequestId = 0;
    this.boundEscape = false;
    this.backupSettingsSaveTimer = null;
    this.backupSettingsSaving = false;
    this.backupSettingsSaveQueued = false;
    this.backupSettingsDirty = false;
    this.backupSettingsRevision = 0;
    this.lastBackupSettingsPayload = null;
  }

  _t(key, fallback = '') {
    const value = window.i18n?.t?.(key);
    return value && value !== key ? value : fallback || key;
  }

  _track() {
    const state = window.state;
    if (!state?.currentTrackId) return null;
    return state.library?.find(track => track.id === state.currentTrackId)
      || state.playbackList?.find(track => track.id === state.currentTrackId)
      || state.queue?.find(track => track.id === state.currentTrackId)
      || null;
  }

  _audio() { return window.AudioEngine?.audioElement || null; }
  _isPlaying() {
    const audio = this._audio();
    return Boolean(window.AudioEngine?.isPlaying && audio && !audio.paused && !audio.ended && audio.src);
  }

  init() {
    if (this.initialized) return;
    this.initialized = true;
    this.timer = setInterval(() => this._tick(), 1000);
    window.addEventListener('beforeunload', () => this._flush(true));
    this._bindEscape();
    document.getElementById('btn-open-statistics')?.addEventListener('click', () => this.openModal('listening'));
    this._tick();
  }

  async renderSettings(container) {
    if (!container) return;
    this.settingsContainer = container;
    container.classList.add('settings-listening-statistics-wrap');
    container.innerHTML = `
      <section class="ls-statistics-settings">
        <header class="ls-heading ls-settings-heading">
          <div class="ls-heading-copy">
            <div class="ls-kicker">ORPHIRA / DATA MANAGEMENT</div>
            <h2>${this._t('set_stats', 'Statistics')}</h2>
          </div>
        </header>
        <section class="settings-card ls-settings-surface" aria-label="${this._t('ls_storage_title', 'Statistics data management')}">
          <div class="ls-storage-panel ls-settings-storage-row">
            <div class="ls-storage-copy">
              <strong>${this._t('ls_storage_title', 'Statistics data management')}</strong>
              <span>${this._t('ls_backup_move_hint', 'Export a backup to move it to another computer.')}</span>
              <small id="ls-storage-size"></small>
            </div>
            <div class="ls-storage-actions">
              <button type="button" class="custom-btn" id="ls-backup-export">${this._t('ls_backup_export', 'Export backup')}</button>
              <button type="button" class="custom-btn" id="ls-backup-import">${this._t('ls_backup_import', 'Import backup')}</button>
              <button type="button" class="custom-btn danger-btn" id="ls-clear-statistics">${this._t('ls_clear_data', 'Clear statistics')}</button>
            </div>
          </div>
          <section class="ls-backup-preferences ls-settings-backup-section" aria-label="${this._t('ls_backup_settings_title', 'Automatic backup settings')}">
            <div class="ls-backup-preferences-head">
              <strong>${this._t('ls_backup_settings_title', 'Automatic backup settings')}</strong>
            </div>
            <div class="ls-backup-settings-grid">
              <label class="ls-backup-toggle"><span>${this._t('ls_backup_enabled', 'Enable automatic backups')}</span><span class="ls-backup-switch"><input type="checkbox" id="ls-backup-enabled" checked><span class="ls-backup-switch-track" aria-hidden="true"></span></span></label>
              <label class="ls-backup-field"><span>${this._t('ls_backup_interval', 'Backup interval (hours)')}</span><input class="ls-backup-number-input" id="ls-backup-interval" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" value="12" aria-label="${this._t('ls_backup_interval')}"></label>
              <label class="ls-backup-field"><span>${this._t('ls_backup_retention', 'Maximum stored copies')}</span><input class="ls-backup-number-input" id="ls-backup-retention" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" value="128" aria-label="${this._t('ls_backup_retention')}"></label>
            </div>
            <div class="ls-backup-restore-row">
              <div class="ls-backup-field ls-backup-select-field">
                <span>${this._t('ls_backup_restore_label', 'Restore a previous snapshot')}</span>
                <div class="custom-dropdown settings-dropdown ls-backup-dropdown" id="ls-backup-dropdown">
                  <button type="button" class="dropdown-selected" id="ls-backup-restore-trigger" aria-haspopup="listbox" aria-expanded="false"><span id="ls-backup-restore-label">${this._t('ls_backup_none', 'No backups found')}</span><svg class="caret-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
                  <div class="dropdown-options" id="ls-backup-restore-options" role="listbox" aria-label="${this._t('ls_backup_restore_label', 'Restore a previous snapshot')}"><div class="ls-backup-option-empty">${this._t('ls_backup_none', 'No backups found')}</div></div>
                  <input type="hidden" id="ls-backup-restore-select" value="">
                </div>
              </div>
              <button type="button" class="custom-btn" id="ls-backup-restore" disabled>${this._t('ls_backup_restore', 'Restore selected backup')}</button>
            </div>
            <a class="ls-backup-path" id="ls-backup-directory" href="#" aria-label="${this._t('ls_backup_open_folder', 'Open backup folder')}"></a>
          </section>
        </section>
      </section>`;

    container.querySelector('#ls-backup-export')?.addEventListener('click', () => this.exportBackup());
    container.querySelector('#ls-backup-import')?.addEventListener('click', () => this.importBackup());
    container.querySelector('#ls-clear-statistics')?.addEventListener('click', () => this.clearStatistics());
    this._bindBackupDropdown(container);
    this._bindBackupSettingsAutosave(container);
    this._bindBackupDirectoryLink(container);
    container.querySelector('#ls-backup-restore')?.addEventListener('click', () => this.restoreSelectedBackup(container));
    await this.refreshStorageInfo(container);
    await this.refreshBackupInfo(container);
  }

  _readBackupSettings(container = this.settingsContainer || this.container) {
    if (!container) return null;
    const checked = selector => Boolean(container.querySelector(selector)?.checked);
    const number = (selector, minimum, maximum, fallback) => {
      const raw = container.querySelector(selector)?.value?.trim() || '';
      const parsed = Number.parseInt(raw, 10);
      const value = Number.isFinite(parsed) ? parsed : fallback;
      return Math.max(minimum, Math.min(maximum, value));
    };
    return {
      enabled: checked('#ls-backup-enabled'),
      intervalHours: number('#ls-backup-interval', 1, 168, 12),
      maxCopies: number('#ls-backup-retention', 1, 512, 128)
    };
  }

  _bindBackupSettingsAutosave(container) {
    if (!container || container.dataset.backupAutosaveBound === 'true') return;
    container.dataset.backupAutosaveBound = 'true';
    const schedule = () => {
      this.backupSettingsDirty = true;
      this.backupSettingsRevision += 1;
      if (this.backupSettingsSaveTimer) clearTimeout(this.backupSettingsSaveTimer);
      this.backupSettingsSaveTimer = setTimeout(() => {
        this.backupSettingsSaveTimer = null;
        this.saveBackupSettings(container);
      }, 650);
    };

    container.querySelector('#ls-backup-enabled')?.addEventListener('change', schedule);
    for (const selector of ['#ls-backup-interval', '#ls-backup-retention']) {
      const input = container.querySelector(selector);
      if (!input) continue;
      const minimum = selector === '#ls-backup-interval' ? 1 : 1;
      const maximum = selector === '#ls-backup-interval' ? 168 : 512;
      const fallback = selector === '#ls-backup-interval' ? 12 : 128;
      const normalize = () => {
        const digits = input.value.replace(/\D/g, '');
        const parsed = Number.parseInt(digits, 10);
        input.value = String(Math.max(minimum, Math.min(maximum, Number.isFinite(parsed) ? parsed : fallback)));
      };
      input.addEventListener('input', () => {
        const digits = input.value.replace(/\D/g, '').slice(0, 3);
        if (input.value !== digits) input.value = digits;
        schedule();
      });
      input.addEventListener('change', schedule);
      input.addEventListener('blur', () => {
        normalize();
        schedule();
      });
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          normalize();
          input.blur();
        }
      });
    }
  }

  _bindBackupDirectoryLink(container) {
    const link = container?.querySelector('#ls-backup-directory');
    if (!link || link.dataset.bound === 'true') return;
    link.dataset.bound = 'true';
    link.addEventListener('click', async event => {
      event.preventDefault();
      try {
        const result = await window.api?.listeningStats?.openBackupFolder?.();
        if (result?.ok === false) throw new Error(result.error || 'Could not open backup folder.');
      } catch (error) {
        window.Toast?.error?.(error.message || this._t('ls_backup_failed', 'Could not open backup folder.'));
      }
    });
  }

  _bindBackupDropdown(container) {
    const root = container?.querySelector('#ls-backup-dropdown');
    const trigger = root?.querySelector('#ls-backup-restore-trigger');
    const options = root?.querySelector('#ls-backup-restore-options');
    const valueInput = root?.querySelector('#ls-backup-restore-select');
    const restoreButton = container?.querySelector('#ls-backup-restore');
    if (!root || !trigger || !options || !valueInput) return;

    const originalParent = options.parentElement;
    const originalNextSibling = options.nextSibling;
    let restoreTimer = null;
    let positionListenersBound = false;

    trigger.setAttribute('aria-controls', options.id);

    const restoreOptionsToDropdown = () => {
      if (options.parentElement === document.body) {
        if (originalParent?.isConnected) {
          originalParent.insertBefore(
            options,
            originalNextSibling?.parentNode === originalParent ? originalNextSibling : null
          );
        } else {
          options.remove();
          return;
        }
      }

      options.classList.remove('ls-backup-dropdown-options-portal');
      ['position', 'left', 'top', 'right', 'bottom', 'width', 'min-width', 'max-height', 'z-index']
        .forEach(property => options.style.removeProperty(property));
    };

    const positionOptions = () => {
      if (!root.isConnected || !options.isConnected || !root.classList.contains('open')) return;

      const rect = trigger.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
      const viewportHeight = window.innerHeight;
      const edgeGap = 12;
      const menuGap = 7;
      const width = Math.max(180, Math.min(rect.width, viewportWidth - edgeGap * 2));
      const left = Math.max(edgeGap, Math.min(rect.left, viewportWidth - width - edgeGap));
      const spaceBelow = Math.max(0, viewportHeight - rect.bottom - edgeGap);
      const spaceAbove = Math.max(0, rect.top - edgeGap);
      const openAbove = spaceBelow < 170 && spaceAbove > spaceBelow;
      const availableHeight = Math.max(120, (openAbove ? spaceAbove : spaceBelow) - menuGap);
      const maxHeight = Math.min(280, availableHeight);

      options.style.setProperty('position', 'fixed', 'important');
      options.style.setProperty('left', `${left}px`, 'important');
      options.style.setProperty('width', `${width}px`, 'important');
      options.style.setProperty('min-width', '0', 'important');
      options.style.setProperty('max-height', `${maxHeight}px`, 'important');
      options.style.setProperty('z-index', '2147483000', 'important');
      options.style.setProperty('top', openAbove ? 'auto' : `${rect.bottom + menuGap}px`, 'important');
      options.style.setProperty('bottom', openAbove ? `${viewportHeight - rect.top + menuGap}px` : 'auto', 'important');
    };

    const bindPositionListeners = () => {
      if (positionListenersBound) return;
      positionListenersBound = true;
      window.addEventListener('resize', positionOptions, { passive: true });
      window.addEventListener('scroll', positionOptions, true);
    };

    const unbindPositionListeners = () => {
      if (!positionListenersBound) return;
      positionListenersBound = false;
      window.removeEventListener('resize', positionOptions);
      window.removeEventListener('scroll', positionOptions, true);
    };

    const close = () => {
      root.classList.remove('open');
      options.classList.remove('show');
      trigger.setAttribute('aria-expanded', 'false');
      unbindPositionListeners();

      if (restoreTimer) window.clearTimeout(restoreTimer);
      restoreTimer = window.setTimeout(() => {
        restoreTimer = null;
        if (!root.classList.contains('open')) restoreOptionsToDropdown();
      }, 210);
    };

    const open = () => {
      if (restoreTimer) {
        window.clearTimeout(restoreTimer);
        restoreTimer = null;
      }
      if (options.parentElement !== document.body) document.body.appendChild(options);
      options.classList.add('ls-backup-dropdown-options-portal');
      root.classList.add('open');
      trigger.setAttribute('aria-expanded', 'true');
      positionOptions();
      bindPositionListeners();

      requestAnimationFrame(() => {
        if (!root.isConnected || !root.classList.contains('open')) return;
        options.classList.add('show');
        options.querySelector('[role="option"]:not([aria-disabled="true"])')?.focus({ preventScroll: true });
      });
    };

    trigger.addEventListener('click', event => {
      event.stopPropagation();
      if (root.classList.contains('open')) close(); else open();
    });

    options.addEventListener('click', event => {
      const option = event.target.closest('[data-backup-name]');
      if (!option || !options.contains(option)) return;
      valueInput.value = option.dataset.backupName || '';
      const label = root.querySelector('#ls-backup-restore-label');
      if (label) label.textContent = option.textContent.trim();
      options.querySelectorAll('[role="option"]').forEach(item => item.setAttribute('aria-selected', String(item === option)));
      if (restoreButton) restoreButton.disabled = !valueInput.value;
      close();
      trigger.focus({ preventScroll: true });
    });

    options.addEventListener('keydown', event => {
      const items = [...options.querySelectorAll('[role="option"]:not([aria-disabled="true"])')];
      const current = items.indexOf(document.activeElement);
      let next = current;
      if (event.key === 'ArrowDown') next = Math.min(items.length - 1, current + 1);
      else if (event.key === 'ArrowUp') next = Math.max(0, current - 1);
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = items.length - 1;
      else if (event.key === 'Escape') { event.preventDefault(); close(); trigger.focus(); return; }
      else return;
      event.preventDefault();
      items[next]?.focus({ preventScroll: true });
    });

    trigger.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (!root.classList.contains('open')) open();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
    });

    if (this._backupDropdownOutsideHandler) {
      document.removeEventListener('pointerdown', this._backupDropdownOutsideHandler, true);
    }
    this._backupDropdownOutsideHandler = event => {
      const target = event.target;
      const insideTrigger = root.isConnected && root.contains(target);
      const insidePortal = options.isConnected && options.contains(target);
      if (!insideTrigger && !insidePortal) close();
    };
    document.addEventListener('pointerdown', this._backupDropdownOutsideHandler, true);
  }

  _setBackupDropdownOptions(container, backups, selectedName = '') {
    const root = container?.querySelector('#ls-backup-dropdown');
    const options = root?.querySelector('#ls-backup-restore-options')
      || document.getElementById('ls-backup-restore-options');
    const valueInput = root?.querySelector('#ls-backup-restore-select');
    const label = root?.querySelector('#ls-backup-restore-label');
    const restoreButton = container?.querySelector('#ls-backup-restore');
    if (!root || !options || !valueInput || !label) return;
    options.replaceChildren();
    const list = Array.isArray(backups) ? backups : [];
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'ls-backup-option-empty';
      empty.textContent = this._t('ls_backup_none', 'No backups found');
      options.appendChild(empty);
      valueInput.value = '';
      label.textContent = empty.textContent;
      if (restoreButton) restoreButton.disabled = true;
      return;
    }
    const selected = list.find(item => item.name === selectedName) || list[0];
    list.forEach(backup => {
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'dropdown-option ls-backup-option';
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', String(backup.name === selected.name));
      option.dataset.backupName = String(backup.name || '');
      const date = new Date(backup.createdAt).toLocaleString();
      const size = `${(Number(backup.sizeBytes || 0) / 1048576).toFixed(2)} MB`;
      option.textContent = `${date} · ${size}`;
      options.appendChild(option);
    });
    valueInput.value = selected.name;
    label.textContent = [...options.children].find(option => option.dataset?.backupName === String(selected.name))?.textContent || `${new Date(selected.createdAt).toLocaleString()} · ${(Number(selected.sizeBytes || 0) / 1048576).toFixed(2)} MB`;
    if (restoreButton) restoreButton.disabled = !valueInput.value;
  }

  async _refreshAfterStatisticsMutation() {
    const settingsContainer = this.settingsContainer?.isConnected ? this.settingsContainer : null;
    if (settingsContainer) {
      await this.refreshStorageInfo(settingsContainer);
      await this.refreshBackupInfo(settingsContainer);
      return;
    }
    const statsContainer = this.container?.isConnected ? this.container : null;
    if (statsContainer) {
      await this.refresh(statsContainer);
      await this.refreshStorageInfo(statsContainer);
      await this.refreshBackupInfo(statsContainer);
    }
  }

  _bindEscape() {
    if (this.boundEscape) return;
    this.boundEscape = true;
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && document.querySelector('.ls-detail-overlay')) {
        this.closeEntityDetails();
      }
    });
  }

  async _startTrack(track) {
    const sessionId = `ls-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const duration = Number(track.duration) || Number(this._audio()?.duration) || 0;
    this.active = {
      sessionId,
      track: { ...track, duration },
      startedAt: Date.now(),
      listenedSeconds: 0,
      scrobbled: false,
      startPosition: Number(this._audio()?.currentTime) || 0,
      lastAudioTime: Number(this._audio()?.currentTime) || 0
    };
    this.pendingSeconds = 0;
    this.lastScrobbleAttempt = false;
    this.lastScrobbleAttemptAt = 0;
    try {
      const saved = await window.api?.listeningStats?.trackStarted({ sessionId, track: this.active.track });
      if (saved?.startedAt && this.active?.sessionId === sessionId) this.active.startedAt = saved.startedAt;
    } catch (error) { console.warn('[ListeningStats] Could not record track start:', error); }
    window.LastFmIntegration?.onTrackStart?.(this.active.track);
  }

  async _finishTrack(naturalEnd = false) {
    if (!this.active) return;
    await this._flush(true);
    const audio = this._audio();
    const duration = this.active.track.duration || Number(audio?.duration) || 0;
    const completed = Boolean(naturalEnd || (duration > 0 && this.active.listenedSeconds >= Math.min(duration * 0.9, Math.max(15, duration - 3))));
    try { await window.api?.listeningStats?.finishTrack({ sessionId: this.active.sessionId, completed }); }
    catch (error) { console.warn('[ListeningStats] Could not finish track:', error); }
    this.active = null;
    this.pendingSeconds = 0;
  }

  async _tick() {
    if (this.ticking) return;
    this.ticking = true;
    try {
      const track = this._track();
      const playing = Boolean(track && this._isPlaying());
      const audio = this._audio();
      const audioPosition = Number(audio?.currentTime) || 0;
      const activeDuration = Number(this.active?.track?.duration) || Number(audio?.duration) || 0;
      const restartedSameTrack = Boolean(
        track && this.active && this.active.track.id === track.id && playing &&
        audioPosition < 2 && Number(this.active.lastAudioTime) > 5
      );
      if (restartedSameTrack) {
        const reachedNaturalEnd = activeDuration > 0 && this.active.lastAudioTime >= activeDuration - 3;
        await this._finishTrack(reachedNaturalEnd);
        if (playing) await this._startTrack(track);
      } else if (track && (!this.active || this.active.track.id !== track.id)) {
        await this._finishTrack(false);
        if (playing) await this._startTrack(track);
      } else if (!track && this.active) {
        await this._finishTrack(false);
      }

      const now = Date.now();
      const monoNow = performance.now();
      if (playing && this.active) {
        const delta = this.lastTickMono ? Math.min(1.5, Math.max(0, (monoNow - this.lastTickMono) / 1000)) : 1;
        if (delta > 0) {
          this.pendingSeconds += delta;
          this.active.listenedSeconds += delta;
          this.active.lastAudioTime = audioPosition;
        }
        this._checkScrobble();
      }
      this.lastTick = now;
      this.lastTickMono = monoNow;
      if (this.pendingSeconds >= 5 || (this.pendingSeconds > 0 && monoNow - this.lastFlushMono > 5000)) await this._flush(false);
    } finally {
      this.ticking = false;
    }
  }

  async _checkScrobble() {
    if (!this.active || this.active.scrobbled) return;
    if (this.lastScrobbleAttempt && performance.now() - this.lastScrobbleAttemptAt < 30000) return;
    const duration = this.active.track.duration || Number(this._audio()?.duration) || 0;
    if (!Number.isFinite(duration) || duration <= 30) return;
    const threshold = Math.min(duration / 2, 240);
    if (this.active.listenedSeconds < threshold) return;
    this.lastScrobbleAttempt = true;
    this.lastScrobbleAttemptAt = performance.now();
    try {
      const result = await window.api?.lastfm?.scrobble({ ...this.active.track, timestamp: this.active.startedAt });
      if (result?.ok || result?.queued) this.active.scrobbled = true;
      else this.lastScrobbleAttempt = false;
    } catch (error) { this.lastScrobbleAttempt = false; console.warn('[Last.fm] Scrobble failed:', error); }
  }

  async _flush(force) {
    if (!this.active || this.pendingSeconds <= 0.01) return;
    const seconds = this.pendingSeconds;
    this.pendingSeconds = 0;
    this.lastFlush = Date.now();
    this.lastFlushMono = performance.now();
    try {
      await window.api?.listeningStats?.addListening({ sessionId: this.active.sessionId, seconds, track: this.active.track });
    } catch (error) {
      this.pendingSeconds += seconds;
      console.warn('[ListeningStats] Flush failed:', error);
    }
  }

  async render(container, options = {}) {
    if (!container) return;
    const includeManagement = options.includeManagement === true;
    if (options.setActive !== false) this.container = container;
    container.classList.add('settings-listening-statistics-wrap');
    const periods = [
      ['all', this._t('ls_period_all', 'All time')],
      ['12m', this._t('ls_period_12m', 'Last 12 months')],
      ['30d', this._t('ls_period_30d', 'Last 30 days')],
      ['7d', this._t('ls_period_7d', 'Last 7 days')]
    ];
    const selectedPeriod = periods.find(item => item[0] === this.period) || periods[0];
    container.innerHTML = `
      <section class="listening-statistics" aria-label="${this._t('ls_title', 'Listening statistics')}">
        <div class="ls-heading">
          <div class="ls-heading-copy"><div class="ls-kicker">ORPHIRA / LISTENING INTELLIGENCE</div><h2>${this._t('ls_title', 'Listening Statistics')}</h2><p>${this._t('ls_subtitle', 'Your listening history, activity and music taste — stored locally.')}</p></div>
          <div class="ls-actions">
            <div class="custom-dropdown ls-period-dropdown" id="ls-period-dropdown">
              <button type="button" class="dropdown-selected ls-period-trigger" id="ls-period-trigger" aria-haspopup="listbox" aria-expanded="false"><span id="ls-period-label">${selectedPeriod[1]}</span><svg class="caret-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="5,8 19,8 12,16" fill="currentColor"/></svg></button>
              <div class="dropdown-options ls-period-options" role="listbox" aria-label="${this._t('ls_period_label', 'Statistics period')}">
                ${periods.map(([value, label]) => `<button type="button" role="option" aria-selected="${value === this.period}" class="dropdown-option ${value === this.period ? 'active' : ''}" data-ls-period="${value}">${label}</button>`).join('')}
              </div>
            </div>
            <button type="button" class="custom-btn ls-export-btn" id="ls-export-html">${this._t('ls_export_html', 'Export HTML report')}</button>
            <button type="button" class="custom-btn ls-export-btn" id="ls-export">${this._t('ls_export', 'Export CSV')}</button>
          </div>
        </div>
        <div class="ls-kpis" id="ls-kpis"></div>
        <div class="ls-panel ls-comparison-panel"><div class="ls-panel-head"><div><h3>${this._t('ls_comparison', 'Period comparison')}</h3><span>${this._t('ls_comparison_desc', 'Current selection compared with the previous matching period')}</span></div></div><div class="ls-comparison" id="ls-comparison"></div></div>
        <div class="ls-panel"><div class="ls-panel-head"><div><h3>${this._t('ls_activity', 'Listening activity')}</h3><span>${this._t('ls_activity_desc', 'Daily playback time over the last year')}</span></div><strong id="ls-total-time">—</strong></div><div class="ls-heatmap-scroll"><div class="ls-heatmap-months" id="ls-heatmap-months" aria-hidden="true"></div><div class="ls-heatmap-row"><div class="ls-weekday-labels" id="ls-heatmap-weekdays" aria-hidden="true"></div><div class="ls-heatmap" id="ls-heatmap"></div></div></div><div class="ls-heatmap-legend"><span>${this._t('ls_less', 'Less')}</span><i></i><i></i><i></i><i></i><span>${this._t('ls_more', 'More')}</span></div></div>
        <div class="ls-two-col"><div class="ls-panel"><div class="ls-panel-head"><div><h3>${this._t('ls_time_by_hour', 'Time by hour')}</h3><span>${this._t('ls_time_by_hour_desc', 'When you usually listen')}</span></div></div><div class="ls-hour-chart" id="ls-hours"></div></div><div class="ls-panel"><div class="ls-panel-head"><div><h3>${this._t('ls_dna', 'Listening DNA')}</h3><span>${this._t('ls_dna_desc', 'Genres from your local tags')}</span></div></div><div class="ls-bars" id="ls-genres"></div></div></div>
        <div class="ls-three-col"><div class="ls-panel"><div class="ls-panel-head"><div><h3>${this._t('ls_top_artists', 'Top artists')}</h3><span>${this._t('ls_click_details', 'Select any item to open its statistics')}</span></div><strong id="ls-artist-count">—</strong></div><div id="ls-artists" class="ls-ranking"></div></div><div class="ls-panel"><div class="ls-panel-head"><div><h3>${this._t('ls_top_albums', 'Top albums')}</h3><span>${this._t('ls_click_details', 'Select any item to open its statistics')}</span></div><strong id="ls-album-count">—</strong></div><div id="ls-albums" class="ls-ranking"></div></div><div class="ls-panel"><div class="ls-panel-head"><div><h3>${this._t('ls_top_tracks', 'Top tracks')}</h3><span>${this._t('ls_click_details', 'Select any item to open its statistics')}</span></div><strong id="ls-track-count">—</strong></div><div id="ls-tracks" class="ls-ranking"></div></div></div>
        <div class="ls-two-col"><div class="ls-panel"><div class="ls-panel-head"><div><h3>${this._t('ls_history', 'Listening history')}</h3><span>${this._t('ls_history_desc', 'Scroll to explore all retained listening sessions')}</span></div><strong id="ls-history-count">—</strong></div><div id="ls-history" class="ls-history"></div></div><div class="ls-panel"><div class="ls-panel-head"><div><h3>${this._t('ls_records', 'Records & discoveries')}</h3><span>${this._t('ls_records_desc', 'Your personal milestones')}</span></div></div><div id="ls-records" class="ls-records"></div><div class="ls-report-actions"><button class="custom-btn" id="ls-wrapped">${this._t('ls_wrapped', 'Create Music Wrapped')}</button><button class="custom-btn" id="ls-weekly-report">${this._t('ls_weekly', 'Weekly report')}</button><button class="custom-btn" id="ls-smart-playlist">${this._t('ls_smart_playlist', 'Create smart playlist')}</button></div></div></div>
        ${includeManagement ? `
        <section class="ls-storage-panel" aria-label="${this._t('ls_storage_title', 'Statistics data management')}">
          <div class="ls-storage-copy"><strong>${this._t('ls_storage_title', 'Statistics data management')}</strong><span>${this._t('ls_backup_move_hint', 'Export a backup to move it to another computer.')}</span><small id="ls-storage-size"></small></div>
          <div class="ls-storage-actions"><button type="button" class="custom-btn" id="ls-backup-export">${this._t('ls_backup_export', 'Export backup')}</button><button type="button" class="custom-btn" id="ls-backup-import">${this._t('ls_backup_import', 'Import backup')}</button><button type="button" class="custom-btn danger-btn" id="ls-clear-statistics">${this._t('ls_clear_data', 'Clear statistics')}</button></div>
        </section>
        <section class="ls-backup-preferences" aria-label="${this._t('ls_backup_settings_title', 'Automatic backup settings')}">
          <div class="ls-backup-preferences-head"><strong>${this._t('ls_backup_settings_title', 'Automatic backup settings')}</strong></div>
          <div class="ls-backup-settings-grid">
            <label class="ls-backup-toggle"><span>${this._t('ls_backup_enabled', 'Enable automatic backups')}</span><span class="ls-backup-switch"><input type="checkbox" id="ls-backup-enabled" checked><span class="ls-backup-switch-track" aria-hidden="true"></span></span></label>
            <label class="ls-backup-field"><span>${this._t('ls_backup_interval', 'Backup interval (hours)')}</span><input class="ls-backup-number-input" id="ls-backup-interval" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" value="12" aria-label="${this._t('ls_backup_interval')}"></label>
            <label class="ls-backup-field"><span>${this._t('ls_backup_retention', 'Maximum stored copies')}</span><input class="ls-backup-number-input" id="ls-backup-retention" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" value="128" aria-label="${this._t('ls_backup_retention')}"></label>
          </div>
          <div class="ls-backup-restore-row"><div class="ls-backup-field ls-backup-select-field"><span>${this._t('ls_backup_restore_label', 'Restore a previous snapshot')}</span><div class="custom-dropdown settings-dropdown ls-backup-dropdown" id="ls-backup-dropdown"><button type="button" class="dropdown-selected" id="ls-backup-restore-trigger" aria-haspopup="listbox" aria-expanded="false"><span id="ls-backup-restore-label">${this._t('ls_backup_none', 'No backups found')}</span><svg class="caret-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="dropdown-options" id="ls-backup-restore-options" role="listbox" aria-label="${this._t('ls_backup_restore_label', 'Restore a previous snapshot')}"><div class="ls-backup-option-empty">${this._t('ls_backup_none', 'No backups found')}</div></div><input type="hidden" id="ls-backup-restore-select" value=""></div></div><button type="button" class="custom-btn" id="ls-backup-restore" disabled>${this._t('ls_backup_restore', 'Restore selected backup')}</button></div>
          <a class="ls-backup-path" id="ls-backup-directory" href="#" aria-label="${this._t('ls_backup_open_folder', 'Open backup folder')}"></a>
        </section>` : ''}
        <div id="ls-detail-root"></div>
      </section>`;

    this._bindPeriodDropdown(container);
    this.refreshStorageInfo(container);
    if (includeManagement) this.refreshBackupInfo(container);
    container.querySelector('#ls-export')?.addEventListener('click', () => this.exportReport());
    container.querySelector('#ls-export-html')?.addEventListener('click', () => this.exportHtmlReport());
    container.querySelector('#ls-backup-export')?.addEventListener('click', () => this.exportBackup());
    container.querySelector('#ls-backup-import')?.addEventListener('click', () => this.importBackup());
    container.querySelector('#ls-clear-statistics')?.addEventListener('click', () => this.clearStatistics());
    this._bindBackupDropdown(container);
    this._bindBackupSettingsAutosave(container);
    this._bindBackupDirectoryLink(container);
    container.querySelector('#ls-backup-restore')?.addEventListener('click', () => this.restoreSelectedBackup(container));
    container.querySelector('#ls-wrapped')?.addEventListener('click', () => this.createWrapped());
    container.querySelector('#ls-weekly-report')?.addEventListener('click', () => this.createWeeklyReport());
    container.querySelector('#ls-smart-playlist')?.addEventListener('click', () => this.createSmartPlaylist());

    // Entity controls bind directly when created. This avoids click delegation
    // being broken by nested scroll panels, overlay layers or child components.
    await this.refresh(container);
  }

  async openModal(initialTab = 'listening') {
    let overlay = document.getElementById('orphira-statistics-modal');
    if (overlay) {
      if (overlay.dataset.closing === 'true') return;
      overlay.classList.remove('hidden');
      return;
    }
    overlay = document.createElement('div');
    overlay.id = 'orphira-statistics-modal';
    overlay.className = 'ls-modal-overlay';
    overlay.innerHTML = `
      <section class="ls-modal-dialog" role="dialog" aria-modal="true" aria-label="${this._t('ls_title', 'Statistics')}">
        <header class="ls-modal-header" style="display:grid;grid-template-columns:minmax(0,1fr) auto 40px;align-items:center">
          <div class="ls-modal-brand"><span class="ls-modal-mark">O</span><div><span class="ls-kicker">ORPHIRA / ANALYTICS</span><h2>${this._t('ls_modal_title', 'Statistics')}</h2></div></div>
          <nav class="ls-modal-tabs" role="tablist">
            <button type="button" class="ls-modal-tab ${initialTab === 'listening' ? 'active' : ''}" data-ls-modal-tab="listening" role="tab" aria-selected="${initialTab === 'listening'}">${this._t('ls_tab_listening', 'Listening')}</button>
            <button type="button" class="ls-modal-tab ${initialTab === 'library' ? 'active' : ''}" data-ls-modal-tab="library" role="tab" aria-selected="${initialTab === 'library'}">${this._t('ls_tab_library', 'Library')}</button>
          </nav>
          <button type="button" class="ls-modal-close" style="position:static;grid-column:3;grid-row:1;justify-self:end;align-self:center;transform:none" aria-label="${this._t('ls_close', 'Close')}" title="${this._t('ls_close', 'Close')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        </header>
        <div class="ls-modal-body" id="ls-modal-body"><div class="ls-modal-view" id="ls-modal-view"></div></div>
      </section>`;
    document.body.appendChild(overlay);
    // Let the browser perform native wheel/touch scrolling for the whole statistics view.
    // A previous wheel-capture delay stole events from nested lists and the modal body.
    const close = () => {
      if (!overlay.isConnected || overlay.dataset.closing === 'true') return;
      overlay.dataset.closing = 'true';
      overlay.classList.add('ls-modal-closing');
      overlay.setAttribute('aria-hidden', 'true');

      const manager = this._modalManager;
      if (manager?._outsideDropdownHandler) document.removeEventListener('pointerdown', manager._outsideDropdownHandler);
      if (manager?.period) this.period = manager.period;
      manager?.closeEntityDetails?.();
      this._modalManager = null;
      document.removeEventListener('keydown', onKey, true);

      let removed = false;
      const removeOverlay = () => {
        if (removed) return;
        removed = true;
        overlay.remove();
      };
      const reducedMotion = document.body.classList.contains('no-transitions')
        || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
      if (reducedMotion) {
        removeOverlay();
        return;
      }
      overlay.addEventListener('animationend', event => {
        if (event.target === overlay && event.animationName === 'ls-modal-overlay-out') removeOverlay();
      });
      // Fallback also covers browsers that do not dispatch animation events.
      setTimeout(removeOverlay, 260);
    };
    const onKey = event => { if (event.key === 'Escape' && overlay.isConnected && !document.querySelector('.ls-detail-overlay')) close(); };
    overlay.querySelector('.ls-modal-close')?.addEventListener('click', close);
    overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
    document.addEventListener('keydown', onKey, true);
    const modalView = overlay.querySelector('#ls-modal-view');
    const switchTab = async tab => {
      overlay.querySelectorAll('[data-ls-modal-tab]').forEach(button => {
        const active = button.dataset.lsModalTab === tab;
        button.classList.toggle('active', active); button.setAttribute('aria-selected', String(active));
      });
      if (this._modalManager) {
        if (this._modalManager._outsideDropdownHandler) document.removeEventListener('pointerdown', this._modalManager._outsideDropdownHandler);
        this.period = this._modalManager.period || this.period;
        this._modalManager.closeEntityDetails?.();
        this._modalManager = null;
      }
      modalView.replaceChildren();
      if (tab === 'library') {
        if (window.LibraryStatistics?.render) await window.LibraryStatistics.render(modalView, { mode: 'modal' });
      } else {
        this._modalManager = new ListeningStatisticsManager();
        this._modalManager.period = this.period;
        await this._modalManager.render(modalView, { includeManagement: false, setActive: false });
      }
      overlay.querySelector('#ls-modal-body')?.scrollTo({ top: 0, behavior: 'instant' });
    };
    overlay.querySelectorAll('[data-ls-modal-tab]').forEach(button => button.addEventListener('click', () => switchTab(button.dataset.lsModalTab)));
    await switchTab(initialTab === 'library' ? 'library' : 'listening');
    overlay.querySelector('.ls-modal-close')?.focus({ preventScroll: true });
  }

  _bindPeriodDropdown(container) {
    if (this._outsideDropdownHandler) {
      document.removeEventListener('pointerdown', this._outsideDropdownHandler);
      this._outsideDropdownHandler = null;
    }
    const dropdown = container.querySelector('#ls-period-dropdown');
    const trigger = container.querySelector('#ls-period-trigger');
    const menu = dropdown?.querySelector('.dropdown-options');
    if (!dropdown || !trigger || !menu) return;
    const close = () => { dropdown.classList.remove('show'); menu.classList.remove('show'); trigger.setAttribute('aria-expanded', 'false'); };
    trigger.addEventListener('click', event => {
      event.stopPropagation();
      const open = !dropdown.classList.contains('show');
      dropdown.classList.toggle('show', open);
      menu.classList.toggle('show', open);
      trigger.setAttribute('aria-expanded', String(open));
    });
    menu.querySelectorAll('[data-ls-period]').forEach(option => {
      option.addEventListener('click', () => {
        const value = option.dataset.lsPeriod;
        if (!['all', '12m', '30d', '7d'].includes(value)) return;
        this.period = value;
        menu.querySelectorAll('[data-ls-period]').forEach(item => {
          const active = item.dataset.lsPeriod === value;
          item.classList.toggle('active', active);
          item.setAttribute('aria-selected', String(active));
        });
        const label = container.querySelector('#ls-period-label');
        if (label) label.textContent = option.textContent;
        close();
        this.refresh(container);
      });
    });
    this._outsideDropdownHandler = event => { if (!dropdown.contains(event.target)) close(); };
    document.addEventListener('pointerdown', this._outsideDropdownHandler);
  }

  async refreshLanguage() {
    if (this.container?.isConnected) {
      this.closeEntityDetails();
      await this.render(this.container);
    }
  }

  async refresh(container) {
    if (!container || !window.api?.listeningStats?.getSummary) return;
    let data;
    try { data = await window.api.listeningStats.getSummary({ period: this.period }); }
    catch (error) { console.error('[ListeningStats] Summary unavailable:', error); return; }
    if (!container.isConnected) return;
    const hours = seconds => `${(Math.max(0, Number(seconds) || 0) / 3600).toFixed(1)} h`;
    const kpis = container.querySelector('#ls-kpis');
    if (!kpis) return;
    kpis.replaceChildren();
    const cards = [
      [this._t('ls_app_open', 'App open time'), hours(data.appSeconds), 'clock', this._t('ls_app_open_hint', 'Total time Orphira was running')],
      [this._t('ls_music_played', 'Music played'), hours(data.musicSeconds), 'headphones', `${data.appSeconds ? Math.round(data.musicSeconds / data.appSeconds * 100) : 0}% ${this._t('ls_of_app_time', 'of app time')}`],
      [this._t('ls_tracks_played', 'Tracks played'), String(data.plays || 0), 'music', `${data.uniqueAlbums || 0} ${this._t('ls_albums', 'albums')}`],
      [this._t('ls_artists', 'Artists'), String(data.uniqueArtists || 0), 'artist', this._t('ls_unique_artists', 'Unique artists')]
    ];
    const kpiIcons = {
      clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/></svg>',
      headphones: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13v-1a9 9 0 0 1 18 0v1"/><rect x="3" y="12" width="4" height="8" rx="2"/><rect x="17" y="12" width="4" height="8" rx="2"/></svg>',
      music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
      artist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="7.5" r="3.4"/><path d="M4.8 20c.7-3.6 3.2-5.5 7.2-5.5s6.5 1.9 7.2 5.5"/></svg>'
    };
    cards.forEach(([label, value, glyph, hint]) => {
      const card = document.createElement('div'); card.className = 'ls-kpi';
      const icon = document.createElement('span'); icon.className = 'ls-kpi-glyph';
      icon.innerHTML = kpiIcons[glyph] || kpiIcons.music;
      const name = document.createElement('span'); name.className = 'ls-kpi-label'; name.textContent = label;
      const number = document.createElement('strong'); number.textContent = value;
      const desc = document.createElement('small'); desc.textContent = hint;
      card.append(icon, name, number, desc); kpis.appendChild(card);
    });
    const totalTime = container.querySelector('#ls-total-time');
    if (totalTime) totalTime.textContent = `${hours(data.musicSeconds)} ${this._t('ls_music_time', 'music time')}`;
    this._renderComparison(container.querySelector('#ls-comparison'), data.previousPeriod, data);
    this._renderHeatmap(container.querySelector('#ls-heatmap'), data.byDay || []);
    this._renderHours(container.querySelector('#ls-hours'), data.byHour || []);
    this._renderBars(container.querySelector('#ls-genres'), data.genres || [], item => item.name, item => item.seconds);
    this._renderRanking(container.querySelector('#ls-artists'), data.topArtists || [], 'artist', item => item.name, item => `${item.plays} ${this._t('ls_plays', 'plays')} · ${hours(item.listenedSeconds)}`);
    this._renderRanking(container.querySelector('#ls-albums'), data.topAlbums || [], 'album', item => `${item.name} — ${item.artist}`, item => `${item.plays} ${this._t('ls_plays', 'plays')} · ${hours(item.listenedSeconds)}`);
    this._renderRanking(container.querySelector('#ls-tracks'), data.topTracks || [], 'track', item => `${item.title} — ${item.artist}`, item => `${item.listens} ${this._t('ls_plays', 'plays')} · ${hours(item.listenedSeconds)}`);
    this._renderHistory(container.querySelector('#ls-history'), data.history || []);
    this._setText(container, '#ls-artist-count', data.topArtists?.length || 0);
    this._setText(container, '#ls-album-count', data.topAlbums?.length || 0);
    this._setText(container, '#ls-track-count', data.topTracks?.length || 0);
    this._setText(container, '#ls-history-count', data.history?.length || 0);
    const records = container.querySelector('#ls-records'); records?.replaceChildren();
    const rows = [
      [this._t('ls_record_long_session', 'Longest continuous session'), data.longestListeningSession ? `${this._formatTrackCount(data.longestListeningSession.tracks)} · ${hours(data.longestListeningSession.listenedSeconds)}` : this._t('ls_no_history', 'No listening history yet')],
      [this._t('ls_record_long_track', 'Longest individual track'), data.longestSession ? `${data.longestSession.title} · ${hours(data.longestSession.listenedSeconds)}` : this._t('ls_no_history', 'No listening history yet')],
      [this._t('ls_record_completion', 'Completion rate'), `${Math.round((data.completionRate || 0) * 100)}%`],
      [this._t('ls_record_discoveries', 'New artist discoveries'), String(data.discoveryCount || 0)],
      [this._t('ls_record_replays', 'Repeat plays'), String(data.repeatPlays || 0)],
      [this._t('ls_record_sessions', 'Listening sessions'), String(data.listeningSessionCount || 0)],
      [this._t('ls_record_music_ratio', 'Music / app time'), `${data.appSeconds ? Math.round(data.musicSeconds / data.appSeconds * 100) : 0}%`]
    ];
    rows.forEach(([label, value]) => { const row = document.createElement('div'); row.className = 'ls-record'; const l = document.createElement('span'); l.textContent = label; const v = document.createElement('strong'); v.textContent = value; row.append(l, v); records?.appendChild(row); });
    this._lastSummary = data;
    this._syncSmartPlaylists(data);
  }

  _setText(root, selector, value) { const el = root?.querySelector(selector); if (el) el.textContent = String(value); }

  _renderComparison(target, previous, current) {
    if (!target) return;
    target.replaceChildren();
    if (!previous) {
      const note = document.createElement('div'); note.className = 'ls-empty';
      note.textContent = this._t('ls_comparison_hint', 'Choose 7 days, 30 days or 12 months to compare against the previous period.');
      target.appendChild(note); return;
    }
    const metrics = [
      [this._t('ls_music_time', 'Music time'), Number(current.musicSeconds) || 0, Number(previous.musicSeconds) || 0, false],
      [this._t('ls_app_open', 'App open time'), Number(current.appSeconds) || 0, Number(previous.appSeconds) || 0, false],
      [this._t('ls_plays', 'Plays'), Number(current.plays) || 0, Number(previous.plays) || 0, true]
    ];
    metrics.forEach(([label, now, before, count]) => {
      const card = document.createElement('div'); card.className = 'ls-comparison-item';
      const title = document.createElement('span'); title.textContent = label;
      const value = document.createElement('strong'); value.textContent = count ? String(now) : `${(now / 3600).toFixed(1)} h`;
      const delta = before > 0 ? ((now - before) / before) * 100 : (now > 0 ? 100 : 0);
      const change = document.createElement('small');
      change.textContent = `${delta >= 0 ? '+' : ''}${Math.round(delta)}% ${this._t('ls_vs_previous', 'vs previous')}`;
      change.classList.add(delta >= 0 ? 'is-up' : 'is-down');
      card.append(title, value, change); target.appendChild(card);
    });
  }

  _renderHeatmap(target, days) {
    if (!target) return;
    target.replaceChildren();
    const heatmapRow = target.parentElement;
    const heatmapWrap = heatmapRow?.parentElement;
    const monthsTarget = heatmapWrap?.querySelector('#ls-heatmap-months');
    const weekdaysTarget = heatmapRow?.querySelector('#ls-heatmap-weekdays');
    monthsTarget?.replaceChildren();
    weekdaysTarget?.replaceChildren();

    const parsedDays = (Array.isArray(days) ? days : []).map(day => {
      const date = new Date(`${String(day.date || '')}T12:00:00`);
      return Number.isNaN(date.getTime()) ? null : { ...day, dateObject: date };
    }).filter(Boolean).sort((a, b) => a.dateObject - b.dateObject);

    if (!parsedDays.length) {
      const empty = document.createElement('div');
      empty.className = 'ls-empty';
      empty.textContent = this._t('ls_history_empty', 'Play some music to build your history.');
      target.appendChild(empty);
      return;
    }

    // GitHub-like columns stay square and compact. On wide panels the cells
    // grow up to 16px, and the whole calendar is centered instead of stretching
    // each week across the entire card. Narrow windows scroll the calendar.
    const firstWeekday = parsedDays[0].dateObject.getDay(); // Sunday first.
    const weekCount = Math.max(1, Math.ceil((firstWeekday + parsedDays.length) / 7));
    const heatmapScroll = target.closest('.ls-heatmap-scroll');
    const availableWidth = Math.max(320, Number(heatmapScroll?.clientWidth) || 900);
    const cellGap = 3;
    const labelWidth = 24;
    const labelGap = 9;
    const availableGridWidth = availableWidth - labelWidth - labelGap - 14;
    const cellSize = Math.max(10, Math.min(16, Math.floor((availableGridWidth - (weekCount - 1) * cellGap) / weekCount)));
    const gridWidth = weekCount * cellSize + (weekCount - 1) * cellGap;
    const rowWidth = labelWidth + labelGap + gridWidth;
    const gridColumns = `repeat(${weekCount}, ${cellSize}px)`;
    const monthColumns = `30px repeat(${weekCount}, ${cellSize}px)`;
    const gridRows = `repeat(7, ${cellSize}px)`;

    if (heatmapScroll) {
      heatmapScroll.style.setProperty('display', 'flex', 'important');
      heatmapScroll.style.setProperty('flex-direction', 'column', 'important');
      heatmapScroll.style.setProperty('align-items', rowWidth <= availableWidth ? 'center' : 'flex-start', 'important');
      heatmapScroll.style.setProperty('width', '100%', 'important');
      heatmapScroll.style.setProperty('max-width', '100%', 'important');
      heatmapScroll.style.setProperty('min-width', '0', 'important');
      heatmapScroll.style.setProperty('overflow-x', rowWidth > availableWidth ? 'auto' : 'hidden', 'important');
      heatmapScroll.style.setProperty('overflow-y', 'hidden', 'important');
    }

    if (heatmapRow) {
      heatmapRow.style.setProperty('display', 'grid', 'important');
      heatmapRow.style.setProperty('width', `${rowWidth}px`, 'important');
      heatmapRow.style.setProperty('min-width', `${rowWidth}px`, 'important');
      heatmapRow.style.setProperty('max-width', 'none', 'important');
      heatmapRow.style.setProperty('grid-template-columns', `${labelWidth}px ${gridWidth}px`, 'important');
      heatmapRow.style.setProperty('column-gap', `${labelGap}px`, 'important');
      heatmapRow.style.setProperty('align-items', 'stretch', 'important');
      heatmapRow.style.setProperty('margin-left', 'auto', 'important');
      heatmapRow.style.setProperty('margin-right', 'auto', 'important');
    }

    target.style.setProperty('display', 'grid', 'important');
    target.style.setProperty('width', `${gridWidth}px`, 'important');
    target.style.setProperty('min-width', `${gridWidth}px`, 'important');
    target.style.setProperty('max-width', 'none', 'important');
    target.style.setProperty('grid-template-columns', gridColumns, 'important');
    target.style.setProperty('grid-template-rows', gridRows, 'important');
    target.style.setProperty('grid-auto-flow', 'row', 'important');
    target.style.setProperty('grid-auto-columns', 'unset', 'important');
    target.style.setProperty('gap', `${cellGap}px`, 'important');
    target.style.setProperty('height', `${7 * cellSize + 6 * cellGap}px`, 'important');
    target.style.setProperty('aspect-ratio', 'unset', 'important');

    if (monthsTarget) {
      monthsTarget.style.setProperty('display', 'grid', 'important');
      monthsTarget.style.setProperty('width', `${rowWidth}px`, 'important');
      monthsTarget.style.setProperty('min-width', `${rowWidth}px`, 'important');
      monthsTarget.style.setProperty('max-width', 'none', 'important');
      monthsTarget.style.setProperty('grid-template-columns', monthColumns, 'important');
      monthsTarget.style.setProperty('grid-auto-flow', 'row', 'important');
      monthsTarget.style.setProperty('grid-auto-columns', 'unset', 'important');
      monthsTarget.style.setProperty('column-gap', `${cellGap}px`, 'important');
      monthsTarget.style.setProperty('margin', '0 auto 7px', 'important');
    }

    if (weekdaysTarget) {
      weekdaysTarget.style.setProperty('display', 'grid', 'important');
      weekdaysTarget.style.setProperty('width', `${labelWidth}px`, 'important');
      weekdaysTarget.style.setProperty('min-width', `${labelWidth}px`, 'important');
      weekdaysTarget.style.setProperty('grid-template-rows', gridRows, 'important');
      weekdaysTarget.style.setProperty('gap', `${cellGap}px`, 'important');
      weekdaysTarget.style.setProperty('align-self', 'stretch', 'important');
      weekdaysTarget.style.setProperty('text-align', 'right', 'important');
    }

    const locale = window.state?.config?.language || navigator.language || 'en';
    const monthFormatter = new Intl.DateTimeFormat(locale, { month: 'short' });
    const fullMonthFormatter = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
    const weekdayFormatter = new Intl.DateTimeFormat(locale, { weekday: 'short' });

    if (weekdaysTarget) {
      const labelDays = new Set([1, 3, 5]); // Mon, Wed, Fri.
      for (let weekday = 0; weekday < 7; weekday++) {
        const label = document.createElement('span');
        label.className = 'ls-weekday-label';
        label.textContent = labelDays.has(weekday)
          ? weekdayFormatter.format(new Date(2024, 0, 7 + weekday))
          : '';
        weekdaysTarget.appendChild(label);
      }
    }

    const monthStarts = [];
    let previousMonthKey = '';
    const max = Math.max(1, ...parsedDays.map(day => Number(day.musicSeconds) || 0));
    parsedDays.forEach((day, index) => {
      const date = day.dateObject;
      const monthKey = `${date.getFullYear()}-${date.getMonth()}`;
      const weekColumn = Math.floor((firstWeekday + index) / 7) + 1;
      if (monthKey !== previousMonthKey) {
        monthStarts.push({ key: monthKey, date, column: weekColumn });
        previousMonthKey = monthKey;
      }

      const cell = document.createElement('div');
      const seconds = Number(day.musicSeconds) || 0;
      const level = seconds <= 0 ? 0 : Math.min(4, Math.ceil(seconds / max * 4));
      cell.className = `ls-heat-cell level-${level}`;
      cell.style.gridColumn = String(weekColumn);
      cell.style.gridRow = String(date.getDay() + 1);
      cell.style.width = `${cellSize}px`;
      cell.style.height = `${cellSize}px`;
      cell.title = `${day.date}: ${(seconds / 3600).toFixed(1)} h · ${Number(day.plays) || 0} ${this._t('ls_plays', 'plays')}`;
      cell.setAttribute('aria-label', cell.title);
      target.appendChild(cell);
    });

    if (monthsTarget) {
      monthStarts.forEach((month, index) => {
        const nextColumn = monthStarts[index + 1]?.column || (weekCount + 1);
        const label = document.createElement('span');
        label.className = 'ls-heatmap-month';
        label.textContent = monthFormatter.format(month.date);
        label.title = fullMonthFormatter.format(month.date);
        label.style.gridColumn = `${month.column + 1} / ${Math.max(month.column + 2, nextColumn + 1)}`;
        monthsTarget.appendChild(label);

        if (index > 0) {
          const separator = document.createElement('span');
          separator.className = 'ls-heat-month-separator';
          separator.setAttribute('aria-hidden', 'true');
          separator.style.gridColumn = String(month.column);
          separator.style.gridRow = '1 / span 7';
          target.insertBefore(separator, target.firstChild);
        }
      });
    }
  }

  _renderHours(target, rows) {
    if (!target) return;
    target.replaceChildren(); const max = Math.max(1, ...rows.map(row => row.seconds || 0));
    rows.forEach(row => { const col = document.createElement('div'); col.className = 'ls-hour-col'; const bar = document.createElement('div'); bar.className = 'ls-hour-bar'; bar.style.height = `${Math.max(2, (row.seconds / max) * 100)}%`; bar.title = `${row.hour}:00 · ${(row.seconds / 3600).toFixed(1)} h`; const label = document.createElement('span'); label.textContent = row.hour % 3 === 0 ? String(row.hour).padStart(2, '0') : ''; col.append(bar, label); target.appendChild(col); });
  }

  _formatTrackCount(count) {
    const value = Math.max(0, Math.floor(Number(count) || 0));
    const language = String(window.state?.config?.language || 'en').toLowerCase().split('-')[0];
    const forms = {
      ru: { one: 'трек', few: 'трека', many: 'треков', other: 'треков' },
      pl: { one: 'utwór', few: 'utwory', many: 'utworów', other: 'utworów' },
      en: { one: 'track', other: 'tracks' },
      de: { one: 'Titel', other: 'Titel' },
      es: { one: 'pista', other: 'pistas' },
      fr: { one: 'titre', other: 'titres' },
      it: { one: 'brano', other: 'brani' },
      nl: { one: 'nummer', other: 'nummers' },
      pt: { one: 'faixa', other: 'faixas' }
    };
    const localeForms = forms[language] || forms.en;
    let category = 'other';
    try { category = new Intl.PluralRules(language).select(value); } catch (_) {}
    return `${value} ${localeForms[category] || localeForms.other || localeForms.many}`;
  }

  _renderBars(target, rows, labelOf, valueOf) {
    if (!target) return;
    target.replaceChildren();
    const max = Math.max(1, ...rows.map(valueOf));
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'ls-empty';
      empty.textContent = this._t('ls_no_genres', 'No genre tags available in this library.');
      target.appendChild(empty);
      return;
    }
    rows.forEach(item => {
      const row = document.createElement('div');
      row.className = 'ls-bar-row';
      const title = document.createElement('span');
      title.className = 'ls-bar-label';
      title.textContent = labelOf(item);
      const track = document.createElement('div');
      track.className = 'ls-bar-track';
      const fill = document.createElement('i');
      fill.style.width = `${Math.max(2, valueOf(item) / max * 100)}%`;
      track.appendChild(fill);
      const count = document.createElement('small');
      count.className = 'ls-bar-count';
      const trackCount = Math.max(0, Number(item.tracks) || 0);
      count.textContent = this._formatTrackCount(trackCount);
      count.title = `${this._formatTrackCount(trackCount)} · ${Number(item.plays) || 0} ${this._t('ls_plays', 'plays')}`;
      row.append(title, track, count);
      target.appendChild(row);
    });
  }

  _renderRanking(target, rows, type, titleOf, detailOf) {
    if (!target) return;
    target.replaceChildren();
    if (!rows.length) { const empty = document.createElement('div'); empty.className = 'ls-empty'; empty.textContent = this._t('ls_no_history', 'Your listening history will appear here.'); target.appendChild(empty); return; }
    rows.forEach((item, index) => {
      const row = document.createElement('button'); row.type = 'button'; row.className = 'ls-rank-row ls-entity-link';
      row.dataset.lsEntityType = type;
      row.dataset.lsEntityKey = type === 'track' ? String(item.id || '') : type === 'album' ? String(item.name || '') : String(item.name || '');
      if (item.artist) row.dataset.lsArtist = String(item.artist);
      if (type === 'album') row.dataset.lsAlbum = String(item.name || '');
      row.addEventListener('click', () => this.openEntityDetails({
        type,
        key: row.dataset.lsEntityKey,
        artist: row.dataset.lsArtist || '',
        album: row.dataset.lsAlbum || ''
      }));
      const rank = document.createElement('b'); rank.textContent = String(index + 1).padStart(2, '0');
      const content = document.createElement('span'); content.className = 'ls-rank-content';
      const title = document.createElement('strong'); title.textContent = titleOf(item);
      const detail = document.createElement('small'); detail.textContent = detailOf(item);
      const arrow = document.createElement('span'); arrow.className = 'ls-row-arrow'; arrow.textContent = '›';
      content.append(title, detail); row.append(rank, content, arrow); target.appendChild(row);
    });
  }

  _renderHistory(target, rows) {
    if (!target) return;
    if (target._lsHistoryScrollHandler) {
      target.removeEventListener('scroll', target._lsHistoryScrollHandler);
      target._lsHistoryScrollHandler = null;
    }
    target.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'ls-empty';
      empty.textContent = this._t('ls_history_empty', 'Play some music to build your history.');
      target.appendChild(empty);
      return;
    }

    // Keep every event available but only create the first batch of DOM rows.
    // Large libraries therefore remain responsive while the user can scroll
    // through the complete, uncapped history.
    const chunkSize = 100;
    let rendered = 0;
    let moreButton = null;
    const createRow = item => {
      const row = document.createElement('div'); row.className = 'ls-history-row';
      const info = document.createElement('div'); info.className = 'ls-history-info';
      const track = document.createElement('button'); track.type = 'button'; track.className = 'ls-inline-entity-link ls-history-track';
      track.dataset.lsEntityType = 'track'; track.dataset.lsEntityKey = String(item.trackId || item.id || item.path || '');
      track.addEventListener('click', () => this.openEntityDetails({ type: 'track', key: track.dataset.lsEntityKey }));
      track.textContent = item.title || this._t('ls_unknown_track', 'Unknown track');
      const meta = document.createElement('div'); meta.className = 'ls-history-meta';
      const artist = document.createElement('button'); artist.type = 'button'; artist.className = 'ls-inline-entity-link';
      artist.textContent = item.artist || this._t('ls_unknown_artist', 'Unknown artist');
      artist.disabled = !item.artist;
      if (item.artist) {
        artist.dataset.lsEntityType = 'artist'; artist.dataset.lsEntityKey = String(item.artist);
        artist.addEventListener('click', () => this.openEntityDetails({ type: 'artist', key: artist.dataset.lsEntityKey }));
      }
      const separator = document.createElement('span'); separator.textContent = '·';
      const album = document.createElement('button'); album.type = 'button'; album.className = 'ls-inline-entity-link';
      album.textContent = item.album || this._t('ls_unknown_album', 'Unknown album');
      album.disabled = !item.album;
      if (item.album) {
        album.dataset.lsEntityType = 'album'; album.dataset.lsEntityKey = String(item.album);
        album.dataset.lsArtist = String(item.artist || ''); album.dataset.lsAlbum = String(item.album);
        album.addEventListener('click', () => this.openEntityDetails({ type: 'album', key: album.dataset.lsEntityKey, artist: album.dataset.lsArtist, album: album.dataset.lsAlbum }));
      }
      meta.append(artist, separator, album); info.append(track, meta);
      const time = document.createElement('time');
      const timestamp = Number(item.startedAt) || Date.parse(item.startedAt) || 0;
      time.textContent = timestamp ? new Date(timestamp).toLocaleString() : '—';
      row.append(info, time);
      return row;
    };

    let loadNext = () => {
      moreButton?.remove();
      moreButton = null;
      const end = Math.min(rows.length, rendered + chunkSize);
      const fragment = document.createDocumentFragment();
      for (; rendered < end; rendered++) fragment.appendChild(createRow(rows[rendered]));
      target.appendChild(fragment);
      if (rendered < rows.length) {
        moreButton = document.createElement('button');
        moreButton.type = 'button';
        moreButton.className = 'ls-history-more';
        moreButton.textContent = this._t('ls_load_more', 'Load more history') + ` · ${rendered}/${rows.length}`;
        moreButton.addEventListener('click', event => { event.stopPropagation(); loadNext(); });
        target.appendChild(moreButton);
      }
    };

    target._lsHistoryObserver?.disconnect?.();
    target._lsHistoryObserver = null;
    if ('IntersectionObserver' in window) {
      // The history list is deliberately a bounded, independently scrollable panel.
      // Observe against that panel (not the whole modal), otherwise batches can
      // load while their sentinel is still hidden below the panel's scrollport.
      target._lsHistoryObserver = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting) && moreButton) loadNext();
      }, { root: target, rootMargin: '120px 0px', threshold: 0.01 });
      const originalLoadNext = loadNext;
      loadNext = () => {
        originalLoadNext();
        target._lsHistoryObserver?.disconnect();
        if (moreButton) target._lsHistoryObserver?.observe(moreButton);
      };
    }
    target._lsHistoryLoadNext = loadNext;
    loadNext();
  }

  async openEntityDetails({ type, key, artist = '', album = '' } = {}) {
    const entityType = String(type || '').toLowerCase();
    const entityKey = String(key || '').trim();
    const getDetails = window.api?.listeningStats?.getEntityDetails;
    if (!['track', 'album', 'artist'].includes(entityType) || !entityKey) return;
    if (typeof getDetails !== 'function') {
      window.Toast?.error?.(this._t('ls_details_unavailable', 'Statistics are not available.'));
      return;
    }
    this.closeEntityDetails();
    const requestId = ++this.detailRequestId;
    const overlay = document.createElement('div');
    overlay.className = 'ls-detail-overlay';
    overlay.setAttribute('role', 'presentation');
    overlay.innerHTML = `<section class="ls-detail-dialog" role="dialog" aria-modal="true" aria-label="${this._t('ls_details', 'Listening details')}"><header class="ls-detail-header"><div><span class="ls-kicker">ORPHIRA / ${this._t('ls_details', 'LISTENING DETAILS')}</span><h2 id="ls-detail-title">${this._t('ls_loading', 'Loading statistics…')}</h2><p id="ls-detail-subtitle"></p></div><button type="button" class="ls-detail-close" data-ls-close-detail aria-label="${this._t('ls_close', 'Close')}">×</button></header><div class="ls-detail-content" id="ls-detail-content"></div></section>`;
    document.body.appendChild(overlay);
    this.detailOverlay = overlay;
    overlay.addEventListener('click', event => {
      if (event.target === overlay || event.target.closest('[data-ls-close-detail]')) this.closeEntityDetails();
    });
    this._detailEscapeHandler = event => {
      if (event.key === 'Escape' && this.detailOverlay === overlay) this.closeEntityDetails();
    };
    document.addEventListener('keydown', this._detailEscapeHandler);
    overlay.querySelector('[data-ls-close-detail]')?.focus({ preventScroll: true });
    try {
      const data = await getDetails({ type: entityType, key: entityKey, artist, album, period: this.period });
      if (requestId !== this.detailRequestId || !overlay.isConnected) return;
      if (!data?.ok) throw new Error(data?.error || this._t('ls_details_unavailable', 'Statistics are not available.'));
      this._renderEntityDetails(overlay, data);
    } catch (error) {
      const content = overlay.querySelector('#ls-detail-content');
      if (content) { const message = document.createElement('p'); message.className = 'ls-empty'; message.textContent = error.message || this._t('ls_details_unavailable', 'Statistics are not available.'); content.appendChild(message); }
      console.warn('[ListeningStats] Could not load entity details:', error);
    }
  }

  _renderEntityDetails(overlay, data) {
    const title = overlay.querySelector('#ls-detail-title');
    const subtitle = overlay.querySelector('#ls-detail-subtitle');
    const content = overlay.querySelector('#ls-detail-content');
    if (!content) return;
    if (title) title.textContent = data.title || this._t('ls_details', 'Listening details');
    if (subtitle) subtitle.textContent = data.subtitle || '';
    content.replaceChildren();
    const hours = seconds => `${(Math.max(0, Number(seconds) || 0) / 3600).toFixed(1)} h`;
    const metrics = document.createElement('div'); metrics.className = 'ls-detail-metrics';
    const metricRows = [
      [this._t('ls_plays', 'Plays'), data.plays || 0],
      [this._t('ls_listening_time', 'Listening time'), hours(data.listenedSeconds)],
      [this._t('ls_completions', 'Completed'), data.completions || 0],
      [this._t('ls_skips', 'Skipped'), data.skips || 0]
    ];
    metricRows.forEach(([label, value]) => { const card = document.createElement('div'); card.className = 'ls-detail-metric'; const name = document.createElement('span'); name.textContent = label; const val = document.createElement('strong'); val.textContent = String(value); card.append(name, val); metrics.appendChild(card); });
    content.appendChild(metrics);

    const dateMeta = document.createElement('div'); dateMeta.className = 'ls-detail-dates';
    const first = data.firstPlayedAt ? new Date(data.firstPlayedAt).toLocaleDateString() : '—';
    const last = data.lastPlayedAt ? new Date(data.lastPlayedAt).toLocaleDateString() : '—';
    dateMeta.textContent = `${this._t('ls_first_played', 'First played')}: ${first} · ${this._t('ls_last_played', 'Last played')}: ${last}`;
    content.appendChild(dateMeta);

    if (Array.isArray(data.byDay) && data.byDay.length) {
      const section = document.createElement('section'); section.className = 'ls-detail-section';
      const heading = document.createElement('h3'); heading.textContent = this._t('ls_detail_activity', 'Listening activity');
      const chart = document.createElement('div'); chart.className = 'ls-detail-activity';
      const max = Math.max(1, ...data.byDay.map(day => Number(day.seconds) || 0));
      data.byDay.forEach(day => { const bar = document.createElement('i'); const height = Math.max(2, (Number(day.seconds) || 0) / max * 100); bar.style.height = `${height}%`; bar.title = `${day.date} · ${hours(day.seconds)}`; chart.appendChild(bar); });
      section.append(heading, chart); content.appendChild(section);
    }

    const addRelatedSection = (headingText, rows, type, titleOf, detailOf) => {
      if (!Array.isArray(rows) || !rows.length) return;
      const section = document.createElement('section'); section.className = 'ls-detail-section';
      const heading = document.createElement('h3'); heading.textContent = headingText;
      const list = document.createElement('div'); list.className = 'ls-detail-list';
      this._renderRanking(list, rows, type, titleOf, detailOf);
      section.append(heading, list); content.appendChild(section);
    };

    const addEntityLinks = (links) => {
      const usable = links.filter(item => item && item.key);
      if (!usable.length) return;
      const wrap = document.createElement('div'); wrap.className = 'ls-detail-entity-links';
      usable.forEach(item => {
        const button = document.createElement('button'); button.type = 'button';
        button.className = 'ls-inline-entity-link'; button.textContent = `${item.label}: ${item.title}`;
        button.dataset.lsEntityType = item.type; button.dataset.lsEntityKey = item.key;
        if (item.artist) button.dataset.lsArtist = item.artist;
        if (item.album) button.dataset.lsAlbum = item.album;
        button.addEventListener('click', () => this.openEntityDetails({
          type: button.dataset.lsEntityType,
          key: button.dataset.lsEntityKey,
          artist: button.dataset.lsArtist || '',
          album: button.dataset.lsAlbum || ''
        }));
        wrap.appendChild(button);
      });
      content.appendChild(wrap);
    };

    if (data.type === 'track') {
      const track = data.tracks?.[0] || {};
      addEntityLinks([
        { type: 'artist', key: track.artist, title: track.artist, label: this._t('ls_artist', 'Artist') },
        { type: 'album', key: track.album, album: track.album, artist: track.artist, title: track.album, label: this._t('ls_album', 'Album') }
      ]);
    } else if (data.type === 'album') {
      const artistName = data.subtitle || data.tracks?.[0]?.artist || '';
      addEntityLinks([{ type: 'artist', key: artistName, title: artistName, label: this._t('ls_artist', 'Artist') }]);
    }

    if (data.type === 'artist') {
      addRelatedSection(
        this._t('ls_artist_albums', 'Albums by this artist'),
        data.albums || [],
        'album',
        item => item.name || this._t('ls_unknown_album', 'Unknown album'),
        item => `${item.plays || 0} ${this._t('ls_plays', 'plays')} · ${hours(item.listenedSeconds)}`
      );
    }

    if (data.type !== 'track') {
      addRelatedSection(
        data.type === 'artist' ? this._t('ls_artist_tracks', 'Tracks by this artist') : this._t('ls_album_tracks', 'Tracks on this album'),
        data.tracks || [],
        'track',
        item => item.title || this._t('ls_unknown_track', 'Unknown track'),
        item => `${item.artist || ''} · ${item.listens || item.plays || 0} ${this._t('ls_plays', 'plays')} · ${hours(item.listenedSeconds)}`
      );
    }

    const historySection = document.createElement('section'); historySection.className = 'ls-detail-section';
    const historyHeading = document.createElement('h3'); historyHeading.textContent = this._t('ls_entity_history', 'Listening history');
    const historyList = document.createElement('div'); historyList.className = 'ls-detail-history';
    this._renderHistory(historyList, data.history || []);
    historySection.append(historyHeading, historyList); content.appendChild(historySection);
  }

  closeEntityDetails() {
    this.detailRequestId += 1;
    const overlay = this.detailOverlay;
    this.detailOverlay = null;
    if (this._detailEscapeHandler) {
      document.removeEventListener('keydown', this._detailEscapeHandler);
      this._detailEscapeHandler = null;
    }
    if (overlay?.isConnected) overlay.remove();
    // Also remove any orphaned overlay left by a previous interrupted render.
    document.querySelectorAll('body > .ls-detail-overlay').forEach(item => item.remove());
  }

  async refreshStorageInfo(container = this.container) {
    const sizeEl = container?.querySelector('#ls-storage-size');
    if (!sizeEl || !window.api?.listeningStats?.getStorageInfo) return;
    try {
      const info = await window.api.listeningStats.getStorageInfo();
      if (!container?.isConnected) return;
      const mb = (Number(info.sizeBytes) || 0) / (1024 * 1024);
      sizeEl.textContent = `${this._t('ls_storage_size', 'File size')}: ${mb.toFixed(2)} MB · ${Number(info.historyCount) || 0} ${this._t('ls_history_events', 'history events')}`;
    } catch (error) {
      sizeEl.textContent = error.message || this._t('ls_storage_unknown', 'Storage information unavailable');
    }
  }

  async refreshBackupInfo(container = this.settingsContainer || this.container) {
    if (!container || !window.api?.listeningStats?.getBackupInfo) return;
    try {
      const info = await window.api.listeningStats.getBackupInfo();
      if (!container.isConnected) return;
      const settings = info.settings || {};
      const payload = {
        enabled: settings.enabled !== false,
        intervalHours: Math.max(1, Math.min(168, Math.round(Number(settings.intervalHours) || 12))),
        maxCopies: Math.max(1, Math.min(512, Math.round(Number(settings.maxCopies) || 128)))
      };
      if (!this.backupSettingsDirty) {
        this.lastBackupSettingsPayload = payload;
        const setValue = (selector, value) => {
          const element = container.querySelector(selector);
          if (element && document.activeElement !== element) element.value = String(value);
        };
        const enabled = container.querySelector('#ls-backup-enabled');
        if (enabled && document.activeElement !== enabled) enabled.checked = payload.enabled;
        setValue('#ls-backup-interval', payload.intervalHours);
        setValue('#ls-backup-retention', payload.maxCopies);
      }
      const directoryLink = container.querySelector('#ls-backup-directory');
      if (directoryLink) {
        directoryLink.textContent = info.backupDirectory || '';
        directoryLink.title = info.backupDirectory || '';
        directoryLink.dataset.directory = info.backupDirectory || '';
      }
      const selectedName = container.querySelector('#ls-backup-restore-select')?.value || '';
      this._setBackupDropdownOptions(container, Array.isArray(info.backups) ? info.backups : [], selectedName);
    } catch (error) { console.warn('[ListeningStats] Backup settings unavailable:', error); }
  }

  async saveBackupSettings(container = this.settingsContainer || this.container) {
    const payload = this._readBackupSettings(container);
    if (!payload || !window.api?.listeningStats?.setBackupSettings) return;
    if (this.backupSettingsSaving) {
      this.backupSettingsSaveQueued = true;
      return;
    }
    this.backupSettingsSaving = true;
    const startingRevision = this.backupSettingsRevision;
    try {
      let repeat;
      do {
        this.backupSettingsSaveQueued = false;
        const current = this._readBackupSettings(container) || payload;
        if (JSON.stringify(current) !== JSON.stringify(this.lastBackupSettingsPayload)) {
          const result = await window.api.listeningStats.setBackupSettings(current);
          if (!result?.ok) throw new Error(result?.error || 'Could not save backup settings.');
          this.lastBackupSettingsPayload = current;
        }
        repeat = this.backupSettingsSaveQueued;
      } while (repeat);
      if (this.backupSettingsRevision === startingRevision) this.backupSettingsDirty = false;
    } catch (error) {
      window.Toast?.error?.(error.message || this._t('ls_backup_failed', 'Could not save backup settings.'));
    } finally {
      this.backupSettingsSaving = false;
      if (this.backupSettingsSaveQueued) {
        this.backupSettingsSaveQueued = false;
        this._scheduleBackupSettingsSave(container);
      }
    }
  }

  _scheduleBackupSettingsSave(container) {
    if (this.backupSettingsSaveTimer) clearTimeout(this.backupSettingsSaveTimer);
    this.backupSettingsSaveTimer = setTimeout(() => {
      this.backupSettingsSaveTimer = null;
      this.saveBackupSettings(container);
    }, 250);
  }

  async restoreSelectedBackup(container = this.container) {
    const name = container?.querySelector('#ls-backup-restore-select')?.value;
    if (!name) return;
    const first = await this._askConfirm(this._t('ls_restore_confirm_title', 'Restore statistics snapshot?'), this._t('ls_restore_confirm_message', 'The selected snapshot will replace the current listening statistics. A safety copy of your current data will be created first.'), true);
    if (!first) return;
    const second = await this._askConfirm(this._t('ls_restore_confirm_title_2', 'Confirm rollback'), this._t('ls_restore_confirm_message_2', 'This operation changes your totals, rankings, calendar and history to the selected snapshot. Continue?'), true);
    if (!second) return;
    try {
      const result = await window.api?.listeningStats?.restoreBackup?.(name);
      if (!result?.ok) throw new Error(result?.error || 'Could not restore statistics backup.');
      window.Toast?.success?.(this._t('ls_backup_restored', 'Statistics snapshot restored.'));
      await this._refreshAfterStatisticsMutation();
    } catch (error) { window.Toast?.error?.(error.message || this._t('ls_backup_failed', 'Could not restore backup.')); }
  }

  async exportBackup() {
    try {
      const result = await window.api?.listeningStats?.exportFile?.();
      if (result?.ok) window.Toast?.success?.(this._t('ls_backup_exported', 'Statistics backup exported successfully.'));
      else if (!result?.canceled) window.Toast?.error?.(result?.error || this._t('ls_backup_failed', 'Could not export statistics backup.'));
    } catch (error) { window.Toast?.error?.(error.message || this._t('ls_backup_failed', 'Could not export statistics backup.')); }
    await this.refreshStorageInfo(this.settingsContainer?.isConnected ? this.settingsContainer : this.container);
  }

  async importBackup() {
    const confirmations = [
      [this._t('ls_import_confirm_title', 'Replace local statistics?'), this._t('ls_import_confirm_message', 'The selected file will replace the statistics stored on this computer. Continue only if this is the backup you intend to use.')],
      [this._t('ls_import_confirm_title_2', 'Check the destination data'), this._t('ls_import_confirm_message_2', 'Current statistics will be replaced, not merged. Orphira will create an automatic safety backup before importing.')],
      [this._t('ls_import_confirm_title_3', 'Final import confirmation'), this._t('ls_import_confirm_message_3', 'After import, totals, rankings, calendar and full listening history will come from the selected backup. Proceed?')]
    ];
    for (const [title, message] of confirmations) {
      if (!await this._askConfirm(title, message, true)) return;
    }
    try {
      const result = await window.api?.listeningStats?.importFile?.();
      if (result?.ok) {
        window.Toast?.success?.(this._t('ls_backup_imported', 'Statistics backup imported.'));
        await this._refreshAfterStatisticsMutation();
      } else if (!result?.canceled) window.Toast?.error?.(result?.error || this._t('ls_backup_failed', 'Could not import statistics backup.'));
    } catch (error) { window.Toast?.error?.(error.message || this._t('ls_backup_failed', 'Could not import statistics backup.')); }
  }

  _askConfirm(title, message, danger = true) {
    return new Promise(resolve => {
      if (typeof window.showConfirm !== 'function') { resolve(false); return; }
      window.showConfirm(title, message, danger, resolve);
    });
  }

  async clearStatistics() {
    const confirmations = [
      [1, 'Clear all listening statistics?', 'This will remove the listening totals, rankings, activity calendar and history stored by Orphira.'],
      [2, 'This affects statistics only.', 'Your music files, playlists, queue, settings and Last.fm account will not be deleted.'],
      [3, 'The local history will be erased.', 'The operation cannot be undone unless you have exported a statistics backup.'],
      [4, 'Make sure you have a backup.', 'Export a JSON backup first if there is any chance you may want this history later.'],
      [5, 'Final confirmation', 'Clear all Orphira listening statistics now?']
    ];
    for (const [step, fallbackTitle, fallbackMessage] of confirmations) {
      const ok = await this._askConfirm(this._t(`ls_clear_confirm_title_${step}`, fallbackTitle), this._t(`ls_clear_confirm_message_${step}`, fallbackMessage), true);
      if (!ok) return;
    }
    try {
      const result = await window.api?.listeningStats?.clear?.();
      if (!result?.ok) throw new Error(result?.error || 'Statistics could not be cleared.');
      await this._refreshAfterStatisticsMutation();
      window.Toast?.success?.(this._t('ls_clear_done', 'Listening statistics cleared.'));
    } catch (error) { window.Toast?.error?.(error.message || this._t('ls_clear_failed', 'Could not clear statistics.')); }
  }

  async exportHtmlReport() {
    try {
      const data = await window.api?.listeningStats?.getSummary?.({ period: 'all' });
      if (!data) throw new Error('Statistics are not available.');
      const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[char]));
      const hours = value => `${(Math.max(0, Number(value) || 0) / 3600).toFixed(1)} h`;
      const theme = getComputedStyle(document.documentElement);
      const cssVar = (name, fallback) => (theme.getPropertyValue(name).trim() || fallback).replace(/[<>"']/g, '');
      const colors = {
        bg: cssVar('--settings-page-bg', '#0b0d13'), surface: cssVar('--glass-bg', '#151821'),
        surface2: cssVar('--settings-control-bg', '#1d2230'), text: cssVar('--text-primary', '#f4f5f8'),
        muted: cssVar('--text-secondary', '#9ba2b1'), accent: cssVar('--accent-pink', '#9070ff'),
        border: cssVar('--glass-border', '#303444')
      };
      const topTable = (rows, type, labelOf, playsOf, secondsOf) => rows.length ? rows.map((item, index) => `<tr><td class="rank">${index + 1}</td><td>${escape(labelOf(item))}</td><td>${Number(playsOf(item)) || 0}</td><td>${hours(secondsOf(item))}</td></tr>`).join('') : `<tr><td colspan="4" class="empty">${escape(this._t('ls_no_history', 'No listening history yet.'))}</td></tr>`;
      const historyRows = (data.history || []).map((item, index) => `<tr><td>${index + 1}</td><td>${escape(item.title || 'Unknown track')}</td><td>${escape(item.artist || 'Unknown artist')}</td><td>${escape(item.album || 'Unknown album')}</td><td>${escape(item.startedAt ? new Date(item.startedAt).toLocaleString() : '—')}</td><td>${hours(item.listenedSeconds)}</td><td>${item.completed ? '✓' : '—'}</td></tr>`).join('');
      const activityMax = Math.max(1, ...(data.byDay || []).map(day => Number(day.musicSeconds) || 0));
      const heat = (data.byDay || []).map(day => { const ratio = (Number(day.musicSeconds) || 0) / activityMax; const mix = ratio ? `${Math.round((0.12 + ratio * 0.88) * 100)}%` : '4%'; return `<span title="${escape(day.date)} · ${hours(day.musicSeconds)}" style="--level:${mix}"></span>`; }).join('');
      const genreRows = (data.genres || []).map((genre, index) => { const width = Math.min(100, (Number(genre.seconds) || 0) / Math.max(1, Number(data.musicSeconds) || 1) * 100); return `<div class="genre-row"><span>${escape(genre.name)}</span><i><b style="width:${width.toFixed(2)}%"></b></i><strong>${hours(genre.seconds)}</strong></div>`; }).join('');
      const hourBars = (data.byHour || []).map((hour, index) => { const value = Number(hour.seconds) || 0; const max = Math.max(1, ...(data.byHour || []).map(item => Number(item.seconds) || 0)); return `<div class="hour-col" title="${escape(hour.hour)}:00 · ${hours(value)}"><i style="height:${Math.max(2, value/max*100).toFixed(2)}%"></i><small>${escape(hour.hour)}</small></div>`; }).join('');
      const exportDate = new Date().toLocaleString();
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local time zone';
      const html = `<!doctype html><html lang="${escape(window.i18n?.currentLang || 'en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Orphira — Listening Report</title><style>
      :root{color-scheme:dark;--bg:${colors.bg};--surface:${colors.surface};--surface2:${colors.surface2};--text:${colors.text};--muted:${colors.muted};--accent:${colors.accent};--border:${colors.border}}*{box-sizing:border-box}body{margin:0;background:radial-gradient(1000px 600px at 85% -5%,color-mix(in srgb,var(--accent) 18%,transparent),transparent 65%),var(--bg);color:var(--text);font:14px/1.55 Inter,Segoe UI,system-ui,sans-serif}.page{max-width:1320px;margin:0 auto;padding:42px 28px 80px}.eyebrow{font-size:10px;font-weight:800;letter-spacing:.24em;color:var(--accent)}.hero{position:relative;overflow:hidden;padding:38px;border:1px solid var(--border);border-radius:24px;background:linear-gradient(130deg,color-mix(in srgb,var(--accent) 14%,var(--surface)),var(--surface));box-shadow:0 28px 90px #0003}.hero:after{content:'ORPHIRA';position:absolute;right:24px;bottom:-36px;font-size:clamp(70px,15vw,180px);font-weight:900;letter-spacing:-.08em;color:color-mix(in srgb,var(--text) 4%,transparent)}h1{font-size:clamp(38px,6vw,72px);line-height:1;margin:14px 0 10px;letter-spacing:-.06em}.muted{color:var(--muted)}.meta{display:flex;gap:12px;flex-wrap:wrap;font-size:11px;color:var(--muted)}.kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:16px 0 28px}.kpi,.panel{background:var(--surface);border:1px solid var(--border);border-radius:16px}.kpi{padding:18px}.kpi span{display:block;color:var(--muted);font-size:11px}.kpi strong{display:block;font-size:30px;letter-spacing:-.04em;margin-top:8px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.panel{padding:22px;margin:14px 0}.panel h2{margin:0 0 16px;font-size:16px;letter-spacing:-.02em}.heat{display:grid;grid-template-columns:repeat(53,minmax(2px,1fr));gap:3px}.heat span{aspect-ratio:1;border-radius:3px;background:color-mix(in srgb,var(--accent) var(--level),var(--surface2))}.chart{height:150px;display:flex;align-items:flex-end;gap:4px;padding-top:10px}.hour-col{height:100%;flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:6px;min-width:0}.hour-col i{display:block;width:100%;min-height:2px;border-radius:5px 5px 1px 1px;background:linear-gradient(0deg,var(--accent),color-mix(in srgb,var(--accent) 30%,#fff))}.hour-col small{font-size:8px;color:var(--muted)}.genre-row{display:grid;grid-template-columns:minmax(90px,1fr) 2fr 60px;gap:10px;align-items:center;margin:10px 0;font-size:11px}.genre-row i{height:7px;border-radius:8px;background:var(--surface2);overflow:hidden}.genre-row b{display:block;height:100%;border-radius:8px;background:var(--accent)}.genre-row strong{text-align:right;font-size:10px}table{width:100%;border-collapse:collapse;font-size:11px}th{text-align:left;color:var(--muted);font-weight:600;background:var(--surface2)}th,td{padding:9px 10px;border-bottom:1px solid var(--border);vertical-align:top}td.rank{color:var(--accent);font-weight:800;width:38px}.table-wrap{overflow:auto;max-height:none}.empty{text-align:center;color:var(--muted);padding:24px}.footer{margin-top:24px;color:var(--muted);font-size:10px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}@media(max-width:850px){.kpis{grid-template-columns:repeat(2,1fr)}.grid{grid-template-columns:1fr}.page{padding:18px 12px 40px}.hero{padding:24px}}@media print{body{background:#fff;color:#111;--text:#111;--muted:#555;--surface:#fff;--surface2:#f2f2f2;--border:#ddd}.page{max-width:none;padding:0}.hero,.panel,.kpi{break-inside:avoid;box-shadow:none}.table-wrap{overflow:visible}}
      </style></head><body><main class="page"><header class="hero"><div class="eyebrow">ORPHIRA / LISTENING INTELLIGENCE</div><h1>${escape(this._t('ls_report_hero_title','Your listening in perspective.'))}</h1><p class="muted">${escape(this._t('ls_report_hero_desc','A complete local listening report, generated from your Orphira history.'))}</p><div class="meta"><span>${escape(this._t('ls_report_generated','Generated'))} ${escape(exportDate)}</span><span>·</span><span>${escape(timezone)}</span><span>·</span><span>${(data.history || []).length} ${escape(this._t('ls_report_history_events','history events'))}</span></div></header>
      <section class="kpis"><div class="kpi"><span>${escape(this._t('ls_report_app_time','TIME IN ORPHIRA'))}</span><strong>${hours(data.appSeconds)}</strong><span>${escape(this._t('ls_report_app_time_desc','Total application runtime'))}</span></div><div class="kpi"><span>${escape(this._t('ls_report_music_time','MUSIC PLAYED'))}</span><strong>${hours(data.musicSeconds)}</strong><span>${escape(this._t('ls_report_music_time_desc','Actual playback time'))}</span></div><div class="kpi"><span>${escape(this._t('ls_report_track_plays','TRACK PLAYS'))}</span><strong>${Number(data.plays)||0}</strong><span>${Number(data.uniqueAlbums)||0} ${escape(this._t('ls_report_album_count','albums'))}</span></div><div class="kpi"><span>${escape(this._t('ls_report_artists_discovered','ARTISTS DISCOVERED'))}</span><strong>${Number(data.uniqueArtists)||0}</strong><span>${Number(data.discoveryCount)||0} ${escape(this._t('ls_report_discovered_period','in this report'))}</span></div></section>
      <div class="grid"><section class="panel"><h2>${escape(this._t('ls_report_calendar','Listening calendar · 365 days'))}</h2><div class="heat">${heat}</div></section><section class="panel"><h2>${escape(this._t('ls_report_by_hour','Listening by hour'))}</h2><div class="chart">${hourBars}</div></section></div>
      <section class="panel"><h2>${escape(this._t('ls_report_genres','Genre profile'))}</h2>${genreRows || `<p class="muted">${escape(this._t('ls_report_no_genres','No genre tags available.'))}</p>`}</section>
      <div class="grid"><section class="panel"><h2>${escape(this._t('ls_report_top_artists','Top artists'))}</h2><div class="table-wrap"><table><thead><tr><th>#</th><th>${escape(this._t('ls_artist','Artist'))}</th><th>${escape(this._t('ls_plays','Plays'))}</th><th>${escape(this._t('ls_listening_time','Time'))}</th></tr></thead><tbody>${topTable(data.topArtists||[],'artist',x=>x.name,x=>x.plays,x=>x.listenedSeconds)}</tbody></table></div></section>
      <section class="panel"><h2>${escape(this._t('ls_report_top_albums','Top albums'))}</h2><div class="table-wrap"><table><thead><tr><th>#</th><th>${escape(this._t('ls_album','Album'))}</th><th>${escape(this._t('ls_plays','Plays'))}</th><th>${escape(this._t('ls_listening_time','Time'))}</th></tr></thead><tbody>${topTable(data.topAlbums||[],'album',x=>`${x.name} — ${x.artist}`,x=>x.plays,x=>x.listenedSeconds)}</tbody></table></div></section></div>
      <section class="panel"><h2>${escape(this._t('ls_report_top_tracks','Top tracks'))}</h2><div class="table-wrap"><table><thead><tr><th>#</th><th>${escape(this._t('ls_track','Track'))}</th><th>${escape(this._t('ls_plays','Plays'))}</th><th>${escape(this._t('ls_listening_time','Time'))}</th></tr></thead><tbody>${topTable(data.topTracks||[],'track',x=>`${x.title} — ${x.artist}`,x=>x.listens,x=>x.listenedSeconds)}</tbody></table></div></section>
      <section class="panel"><h2>${escape(this._t('ls_report_full_history','Complete listening history'))}</h2><div class="table-wrap"><table><thead><tr><th>#</th><th>${escape(this._t('ls_track','Track'))}</th><th>${escape(this._t('ls_artist','Artist'))}</th><th>${escape(this._t('ls_album','Album'))}</th><th>${escape(this._t('ls_report_started','Started'))}</th><th>${escape(this._t('ls_report_listened','Listened'))}</th><th>${escape(this._t('ls_report_completed','Completed'))}</th></tr></thead><tbody>${historyRows || `<tr><td colspan="7" class="empty">${escape(this._t('ls_report_no_history','No listening history yet.'))}</td></tr>`}</tbody></table></div></section>
      <footer class="footer"><span>${escape(this._t('ls_report_footer','ORPHIRA · LOCAL LISTENING STATISTICS'))}</span><span>${escape(this._t('ls_report_exported','Exported from this device'))} · ${escape(timezone)}</span></footer></main></body></html>`;
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `orphira-listening-report-${new Date().toISOString().slice(0,10)}.html`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1200);
    } catch (error) { window.Toast?.error?.(`${this._t('ls_report_error', 'Could not create report')}: ${error.message}`); }
  }

  exportReport() {
    const data = this._lastSummary;
    if (!data) return;
    const csvRows = [
      ['Type', 'Name', 'Artist', 'Plays', 'Listening seconds'],
      ...(data.topArtists || []).map(item => ['Artist', item.name, '', item.plays, Math.round(item.listenedSeconds)]),
      ...(data.topAlbums || []).map(item => ['Album', item.name, item.artist, item.plays, Math.round(item.listenedSeconds)]),
      ...(data.topTracks || []).map(item => ['Track', item.title, item.artist, item.listens, Math.round(item.listenedSeconds)])
    ];
    const csv = csvRows.map(row => row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = 'orphira-listening-statistics.csv'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  _downloadHtml(filename, title, subtitle, content) {
    const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
    const html = `<!doctype html><html lang="${window.i18n?.currentLang || 'en'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${safe(title)}</title><style>body{margin:0;background:#080b12;color:#edf2fa;font:16px/1.5 system-ui,sans-serif;padding:48px 20px}.page{max-width:900px;margin:auto}.eyebrow{letter-spacing:.2em;color:#93a9c5;font-size:12px}.hero{padding:42px;border:1px solid #293447;border-radius:28px;background:linear-gradient(135deg,#151e2f,#0a0e17)}h1{font-size:clamp(36px,8vw,72px);line-height:1.02;margin:12px 0}h2{font-size:18px;color:#aabbd1}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;margin:18px 0}.card{padding:22px;border:1px solid #273347;border-radius:18px;background:#111824}.value{display:block;font-size:30px;font-weight:700}.muted{color:#93a0b2}.rank{padding:12px 0;border-bottom:1px solid #273347}.rank b{color:#88a9d2;margin-right:12px}@media print{body{background:#fff;color:#111}.hero,.card{background:#fff;color:#111;border-color:#ccc}}</style><div class="page"><section class="hero"><div class="eyebrow">ORPHIRA · LISTENING INTELLIGENCE</div><h1>${safe(title)}</h1><p class="muted">${safe(subtitle)}</p></section>${content}</div></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async createWrapped() {
    let data = this._lastSummary;
    try { data = await window.api?.listeningStats?.getSummary?.({ period: '12m' }) || data; } catch (_) {}
    if (!data) return;
    const hours = seconds => `${(Math.max(0, Number(seconds) || 0) / 3600).toFixed(1)} h`;
    const escape = value => String(value || '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
    const topArtists = (data.topArtists || []).slice(0, 5).map((item, index) => `<div class="rank"><b>${index + 1}</b>${escape(item.name)}<span class="muted"> · ${Number(item.plays) || 0} ${this._t('ls_plays', 'plays')}</span></div>`).join('') || `<p class="muted">${this._t('ls_no_history', 'No listening history yet.')}</p>`;
    const content = `<div class="grid"><div class="card"><span class="muted">${this._t('ls_app_open', 'App open')}</span><strong class="value">${hours(data.appSeconds)}</strong></div><div class="card"><span class="muted">${this._t('ls_music_played', 'Music played')}</span><strong class="value">${hours(data.musicSeconds)}</strong></div><div class="card"><span class="muted">${this._t('ls_tracks_played', 'Tracks played')}</span><strong class="value">${data.plays}</strong></div><div class="card"><span class="muted">${this._t('ls_artists', 'Artists')}</span><strong class="value">${data.uniqueArtists}</strong></div></div><div class="card"><h2>${this._t('ls_top_artists', 'Top artists')}</h2>${topArtists}</div>`;
    this._downloadHtml(`orphira-wrapped-${new Date().getFullYear()}.html`, this._t('ls_wrapped_title', 'Your Music Wrapped'), `${this._t('ls_period_12m', 'Last 12 months')} · ${new Date().toLocaleDateString()}`, content);
  }

  async createWeeklyReport() {
    try {
      const data = await window.api?.listeningStats?.getSummary?.({ period: '7d' });
      if (!data) return;
      const hours = seconds => `${(Math.max(0, Number(seconds) || 0) / 3600).toFixed(1)} h`;
      const escape = value => String(value || '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
      const topArtists = (data.topArtists || []).slice(0, 5).map((item, index) => `<div class="rank"><b>${index + 1}</b>${escape(item.name)} <span class="muted">· ${Number(item.plays) || 0} ${this._t('ls_plays', 'plays')}</span></div>`).join('') || `<p class="muted">${this._t('ls_no_history', 'No listening history this week.')}</p>`;
      const content = `<div class="grid"><div class="card"><span class="muted">${this._t('ls_app_open', 'App open')}</span><strong class="value">${hours(data.appSeconds)}</strong></div><div class="card"><span class="muted">${this._t('ls_music_played', 'Music played')}</span><strong class="value">${hours(data.musicSeconds)}</strong></div><div class="card"><span class="muted">${this._t('ls_tracks_played', 'Tracks')}</span><strong class="value">${data.plays}</strong></div></div><div class="card"><h2>${this._t('ls_top_artists', 'Top artists')}</h2>${topArtists}</div>`;
      this._downloadHtml(`orphira-weekly-${new Date().toISOString().slice(0, 10)}.html`, this._t('ls_weekly_title', 'Your Weekly Listening Report'), this._t('ls_period_7d', 'The last seven days in Orphira'), content);
    } catch (error) { window.Toast?.error?.(`${this._t('ls_report_error', 'Could not create weekly report')}: ${error.message}`); }
  }

  _syncSmartPlaylists(summary) {
    const playlists = window.state?.playlists;
    if (!Array.isArray(playlists) || !summary) return;
    let changed = false;
    for (const playlist of playlists) {
      if (!playlist?.smartGenerated || playlist.smartRule !== 'most-played' || playlist.smartPeriod !== summary.period) continue;
      const nextIds = (summary.topTracks || []).map(item => item.id).filter(Boolean);
      if (JSON.stringify(playlist.tracks || []) !== JSON.stringify(nextIds)) {
        playlist.tracks = nextIds;
        changed = true;
      }
    }
    if (changed) {
      window.api?.db?.savePlaylists?.(playlists).catch?.(error => console.warn('[ListeningStats] Smart playlist refresh failed:', error));
      window.Playlists?.render?.();
    }
  }

  async createSmartPlaylist() {
    const summary = this._lastSummary; if (!summary || !window.state?.playlists) return;
    const ids = (summary.topTracks || []).map(item => item.id).filter(Boolean);
    if (!ids.length) { window.Toast?.info?.(this._t('ls_smart_not_enough', 'Not enough listening history to create a smart playlist yet.')); return; }
    const name = `${this._t('ls_smart_name', 'Your most played')} · ${new Date().toLocaleDateString()}`;
    window.state.playlists.push({ id: `smart-${Date.now()}`, name, nameLocaleKey: 'ls_smart_name', nameDateSuffix: new Date().toLocaleDateString(), tracks: ids, pinned: false, smartGenerated: true, smartRule: 'most-played', smartPeriod: this.period });
    await window.api?.db?.savePlaylists?.(window.state.playlists);
    window.Playlists?.render?.();
    window.Toast?.success?.(`${this._t('ls_smart_created', 'Created')}: “${name}”`);
  }
}

window.ListeningStatistics = new ListeningStatisticsManager();
