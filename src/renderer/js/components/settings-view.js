/**
 * COSMIC PLAYER - IN-PAGE SETTINGS VIEW MANAGER
 * Полный менеджер встроенных настроек с четко изолированными категориями
 */
class SettingsViewManager {
 constructor() {
 this.currentCat = 'all';
 this.lastManualCat = 'all';
 this.renderSequence = 0;
 this.categoryTransitionSequence = 0;
 this.categoryTransitionAnimation = null;

 this.categoryRegistry = [
 {
 id: 'app',
 build: config => this._buildAppGroup(config)
 },
 {
 id: 'appearance',
 build: config => this._buildAppearanceGroup(config)
 },
 {
 id: 'animations',
 build: config => this._buildAnimationsGroup(config)
 },
 {
 id: 'queue',
 build: config => this._buildQueueGroup(config)
 },
 {
 id: 'hotkeys',
 build: () => this._buildHotkeysGroup()
 },
 {
 id: 'karaoke',
 build: config => this._buildKaraokeGroup(config)
 },
 {
 id: 'library',
 build: config => this._buildLibraryGroup(config)
 },
 {
 id: 'search',
 build: config => this._buildSearchGroup(config)
 },
 {
 id: 'tools',
 build: config => this._buildToolsGroup(config)
 },
 {
 id: 'stats',
 build: () => this._buildStatsGroup()
 },
 {
 id: 'lastfm',
 build: () => this._buildLastFmGroup()
 },
 {
 id: 'plugins',
 build: async () => {
 if (!window.PluginSettings) {
 return null;
 }

 return await window.PluginSettings.build();
 }
 },
 {
 id: 'about',
 build: () => this._buildAboutGroup()
 }
 ];
 }

 init() {
 const container =
 document.getElementById(
 'settings-view-container'
 );

 if (!container) {
 return;
 }

 this.syncSidebarOrder();

 const settingsItems =
 document.querySelectorAll(
 '#sidebar-settings-view .nav-item[data-settings-cat]'
 );

 settingsItems.forEach(item => {
 item.addEventListener('click', () => {
 settingsItems.forEach(el => {
 el.classList.remove('active');
 });

 item.classList.add('active');

 const cat =
 item.dataset.settingsCat ||
 'all';
 this.lastManualCat = cat;
 this.renderCategory(cat);
 });
 });
 }

 syncSidebarOrder() {
 const nav =
 document.querySelector(
 '#sidebar-settings-view .settings-nav'
 );

 if (!nav) {
 return;
 }

 const allItem =
 nav.querySelector(
 '.nav-item[data-settings-cat="all"]'
 );

 const divider =
 nav.querySelector(
 '.settings-all-divider'
 );

 if (allItem) {
 nav.insertBefore(
 allItem,
 nav.firstElementChild
 );

 if (divider) {
 allItem.insertAdjacentElement(
 'afterend',
 divider
 );
 }
 }

 let insertReference =
 divider
 ? divider.nextSibling
 : allItem
 ? allItem.nextSibling
 : nav.firstChild;

 for (const category of this.categoryRegistry) {
 const item =
 nav.querySelector(
 `.nav-item[data-settings-cat="${category.id}"]`
 );

 if (!item) {
 continue;
 }

 nav.insertBefore(
 item,
 insertReference
 );

 insertReference =
 item.nextSibling;
 }
 }

 getRememberedCategory() {
  const saved = String(window.state?.config?.settingsLastCategory || 'all');
  const valid = saved === 'all' || this.categoryRegistry.some(category => category.id === saved);
  const category = valid ? saved : 'all';
  this.currentCat = category;
  this.lastManualCat = category;
  return category;
 }

 _persistCategory(category) {
  const config = window.state?.config;
  if (!config) return;
  config.settingsLastCategory = category;
  window.api?.db?.saveConfig?.(config)?.catch?.(error => console.warn('[SettingsView] Could not save selected category:', error));
 }

 _categoryDirection(fromCategory, toCategory) {
  const ids = ['all', ...this.categoryRegistry.map(category => category.id)];
  const from = ids.indexOf(fromCategory);
  const to = ids.indexOf(toCategory);
  return to >= from ? -1 : 1;
 }

 async renderCategory(cat = 'all', options = {}) {
 const normalizedCat = cat === 'all' || this.categoryRegistry.some(category => category.id === cat) ? cat : 'all';
 const previousCategory = this.currentCat || 'all';
 const persist = options.persist !== false;
 const container = document.getElementById('settings-view-container');
 if (persist) {
  this.lastManualCat = normalizedCat;
  this._persistCategory(normalizedCat);
 }

 const shouldAnimate = persist && previousCategory !== normalizedCat && Boolean(container?.childElementCount) &&
  !document.body.classList.contains('no-transitions') &&
  !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches &&
  typeof container?.animate === 'function';

 this.currentCat = normalizedCat;
 if (shouldAnimate) return this._animateCategoryChange(previousCategory, normalizedCat, container);
 return this._renderCategoryContent(normalizedCat);
 }

 async _animateCategoryChange(previousCategory, nextCategory, container) {
  const sequence = ++this.categoryTransitionSequence;
  const previousIndex = this.categoryRegistry.findIndex(item => item.id === previousCategory);
  const nextIndex = this.categoryRegistry.findIndex(item => item.id === nextCategory);
  const direction = nextIndex >= previousIndex ? -1 : 1;

  try {
   this.categoryTransitionAnimation?.cancel?.();
   container.getAnimations?.().forEach(animation => animation.cancel());
   const outgoing = container.animate([
    { opacity: 1, transform: 'translate3d(0,0,0)' },
    { opacity: .18, transform: `translate3d(0,${direction * 9}px,0)` }
   ], {
    duration: 105,
    easing: 'cubic-bezier(.4,0,.7,.2)',
    fill: 'both'
   });
   this.categoryTransitionAnimation = outgoing;
   await outgoing.finished.catch(() => undefined);
   if (sequence !== this.categoryTransitionSequence) return;

   outgoing.cancel();
   await this._renderCategoryContent(nextCategory);
   if (sequence !== this.categoryTransitionSequence || !container.isConnected) return;
   await new Promise(resolve => requestAnimationFrame(() => resolve()));

   const incoming = container.animate([
    { opacity: .18, transform: `translate3d(0,${-direction * 8}px,0)` },
    { opacity: 1, transform: 'translate3d(0,0,0)' }
   ], {
    duration: 205,
    easing: 'cubic-bezier(.16,1,.3,1)',
    fill: 'both'
   });
   this.categoryTransitionAnimation = incoming;
   await incoming.finished.catch(() => undefined);
   incoming.cancel();
  } catch (error) {
   console.warn('[SettingsView] Category transition fallback:', error);
   if (sequence === this.categoryTransitionSequence) await this._renderCategoryContent(nextCategory);
  } finally {
   if (sequence === this.categoryTransitionSequence) this.categoryTransitionAnimation = null;
  }
 }

 async _renderCategoryContent(normalizedCat) {
 const renderSequence = ++this.renderSequence;
 this.currentCat = normalizedCat;
 const container = document.getElementById('settings-view-container');
 if (!container) return;
 container.replaceChildren();

 const config = window.state?.config || {};
 const categories = normalizedCat === 'all'
  ? this.categoryRegistry
  : this.categoryRegistry.filter(category => category.id === normalizedCat);

 for (const category of categories) {
  try {
   const node = await category.build(config);
   if (this.currentCat !== normalizedCat || renderSequence !== this.renderSequence) return;
   if (!node) continue;
   node.dataset.settingsCategory = category.id;
   container.appendChild(node);
  } catch (error) {
   console.warn(`[SettingsView] Unable to build category "${category.id}":`, error);
  }
 }

 if (this.currentCat !== normalizedCat || renderSequence !== this.renderSequence) return;
 if ((normalizedCat === 'about' || normalizedCat === 'all') && window.UpdateUI) {
  window.UpdateUI.renderAboutCard();
 }
 if (window.i18n) window.i18n.updateDOM();
 if (window.SettingsEnhancements) window.SettingsEnhancements.enhanceCurrentView();
 }

  _bindCustomDropdown(group, dropdownId, onSelect) {
    const dropdown = group.querySelector(`#${dropdownId}`);
    if (!dropdown) return;
    const selected = dropdown.querySelector('.dropdown-selected');
    const optionsContainer = dropdown.querySelector('.dropdown-options');
    const options = dropdown.querySelectorAll('.dropdown-option');
    const labelSpan = selected.querySelector('span');
    let timer = null;
    const gracePeriod = 350;

    const hide = () => {
      optionsContainer?.classList.remove('show');
      dropdown.classList.remove('open');
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    const startCloseTimer = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => hide(), gracePeriod);
    };
    const cancelCloseTimer = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };

    selected.addEventListener('click', (e) => {
      e.stopPropagation();
      cancelCloseTimer();
      document.querySelectorAll('.settings-dropdown .dropdown-options.show').forEach(opt => {
        if (opt !== optionsContainer) opt.classList.remove('show');
      });
      document.querySelectorAll('.settings-dropdown.open').forEach(d => {
        if (d !== dropdown) d.classList.remove('open');
      });
      const isShow = optionsContainer.classList.toggle('show');
      dropdown.classList.toggle('open', isShow);
    });

    dropdown.addEventListener('mouseleave', () => {
      if (optionsContainer.classList.contains('show')) startCloseTimer();
    });
    dropdown.addEventListener('mouseenter', () => cancelCloseTimer());

    options.forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        cancelCloseTimer();
        const val = opt.dataset.value;
        options.forEach(o => o.classList.remove('active'));
        opt.classList.add('active');
        if (labelSpan) labelSpan.textContent = opt.textContent.trim();
        hide();
        if (typeof onSelect === 'function') onSelect(val);
      });
    });

    document.addEventListener('click', (e) => {
      if (!dropdown.contains(e.target)) hide();
    });
  }

  _buildAppGroup(config) {
    const group = document.createElement('div');
    group.className = 'settings-group-block';
    const langVal = config.language || 'en';
    const tooltipsVal = config.tooltipsEnabled ?? true;
    const langNames = {
      en: 'English',
      ru: 'Русский',
      es: 'Español',
      de: 'Deutsch',
      fr: 'Français',
      it: 'Italiano',
      pt: 'Português',
      nl: 'Nederlands',
      pl: 'Polski'
    };
    const currentLangLabel = langNames[langVal] || 'English';
    group.innerHTML = `
      <div class="settings-group-header">
        <span class="settings-group-title">
          <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/></svg>
          <span data-i18n="set_general_title">GENERAL SETTINGS</span>
        </span>
      </div>
      <div class="settings-card">
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="set_language">Language</span>
            <span class="settings-desc" data-i18n="set_language_desc">Select application interface language</span>
          </div>
          <div class="settings-control">
            <div class="custom-dropdown settings-dropdown" id="set-dropdown-lang">
              <div class="dropdown-selected">
                <span>${currentLangLabel}</span>
                <svg class="caret-icon" viewBox="0 0 24 24"><polygon points="5,8 19,8 12,16" fill="currentColor"/></svg>
              </div>
              <div class="dropdown-options">
                <div class="dropdown-option ${langVal === 'en' ? 'active' : ''}" data-value="en">English</div>
                <div class="dropdown-option ${langVal === 'ru' ? 'active' : ''}" data-value="ru">Русский</div>
                <div class="dropdown-option ${langVal === 'es' ? 'active' : ''}" data-value="es">Español</div>
                <div class="dropdown-option ${langVal === 'de' ? 'active' : ''}" data-value="de">Deutsch</div>
                <div class="dropdown-option ${langVal === 'fr' ? 'active' : ''}" data-value="fr">Français</div>
                <div class="dropdown-option ${langVal === 'it' ? 'active' : ''}" data-value="it">Italiano</div>
                <div class="dropdown-option ${langVal === 'pt' ? 'active' : ''}" data-value="pt">Português</div>
                <div class="dropdown-option ${langVal === 'nl' ? 'active' : ''}" data-value="nl">Nederlands</div>
                <div class="dropdown-option ${langVal === 'pl' ? 'active' : ''}" data-value="pl">Polski</div>
              </div>
            </div>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="set_tooltips">Tooltips</span>
            <span class="settings-desc" data-i18n="set_tooltips_desc">Enable or disable hover hints across the application</span>
          </div>
          <div class="settings-control">
            <label class="toggle-switch">
              <input type="checkbox" id="set-check-tooltips" ${tooltipsVal ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="settings_start_maximized">Open maximized on startup</span>
            <span class="settings-desc" data-i18n="settings_start_maximized_desc">Start Orphira maximized to the available desktop area. Disabled keeps the current startup size.</span>
          </div>
          <div class="settings-control">
            <label class="toggle-switch">
              <input type="checkbox" id="set-start-maximized" ${config.startMaximized === true ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="debug_title">Developer & Diagnostics</span>
            <span class="settings-desc" data-i18n="btn_open_debug">Open internal real-time event logger</span>
          </div>
          <div class="settings-control">
            <button class="custom-btn" id="set-btn-open-debug" data-i18n="btn_open_debug">Open Console Debugger</button>
          </div>
        </div>
      </div>
    `;
    setTimeout(() => {
      this._bindCustomDropdown(group, 'set-dropdown-lang', async (val) => {
        const prevLang = window.state.config.language || 'en';
        window.state.config.language = val;
        window.api.db.saveConfig(window.state.config);
        if (window.i18n && val !== prevLang) {
          // Ждем завершения CSS-анимации закрытия дропдауна перед перерисовкой категории
          await window.i18n.setLanguage(val);
          setTimeout(() => {
            this.renderCategory(this.currentCat);
          }, 160);
        }
      });
      group.querySelector('#set-check-tooltips')?.addEventListener('change', (e) => {
        window.state.config.tooltipsEnabled = e.target.checked;
        window.api.db.saveConfig(window.state.config);
      });
      group.querySelector('#set-start-maximized')?.addEventListener('change', (e) => {
        window.state.config.startMaximized = e.target.checked;
        window.api.db.saveConfig(window.state.config);
      });
      group.querySelector('#set-btn-open-debug')?.addEventListener('click', () => {
        if (window.api?.debug?.open) window.api.debug.open();
      });
    }, 0);
    return group;
  }

  _buildSearchGroup(config) {
    const group = document.createElement('div');
    group.className = 'settings-group-block';
    const autoLayoutVal = config.autoLayoutFix ?? true;

    group.innerHTML = `
      <div class="settings-group-header">
        <span class="settings-group-title">
 <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>
           <span data-i18n="set_search_title">SEARCH SETTINGS</span>
        </span>
      </div>
      <div class="settings-card">
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="set_auto_layout">Auto-fix Keyboard Layout (QWERTY ↔ ЙЦУКЕН)</span>
            <span class="settings-desc" data-i18n="set_auto_layout_desc">Automatically convert search queries typed in wrong keyboard layout</span>
          </div>
          <div class="settings-control">
            <label class="toggle-switch">
              <input type="checkbox" id="set-check-auto-layout" ${autoLayoutVal ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>
      </div>
    `;

    setTimeout(() => {
      group.querySelector('#set-check-auto-layout')?.addEventListener('change', (e) => {
        window.state.config.autoLayoutFix = e.target.checked;
        window.api.db.saveConfig(window.state.config);
        if (window.Search) window.Search.clearCache();
      });
    }, 0);

    return group;
  }

  _buildQueueGroup(config) {
    const group = document.createElement('div');
    group.className = 'settings-group-block';
    const keepPlayed = config.queueKeepPlayed || false;
    const rememberQueue = config.rememberQueue ?? true;
    const crossfadeVal = config.crossfadeDuration ?? 2;

     const taskbarTrackProgress =
  config.taskbarTrackProgress ??
  true;

    group.innerHTML = `
      <div class="settings-group-header">
        <span class="settings-group-title">
          <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z"/></svg>
          <span data-i18n="set_queue_title">QUEUE & PLAYBACK SETTINGS</span>
        </span>
      </div>
      <div class="settings-card">
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="set_queue_keep_played">Keep Played Tracks in Queue</span>
            <span class="settings-desc" data-i18n="set_queue_keep_played_desc">Grey out played tracks and keep current playing track centered</span>
          </div>
          <div class="settings-control">
            <label class="toggle-switch">
              <input type="checkbox" id="set-check-queue-keep" ${keepPlayed ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="set_queue_remember">Remember Queue on Restart</span>
 <span class="settings-desc" data-i18n="set_queue_remember_desc">Restores your active queue when Orphira starts</span>
           </div>
          <div class="settings-control">
            <label class="toggle-switch">
              <input type="checkbox" id="set-check-queue-remember" ${rememberQueue ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="set_crossfade">Crossfade Duration</span>
            <span class="settings-desc" data-i18n="set_crossfade_desc">Smooth fading overlap when changing playing tracks</span>
          </div>
          <div class="settings-control settings-slider-wrapper">
            <input type="range" id="set-range-crossfade" min="0" max="8" step="1" value="${crossfadeVal}">
            <span class="settings-slider-val" id="val-crossfade">${crossfadeVal}s</span>
          </div>
        </div>

 <div class="settings-row">
 <div class="settings-info">
 <span class="settings-label" data-i18n="set_taskbar_progress">Track Progress on Windows Taskbar</span>
 <span class="settings-desc" data-i18n="set_taskbar_progress_desc">Show current track progress on the Orphira icon in the Windows taskbar</span>
 </div>
 <div class="settings-control">
 <label class="toggle-switch">
 <input type="checkbox" id="set-check-taskbar-progress" ${taskbarTrackProgress ? 'checked' : ''}>
 <span class="toggle-slider"></span>
 </label>
 </div>
 </div>

      </div>
    `;

    setTimeout(() => {
      group.querySelector('#set-check-queue-keep')?.addEventListener('change', (e) => {
        window.state.config.queueKeepPlayed = e.target.checked;
        window.api.db.saveConfig(window.state.config);
        if (window.QueuePanel) window.QueuePanel.update();
      });

 group.querySelector(
  '#set-check-taskbar-progress'
 )?.addEventListener(
  'change',
  e => {
   const enabled =
    e.target.checked;

   window.state.config
    .taskbarTrackProgress =
    enabled;

   window.api.db.saveConfig(
    window.state.config
   );

   if (
    window.api?.media
     ?.syncTaskbarProgress
   ) {
    const audio =
     window.AudioEngine
      ?.audioElement;

    const duration =
     Number(
      audio?.duration
     );

    const currentTime =
     Number(
      audio?.currentTime
     );

    const progress =
     Number.isFinite(duration) &&
     duration > 0
      ? currentTime / duration
      : 0;

    window.api.media
     .syncTaskbarProgress(
      progress,
      enabled
     );
   }
  }
 );

      group.querySelector('#set-check-queue-remember')?.addEventListener('change', (e) => {
        window.state.config.rememberQueue = e.target.checked;
        if (window.State?.saveQueueToConfig) window.State.saveQueueToConfig();
        window.api.db.saveConfig(window.state.config);
      });
 group.querySelector('#set-range-crossfade')?.addEventListener('input', (e) => {
 const val = parseInt(e.target.value, 10);

 if (window.AudioSettingsController) {
 window.AudioSettingsController.set('crossfade', val);
 } else {
 window.state.config.crossfadeDuration = val;
 window.state.config.crossfadeEnabled = val > 0;
 window.api.db.saveConfig(window.state.config);
 }

 group.querySelector('#val-crossfade').textContent = `${val}s`;
 });
    }, 0);

    // Синхронизация открытых настроек с Audio Control Center.
    const syncCrossfade = (event) => {
      if (event.detail?.id !== 'crossfade') {
        return;
      }

      if (!group.isConnected) {
        document.removeEventListener(
          'orphira:audio-setting-changed',
          syncCrossfade
        );
        return;
      }

      const value = event.detail.value;

      const slider = group.querySelector('#set-range-crossfade');
      const label = group.querySelector('#val-crossfade');

      if (slider) {
        slider.value = value;
      }

      if (label) {
        label.textContent = `${value}s`;
      }
    };

    document.addEventListener(
      'orphira:audio-setting-changed',
      syncCrossfade
    );

    return group;
  }

 _buildAppearanceGroup(config) {
 const group = document.createElement('div');
 group.className = 'settings-group-block';
 const themeVal = config.theme || 'cosmic';

 const fontVal = config.font || 'outfit';

 const listItemSizeVal =
 window.LibrarySizing
 ? window.LibrarySizing.getListSize(
 config
 )
 : 45;

 const gridItemSizeVal =
 window.LibrarySizing
 ? window.LibrarySizing.getGridSize(
 config
 )
 : 240;

 const getThemeLabel = (t) => {
 if (t === 'dark') return window.i18n?.t('theme_dark') || 'Classic Dark';
 if (t === 'warm') return window.i18n?.t('theme_warm') || 'Warm Ivory';
 if (t === 'light') return window.i18n?.t('theme_light') || 'Dawn Light';
 return window.i18n?.t('theme_cosmic') || 'Space Dark';
 };

 const fonts = window.FONT_CATALOG || {};
 const fontLabel = fonts[fontVal]?.name || 'Outfit (Space)';

 group.innerHTML = `
 <div class="settings-group-header">
 <span class="settings-group-title">
 <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M12 3c-4.97 0-9 4.03-9 9 0 2.12.74 4.07 1.97 5.61L4.35 19.4c-.39.39-.39 1.02 0 1.41.39.39 1.02.39 1.41 0l1.9-1.9C9.22 19.57 10.57 20 12 20c4.97 0 9-4.03 9-9s-4.03-9-9-9zm0 15c-3.31 0-6-2.69-6-6s2.69-6 6-6 6 2.69 6 6-2.69 6-6 6z"/></svg>
 <span data-i18n="set_appearance_title">APPEARANCE</span>
 </span>
 </div>
 <div class="settings-card">
 <div class="settings-row">
 <div class="settings-info">
 <span class="settings-label" data-i18n="set_theme">Theme</span>
 <span class="settings-desc" data-i18n="set_theme_desc">Choose color scheme for Orphira</span>
 </div>
 <div class="settings-control">
 <div class="custom-dropdown settings-dropdown" id="set-dropdown-theme">
 <div class="dropdown-selected">
 <span>${getThemeLabel(themeVal)}</span>
 <svg class="caret-icon" viewBox="0 0 24 24"><polygon points="5,8 19,8 12,16" fill="currentColor"/></svg>
 </div>
 <div class="dropdown-options">
 <div class="dropdown-option ${themeVal === 'cosmic' ? 'active' : ''}" data-value="cosmic">${window.i18n?.t('theme_cosmic') || 'Space Dark'}</div>
 <div class="dropdown-option ${themeVal === 'dark' ? 'active' : ''}" data-value="dark">${window.i18n?.t('theme_dark') || 'Classic Dark'}</div>
 <div class="dropdown-option ${themeVal === 'warm' ? 'active' : ''}" data-value="warm">${window.i18n?.t('theme_warm') || 'Warm Ivory'}</div>
 <div class="dropdown-option ${themeVal === 'light' ? 'active' : ''}" data-value="light">${window.i18n?.t('theme_light') || 'Dawn Light'}</div>
 </div>
 </div>
 </div>
 </div>
 <div class="settings-row">
 <div class="settings-info">
 <span class="settings-label" data-i18n="set_font">Font Family</span>
 <span class="settings-desc" data-i18n="set_font_desc">Select main typography font from Google Fonts</span>
 </div>
 <div class="settings-control">
 <div class="custom-dropdown settings-dropdown" id="set-dropdown-font">
 <div class="dropdown-selected">
 <span>${fontLabel}</span>
 <svg class="caret-icon" viewBox="0 0 24 24"><polygon points="5,8 19,8 12,16" fill="currentColor"/></svg>
 </div>
 <div class="dropdown-options">
 ${Object.keys(fonts).map(k => `
 <div class="dropdown-option ${fontVal === k ? 'active' : ''}" data-value="${k}">${fonts[k].name}</div>
 `).join('')}
 </div>
 </div>
 </div>
 </div>
 <div class="settings-row">
 <div class="settings-info">
 <span class="settings-label" data-i18n="set_library_list_size">List View Item Size</span>
 <span class="settings-desc" data-i18n="set_library_list_size_desc">Adjust tracks, albums, artists and folders together in list view</span>
 </div>
 <div class="settings-control settings-slider-wrapper">
 <input type="range" id="set-range-library-list-size" min="28" max="128" step="1" value="${listItemSizeVal}">
  <span class="settings-slider-val" id="val-library-list-size">${listItemSizeVal}px</span>
 </div>
 </div>
 <div class="settings-row">
 <div class="settings-info">
 <span class="settings-label" data-i18n="set_library_grid_size">Minimum Grid Card Size</span>
 <span class="settings-desc" data-i18n="set_library_grid_size_desc">Adjust the minimum width and density of album, artist and folder cards</span>
 </div>
 <div class="settings-control settings-slider-wrapper">
 <input type="range" id="set-range-library-grid-size" min="120" max="720" step="10" value="${gridItemSizeVal}">
  <span class="settings-slider-val" id="val-library-grid-size">${gridItemSizeVal}px</span>
 </div>
 </div>
 </div>
 `;

 setTimeout(() => {
 this._bindCustomDropdown(group, 'set-dropdown-theme', (val) => {
 window.state.config.theme = val;
 document.documentElement.setAttribute('data-theme', val);

 if (
 window.CoverColor &&
 typeof window.CoverColor.refreshThemeAwarePalettes === 'function'
 ) {
 window.CoverColor.refreshThemeAwarePalettes();
 }

 window.api.db.saveConfig(window.state.config);
 });

 this._bindCustomDropdown(group, 'set-dropdown-font', (val) => {
 window.state.config.font = val;
 if (window.applyFont) window.applyFont(val);
 window.api.db.saveConfig(window.state.config);
 });

 const listSizeSlider =
 group.querySelector(
 '#set-range-library-list-size'
 );

 const listSizeLabel =
 group.querySelector(
 '#val-library-list-size'
 );

 listSizeSlider?.addEventListener(
 'input',
 e => {
 if (!window.LibrarySizing) {
 return;
 }

 const value =
 window.LibrarySizing.applyListSize(
 e.target.value,
 {
 preserveScroll: true,
 renderTracklist: true
 }
 );

 window.state.config.libraryListItemSize =
 value;

 if (listSizeLabel) {
 listSizeLabel.textContent =
 `${value}px`;
 }
 }
 );

 listSizeSlider?.addEventListener(
 'change',
 () => {
 window.api.db.saveConfig(
 window.state.config
 );
 }
 );

 const gridSizeSlider =
 group.querySelector(
 '#set-range-library-grid-size'
 );

 const gridSizeLabel =
 group.querySelector(
 '#val-library-grid-size'
 );

 gridSizeSlider?.addEventListener(
 'input',
 e => {
 if (!window.LibrarySizing) {
 return;
 }

 const value =
 window.LibrarySizing.applyGridSize(
 e.target.value
 );

 window.state.config.libraryGridItemMinWidth =
 value;

 if (gridSizeLabel) {
 gridSizeLabel.textContent =
 `${value}px`;
 }
 }
 );

 gridSizeSlider?.addEventListener(
 'change',
 () => {
 window.api.db.saveConfig(
 window.state.config
 );
 }
 );

 }, 0);

 return group;
 }

  _buildAnimationsGroup(config) {
    const group = document.createElement('div');
    group.className = 'settings-group-block';
    const enabled = config.starsEnabled ?? true;
    const count = config.starsCount || 70;
    const speed = config.starsSpeed || 0.3;

    group.innerHTML = `
      <div class="settings-group-header">
        <span class="settings-group-title">
          <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M12 2L1 21h22L12 2zm0 3.99L19.53 19H4.47L12 5.99z"/></svg>
          <span data-i18n="set_stars_title">BACKGROUND ANIMATIONS</span>
        </span>
      </div>
      <div class="settings-card">
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="set_stars_enable">Enable Stars Particle Layer</span>
            <span class="settings-desc" data-i18n="set_stars_enable_desc">Interactive space dust and floating stars background</span>
          </div>
          <div class="settings-control">
            <label class="toggle-switch">
              <input type="checkbox" id="set-check-stars" ${enabled ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="set_stars_count">Stars Density</span>
            <span class="settings-desc" data-i18n="set_stars_count_desc">Adjust total number of particle stars</span>
          </div>
          <div class="settings-control settings-slider-wrapper">
            <input type="range" id="set-range-star-count" min="10" max="200" value="${count}">
            <span class="settings-slider-val" id="val-star-count">${count}</span>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="set_stars_speed">Stars Movement Speed</span>
            <span class="settings-desc" data-i18n="set_stars_speed_desc">Velocity of cosmic dust particles</span>
          </div>
          <div class="settings-control settings-slider-wrapper">
            <input type="range" id="set-range-star-speed" min="0.1" max="2.0" step="0.1" value="${speed}">
            <span class="settings-slider-val" id="val-star-speed">${speed}x</span>
          </div>
        </div>
      </div>
    `;

    setTimeout(() => {
      group.querySelector('#set-check-stars')?.addEventListener('change', (e) => {
        window.state.config.starsEnabled = e.target.checked;
        window.api.db.saveConfig(window.state.config);
        if (typeof window.createStars === 'function') window.createStars();
      });
      group.querySelector('#set-range-star-count')?.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        window.state.config.starsCount = val;
        group.querySelector('#val-star-count').textContent = val;
        window.api.db.saveConfig(window.state.config);
        if (typeof window.createStars === 'function') window.createStars();
      });
      group.querySelector('#set-range-star-speed')?.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        window.state.config.starsSpeed = val;
        group.querySelector('#val-star-speed').textContent = `${val}x`;
        window.api.db.saveConfig(window.state.config);
        if (typeof window.createStars === 'function') window.createStars();
      });
    }, 0);

    return group;
  }

  _buildLibraryGroup(config) {
    const group = document.createElement('div');
    group.className = 'settings-group-block';
    const paths = config.libraryPaths || [];

 const dataPathText =
 window.i18n?.t('set_data_path_loading') ||
 'Loading...';

    let foldersHtml = '';

    if (paths.length === 0) {
      foldersHtml = `<div style="font-size:12px; opacity:0.5;" data-i18n="no_folders_added">No music folders connected yet</div>`;
    } else {

      const removeBtnText = window.i18n?.t('btn_remove') || 'Remove';
      foldersHtml = paths.map(p => `
        <div class="connected-folder-item">
          <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1; margin-right:10px;" title="${p}">${p}</span>
          <button class="remove-folder-btn" data-folder="${window.escapeHTML(p)}">
            <svg class="icon icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:14px; height:14px;"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            <span data-i18n="btn_remove">${removeBtnText}</span>
          </button>
        </div>
      `).join('');
    }

    group.innerHTML = `
      <div class="settings-group-header">
        <span class="settings-group-title">
          <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M20 6h-8l-2-2H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm0 12H4V8h16v10z"/></svg>
          <span data-i18n="set_library_title">CONNECTED MUSIC FOLDERS</span>
        </span>
      </div>
      <div class="settings-card">
        <div class="settings-row" style="align-items: flex-start; flex-direction: column; gap: 10px;">
          <div class="settings-info">
            <span class="settings-label" data-i18n="connected_folders_title">Connected Music Folders</span>
            <span class="settings-desc" data-i18n="connected_folders_desc">Player automatically scans these directories on PC</span>
          </div>
          <div style="width: 100%; margin-top: 4px;">
            ${foldersHtml}
          </div>
          <div class="settings-control" style="margin-top: 6px;">
            <button class="custom-btn" id="set-btn-add-folder" data-i18n="btn_add_folder">Add Folder</button>
            <button class="custom-btn danger-btn" id="set-btn-clear-cache" data-i18n="btn_clear_cache">Clear Saved Data</button>
 </div>
 </div>
 <div class="settings-row">
 <div class="settings-info">
 <span class="settings-label" data-i18n="set_data_folder">Orphira Data Folder</span>
 <span class="settings-desc" data-i18n="set_data_folder_desc">Configuration, library database, downloaded covers and other local application data</span>
 </div>
 <div class="settings-control">
 <button class="custom-btn" id="set-btn-open-data-folder" title="${window.escapeHTML(dataPathText)}">${window.escapeHTML(dataPathText)}</button>
 </div>
 </div>
 </div>
 `;

 setTimeout(() => {
 const dataFolderButton =
 group.querySelector(
  '#set-btn-open-data-folder'
 );

 if (dataFolderButton) {
  window.api?.app
   ?.getUserDataPath()
   .then(userDataPath => {
    if (
     !userDataPath ||
     !group.isConnected
    ) {
     return;
    }

    dataFolderButton.textContent =
     userDataPath;
    dataFolderButton.title =
     userDataPath;
   })
   .catch(() => {});

  dataFolderButton.addEventListener(
   'click',
   () => {
    window.api?.app
     ?.openUserDataFolder();
   }
  );
 }

 group.querySelectorAll('.remove-folder-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const folder = e.currentTarget.dataset.folder;
          if (window.Modals && typeof window.Modals.removeConnectedFolder === 'function') {
            window.Modals.removeConnectedFolder(folder);
            this.renderCategory(this.currentCat);
          }
        });
      });
      group.querySelector('#set-btn-add-folder')?.addEventListener('click', async () => {
        const folderPath = await window.api.os.selectFolder();
        if (folderPath) {
          if (window.DragDrop) window.DragDrop.saveImportedPathsToConfig([folderPath]);
          window.api.scanner.start([folderPath]);
          this.renderCategory(this.currentCat);
        }
      });
      group.querySelector('#set-btn-clear-cache')?.addEventListener('click', () => {
        const modal = document.getElementById('clear-cache-modal');
        if (modal) modal.classList.remove('hidden');
      });
    }, 0);

    return group;
  }

 _buildToolsGroup(config) {
 const group = document.createElement('div');
 group.className = 'settings-group-block';
 const userAcoustidKey = config.acoustidKey || '';
 const placeholderText =
 window.i18n?.t(
 'acoustid_key_placeholder'
 ) ||
 'Your AcoustID API Key';
  group.innerHTML = `
 <div class="settings-group-header">
 <span class="settings-group-title">
 <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.4-2.4c.4-.4.4-1 0-1.3z"/></svg>
 <span data-i18n="set_tools_title">UTILITIES & BATCH TOOLS</span>
 </span>
 </div>
 <div class="settings-card">
 <div class="settings-row">
 <div class="settings-info">
 <span class="settings-label" data-i18n="batch_tools_title">Auto Downloads & Metadata</span>
 <span class="settings-desc" data-i18n="batch_covers_desc">Batch download HD album covers and fill track metadata</span>
 </div>
 <div class="settings-control">
 <button class="custom-btn" id="set-btn-covers" data-i18n="btn_download_covers">Download HD Covers</button>
 <button class="custom-btn" id="set-btn-meta" data-i18n="btn_enrich_meta">Fill Metadata</button>
 </div>
 </div>
 <div class="settings-row">
 <div class="settings-info">
 <span class="settings-label" data-i18n="set_acoustid_key">AcoustID API Key</span>
 <span class="settings-desc" data-i18n="set_acoustid_key_desc">Your personal AcoustID API key for acoustic track recognition. Recognition is disabled until you provide your own key.</span>
  </div>
 <div class="settings-control" style="display: flex; align-items: center; gap: 8px;">
 <input type="text" class="plugin-setting-input" id="set-input-acoustid-key" value="${window.escapeHTML(userAcoustidKey)}" placeholder="${window.escapeHTML(placeholderText)}" style="min-width: 190px;">
 <button class="btn-icon" id="btn-acoustid-info-icon" style="width: 32px; height: 32px; border-radius: 50%; border: 1px solid var(--glass-border); background: var(--glass-bg); color: var(--accent-pink); font-weight: 800; font-size: 13px; cursor: pointer; display: flex; align-items: center; justify-content: center;" title="How to get a key">!</button>
 </div>
 </div>

 
 </div>
 `;
 setTimeout(() => {
 group.querySelector('#set-btn-covers')?.addEventListener('click', () => {
 if (window.Modals?.openBatchModal) window.Modals.openBatchModal('covers', null);
 });
 group.querySelector('#set-btn-meta')?.addEventListener('click', () => {
 if (window.Modals?.openBatchModal) window.Modals.openBatchModal('metadata', null);
 });
 group.querySelector('#btn-acoustid-info-icon')?.addEventListener('click', () => {
 const modal = document.getElementById('acoustid-info-modal');
 if (modal) modal.classList.remove('hidden');
 });
 group.querySelector('#set-input-acoustid-key')?.addEventListener('change', (e) => {
 const val = e.target.value.trim();
 window.state.config.acoustidKey = val;
 window.api.db.saveConfig(window.state.config);
 if (window.Toast) window.Toast.info('AcoustID Key updated');
 });
 }, 0);
 return group;
 }

  _buildKaraokeGroup(config) {
    const group =
      document.createElement('div');
    group.className =
      'settings-group-block';
    const delay =
      config.karaokeScrollDelay || 4;
    const fontSize =
      config.karaokeFontSize || 28;
    const preset =
      config.karaokePreset ||
      'medium';
    const onlineLyricsEnabled =
      config.onlineLyricsEnabled === true;
    const fullscreenPlayerTheme =
      config.fullscreenPlayerTheme ||
      'classic';
    const getPresetLabel =
      p => {
        if (p === 'weak') {
          return (
            window.i18n?.t('preset_weak') ||
            'Weak'
          );
        }
        if (p === 'strong') {
          return (
            window.i18n?.t('preset_strong') ||
            'Strong'
          );
        }
        return (
          window.i18n?.t('preset_medium') ||
          'Medium'
        );
      };
    group.innerHTML = `
      <div class="settings-group-header">
        <span class="settings-group-title">
          <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/></svg>
          <span data-i18n="set_karaoke_title">FULLSCREEN PLAYER</span>
        </span>
      </div>
      <div class="settings-card">
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="set_fullscreen_player_theme">Fullscreen Player Theme</span>
            <span class="settings-desc" data-i18n="set_fullscreen_player_theme_desc">Choose the layout used by the fullscreen player overlay</span>
          </div>
          <div class="settings-control">
            <div class="custom-dropdown settings-dropdown" id="set-dropdown-fullscreen-player-theme">
              <div class="dropdown-selected">
                <span>${fullscreenPlayerTheme === 'reference'
                  ? (window.i18n?.t('player_theme_reference') || 'Reference')
                  : (window.i18n?.t('player_theme_classic') || 'Classic')}</span>
                <svg class="caret-icon" viewBox="0 0 24 24"><polygon points="5,8 19,8 12,16" fill="currentColor"/></svg>
              </div>
              <div class="dropdown-options">
                <div class="dropdown-option ${fullscreenPlayerTheme === 'classic' ? 'active' : ''}" data-value="classic" data-i18n="player_theme_classic">${window.i18n?.t('player_theme_classic') || 'Classic'}</div>
                <div class="dropdown-option ${fullscreenPlayerTheme === 'reference' ? 'active' : ''}" data-value="reference" data-i18n="player_theme_reference">${window.i18n?.t('player_theme_reference') || 'Reference'}</div>
              </div>
            </div>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="set_online_lyrics">Online Lyrics (LRCLIB)</span>
            <span class="settings-desc" data-i18n="set_online_lyrics_desc">Allow runtime online lyrics lookup.</span>
          </div>
          <div class="settings-control">
            <label class="toggle-switch">
              <input type="checkbox" id="set-check-online-lyrics" ${onlineLyricsEnabled ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="set_karaoke_delay">Return to Active Line Delay</span>
            <span class="settings-desc" data-i18n="set_karaoke_delay_desc">Seconds before auto-scrolling back to active lyric after manual scroll</span>
          </div>
          <div class="settings-control settings-slider-wrapper">
            <input type="range" id="set-range-karaoke-delay" min="1" max="10" step="1" value="${delay}">
            <span class="settings-slider-val" id="val-karaoke-delay">${delay}s</span>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="set_karaoke_font">Lyrics Font Size</span>
            <span class="settings-desc" data-i18n="set_karaoke_font_desc">Text size in fullscreen karaoke player</span>
          </div>
          <div class="settings-control settings-slider-wrapper">
            <input type="range" id="set-range-karaoke-font" min="20" max="64" step="1" value="${fontSize}">
            <span class="settings-slider-val" id="val-karaoke-font">${fontSize}px</span>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="set_karaoke_preset">Visual Effects Preset</span>
            <span class="settings-desc" data-i18n="set_karaoke_preset_desc">Blur mask strength, line scale curve and active glow intensity</span>
          </div>
          <div class="settings-control">
            <div class="custom-dropdown settings-dropdown" id="set-dropdown-karaoke-preset">
              <div class="dropdown-selected">
                <span>${getPresetLabel(preset)}</span>
                <svg class="caret-icon" viewBox="0 0 24 24"><polygon points="5,8 19,8 12,16" fill="currentColor"/></svg>
              </div>
              <div class="dropdown-options">
                <div class="dropdown-option ${preset === 'weak' ? 'active' : ''}" data-value="weak">${window.i18n?.t('preset_weak') || 'Weak'}</div>
                <div class="dropdown-option ${preset === 'medium' ? 'active' : ''}" data-value="medium">${window.i18n?.t('preset_medium') || 'Medium'}</div>
                <div class="dropdown-option ${preset === 'strong' ? 'active' : ''}" data-value="strong">${window.i18n?.t('preset_strong') || 'Strong'}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    setTimeout(() => {
      this._bindCustomDropdown(
        group,
        'set-dropdown-fullscreen-player-theme',
        (val) => {
          window.state.config.fullscreenPlayerTheme = val;
          if (window.ReferenceFullscreenPlayerTheme) {
            window.ReferenceFullscreenPlayerTheme.setTheme(val);
          }
          window.api.db.saveConfig(window.state.config);
        }
      );
      group
        .querySelector(
          '#set-check-online-lyrics'
        )
        ?.addEventListener(
          'change',
          e => {
            window.state.config
              .onlineLyricsEnabled =
              e.target.checked;
            window.api.db.saveConfig(
              window.state.config
            );
          }
        );
      group
        .querySelector(
          '#set-range-karaoke-delay'
        )
        ?.addEventListener(
          'input',
          e => {
            const value =
              parseInt(
                e.target.value,
                10
              );
            window.state.config
              .karaokeScrollDelay =
              value;
            group
              .querySelector(
                '#val-karaoke-delay'
              )
              .textContent =
              `${value}s`;
            window.api.db.saveConfig(
              window.state.config
            );
          }
        );
      group
        .querySelector(
          '#set-range-karaoke-font'
        )
        ?.addEventListener(
          'input',
          e => {
            const value =
              parseInt(
                e.target.value,
                10
              );
            window.state.config
              .karaokeFontSize =
              value;
            group
              .querySelector(
                '#val-karaoke-font'
              )
              .textContent =
              `${value}px`;
            const fullscreenLyrics =
              document.getElementById(
                'fs-lyrics-content'
              );
            if (fullscreenLyrics) {
              fullscreenLyrics.style
                .setProperty(
                  '--karaoke-font-size',
                  `${value}px`
                );
            }
            window.api.db.saveConfig(
              window.state.config
            );
            if (
              window.FullscreenPlayer?.isOpen
            ) {
              window.FullscreenPlayer
                .syncHighlight(
                  window.AudioEngine
                    ?.audioElement
                    ?.currentTime || 0,
                  true
                );
            }
          }
        );
      this._bindCustomDropdown(
        group,
        'set-dropdown-karaoke-preset',
        value => {
          window.state.config
            .karaokePreset =
            value;
          window.api.db.saveConfig(
            window.state.config
          );
          if (
            window.FullscreenPlayer?.isOpen
          ) {
            window.FullscreenPlayer
              .syncHighlight(
                window.AudioEngine
                  ?.audioElement
                  ?.currentTime || 0,
                true
              );
          }
        }
      );
    }, 0);
    return group;
  }

 _buildStatsGroup() {
   const group = document.createElement('div');
   group.className = 'settings-group-block';
   const listeningPanel = document.createElement('div');
   listeningPanel.className = 'settings-listening-statistics-wrap';
   group.appendChild(listeningPanel);
   window.ListeningStatistics?.renderSettings(listeningPanel);
   return group;
 }

 _buildLastFmGroup() {
  const group = document.createElement('div');
  group.className = 'settings-group-block lastfm-settings';
  const t = (key, fallback = '') => {
    const value = window.i18n?.t?.(key);
    return value && value !== key ? value : (fallback || key);
  };
  group.innerHTML = `
    <div class="settings-group-header"><span class="settings-group-title">${t('lastfm_section_title', 'LAST.FM INTEGRATION')}</span></div>
    <div class="settings-card lastfm-card">
      <div class="lastfm-intro">
        <div class="lastfm-brand-mark" aria-hidden="true"><span>last</span><b>.fm</b></div>
        <div class="lastfm-intro-copy"><strong>${t('lastfm_intro_title', 'Connect your listening history')}</strong><p>${t('lastfm_intro_desc', 'Scrobble tracks, show Now Playing, fetch artist biographies and discover similar music from your local library.')}</p></div>
      </div>
      <section class="lastfm-credentials" aria-label="${t('lastfm_credentials_title', 'API credentials')}">
        <label class="lastfm-field" for="lastfm-api-key">
          <span class="settings-label">${t('lastfm_api_key_label', 'API key')}</span>
          <small>${t('lastfm_api_key_desc', 'Use your own Last.fm API key.')}</small>
          <input id="lastfm-api-key" class="settings-text-input" type="text" autocomplete="off" placeholder="${t('lastfm_api_key_placeholder', 'API key')}" aria-label="${t('lastfm_api_key_label', 'API key')}">
        </label>
        <label class="lastfm-field" for="lastfm-api-secret">
          <span class="settings-label">${t('lastfm_api_secret_label', 'API secret')}</span>
          <small>${t('lastfm_api_secret_desc', 'Stored encrypted by the operating system; never exposed back to the interface.')}</small>
          <input id="lastfm-api-secret" class="settings-text-input" type="password" autocomplete="new-password" placeholder="${t('lastfm_api_secret_placeholder', 'API secret')}" aria-label="${t('lastfm_api_secret_label', 'API secret')}">
        </label>
      </section>
      <div class="lastfm-actions">
        <button class="custom-btn" id="lastfm-connect">${t('lastfm_connect', 'Connect with Last.fm')}</button>
        <button class="custom-btn" id="lastfm-finish" disabled>${t('lastfm_finish', 'Finish authorization')}</button>
        <button class="custom-btn danger-btn" id="lastfm-disconnect" disabled>${t('lastfm_disconnect', 'Disconnect')}</button>
        <a class="lastfm-docs-link" id="lastfm-open-developer" href="https://www.last.fm/api" target="_blank" rel="noopener noreferrer">${t('lastfm_open_api', 'Last.fm API documentation')} ↗</a>
      </div>
      <div class="lastfm-status-row"><span class="lastfm-status-dot" aria-hidden="true"></span><div class="lastfm-status" id="lastfm-status" role="status" aria-live="polite">${t('lastfm_checking', 'Checking connection…')}</div></div>
      <section class="lastfm-sync-card">
        <div class="lastfm-sync-copy"><strong>${t('lastfm_sync_label', 'Last.fm sync')}</strong><span>${t('lastfm_sync_desc', 'Send eligible tracks to your profile and update Now Playing. Failed scrobbles are queued locally and retried when online.')}</span></div>
        <label class="toggle-switch lastfm-sync-toggle"><input type="checkbox" id="lastfm-enabled" checked><span class="toggle-slider"></span></label>
      </section>
      <div class="lastfm-queue-status" id="lastfm-queue-status" aria-live="polite">${t('lastfm_pending', 'Pending scrobbles: {count}').replace('{count}', '0')}</div>
      <div class="lastfm-note">${t('lastfm_smart_radio_note', 'Smart Radio uses Last.fm similarity metadata to create a playback deck from tracks already in your local library. Last.fm does not provide the audio streams.')}</div>
    </div>`;
  const statusEl = group.querySelector('#lastfm-status');
  const queueStatusEl = group.querySelector('#lastfm-queue-status');
  const connectBtn = group.querySelector('#lastfm-connect');
  const finishBtn = group.querySelector('#lastfm-finish');
  const disconnectBtn = group.querySelector('#lastfm-disconnect');
  const enabledToggle = group.querySelector('#lastfm-enabled');
  const renderStatus = async () => {
    try {
      const status = await window.api.lastfm.status();
      const statusRow = statusEl.closest('.lastfm-status-row');
      if (statusRow) {
        statusRow.classList.toggle('is-connected', Boolean(status.connected));
        statusRow.classList.toggle('has-credentials', Boolean(status.hasApiKey && !status.connected));
        statusRow.dataset.state = status.connected ? 'connected' : status.hasApiKey ? 'pending' : 'disconnected';
      }
      statusEl.textContent = status.connected
        ? t('lastfm_connected_as', 'Connected as {username}').replace('{username}', status.username || '')
        : (status.hasApiKey ? t('lastfm_credentials_saved', 'API credentials saved. Authorization is not complete.') : t('lastfm_not_connected', 'Not connected'));
      if (queueStatusEl) queueStatusEl.textContent = t('lastfm_pending', 'Pending scrobbles: {count}').replace('{count}', String(Number(status.pendingScrobbles) || 0));
      enabledToggle.checked = status.enabled !== false;
      enabledToggle.disabled = status.canStoreSettings === false;
      disconnectBtn.disabled = !status.hasApiKey;
      finishBtn.disabled = !status.pendingAuthorization;
      connectBtn.textContent = status.connected ? t('lastfm_reconnect', 'Reconnect account') : t('lastfm_connect', 'Connect with Last.fm');
    } catch (error) { statusEl.textContent = error.message || t('lastfm_unavailable', 'Last.fm is unavailable'); }
  };
  connectBtn.addEventListener('click', async () => {
    const apiKey = group.querySelector('#lastfm-api-key').value.trim();
    const apiSecret = group.querySelector('#lastfm-api-secret').value.trim();
    if (!apiKey || !apiSecret) { statusEl.textContent = t('lastfm_enter_credentials', 'Enter both API credentials first.'); return; }
    connectBtn.disabled = true;
    try { const result = await window.api.lastfm.beginAuth({ apiKey, apiSecret }); statusEl.textContent = result.message; finishBtn.disabled = false; }
    catch (error) { statusEl.textContent = error.message || t('lastfm_could_not_start', 'Could not start Last.fm authorization.'); }
    finally { connectBtn.disabled = false; await renderStatus(); }
  });
  finishBtn.addEventListener('click', async () => {
    finishBtn.disabled = true;
    try { const status = await window.api.lastfm.completeAuth(); statusEl.textContent = t('lastfm_connected_as', 'Connected as {username}').replace('{username}', status.username || ''); await renderStatus(); window.api.lastfm.retryPending().catch(() => {}); }
    catch (error) { statusEl.textContent = error.message || t('lastfm_auth_failed', 'Authorization could not be completed. Start again if the token expired.'); }
    finally { await renderStatus(); }
  });
  enabledToggle.addEventListener('change', async () => {
    const requestedValue = Boolean(enabledToggle.checked);
    enabledToggle.disabled = true;
    try {
      const status = await window.api.lastfm.setEnabled(requestedValue);
      enabledToggle.checked = status.enabled !== false;
      if (status.enabled && status.connected) {
        const state = window.state;
        const track = state?.library?.find(item => item.id === state.currentTrackId)
          || state?.playbackList?.find(item => item.id === state.currentTrackId)
          || state?.queue?.find(item => item.id === state.currentTrackId);
        if (track) window.LastFmIntegration?.onTrackStart?.(track);
        window.api.lastfm.retryPending().catch(() => {});
      }
    } catch (error) {
      enabledToggle.checked = !requestedValue;
      statusEl.textContent = error.message || t('lastfm_unavailable', 'Last.fm is unavailable');
    } finally {
      await renderStatus();
    }
  });
  disconnectBtn.addEventListener('click', async () => {
    try { await window.api.lastfm.disconnect(); await renderStatus(); statusEl.textContent = t('lastfm_disconnected', 'Disconnected. Encrypted credentials removed.'); }
    catch (error) { statusEl.textContent = error.message; }
  });
  group.querySelector('#lastfm-open-developer').addEventListener('click', event => { event.preventDefault(); window.api.os.openExternal('https://www.last.fm/api'); });
  renderStatus();
  return group;
 }

 _buildHotkeysGroup() {
   const group = document.createElement('div');
   group.className = 'settings-group-block hotkeys-settings-group';
   const t = (key, fallback) => window.i18n?.t?.(key) || fallback;
   const actions = window.Hotkeys?.getActionDefinitions?.() || [];
   const rows = actions.map(action => `
     <div class="settings-row hotkey-setting-row">
       <div class="settings-info">
         <span class="settings-label">${window.escapeHTML(t(action.labelKey, action.label))}</span>
         <span class="settings-desc">${window.escapeHTML(t(action.descriptionKey, action.description || ''))}</span>
       </div>
       <button type="button" class="hotkey-capture-btn" data-hotkey-capture="${window.escapeHTML(action.id)}">
         <span data-hotkey-value="${window.escapeHTML(action.id)}">${window.escapeHTML(window.Hotkeys?.formatBinding?.(action.id) || '—')}</span>
         <small>${window.escapeHTML(t('hotkeys_change', 'Change'))}</small>
       </button>
     </div>`).join('');
   group.innerHTML = `
     <div class="settings-group-header"><span class="settings-group-title">${window.escapeHTML(t('set_hotkeys', 'Keyboard shortcuts'))}</span></div>
     <div class="settings-card hotkeys-settings-card">
       <div class="settings-row"><div class="settings-info"><span class="settings-label">${window.escapeHTML(t('hotkeys_intro', 'Control ORPHIRA from the keyboard'))}</span><span class="settings-desc">${window.escapeHTML(t('hotkeys_intro_desc', 'Select a shortcut and press the key combination you want to use.'))}</span></div><button type="button" class="custom-btn" data-hotkeys-reset>${window.escapeHTML(t('hotkeys_reset', 'Restore defaults'))}</button></div>
       ${rows}
     </div>`;
   return group;
 }

 _buildAboutGroup() {
 const group = document.createElement('div');
 group.className = 'settings-group-block';
 const aboutTitle =
 window.i18n?.t('set_about') ||
 'About';
 const appName =
      window.state?.appIdentity?.name ||
      'Orphira';
 const currentVersion =
 window.state?.appVersion ||
 window.state?.appIdentity?.version ||
 '';
    const rawTemplate =
      window.i18n?.t('about_version') ||
      'Version {version} (Web Audio API Engine)';
    const formattedVersionText =
      rawTemplate.replace(
        '{version}',
        currentVersion
      );
    const copyrightText =
      window.state?.appIdentity?.copyright ||
      'Copyright (c) 2026 Olivia Løvgreen';
    const contactEmail =
      window.state?.appIdentity?.contactEmail ||
      'orphiraplayer@gmail.com';
    const projectUrl =
      window.state?.appIdentity?.projectUrl ||
      'https://github.com/Oliviqo/orphira';
    const onlineTitle =
      window.i18n?.t(
        'about_online_services_title'
      ) ||
      'Online Services';
    const onlineDescription =
      window.i18n?.t(
        'about_online_services_desc'
      ) ||
 'Orphira uses external online services for optional metadata, acoustic identification and runtime lyrics.';
     const musicBrainzText =
      window.i18n?.t(
        'about_musicbrainz'
      ) ||
      'MusicBrainz — track metadata';
    const acoustIdText =
      window.i18n?.t(
        'about_acoustid'
      ) ||
      'AcoustID — acoustic identification';
    const caaText =
      window.i18n?.t(
        'about_caa'
      ) ||
      'Cover Art Archive — album artwork';
    const lrclibText =
      window.i18n?.t(
        'about_lrclib'
      ) ||
      'LRCLIB — runtime lyrics (no disk cache)';
    const lastFmText = window.i18n?.t('about_lastfm') || 'Last.fm — optional scrobbling and Now Playing';
    const lastFmDescription = window.i18n?.t('about_lastfm_desc') || 'Optional account connection for scrobbling and listening status. VOIDWAVE works independently without Last.fm.';
 group.innerHTML = `
 <div class="settings-group-header">
 <span class="settings-group-title">
 <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M11 17h2v-6h-2v6zm1-15C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1z"/></svg>
 <span data-i18n="set_about">${window.escapeHTML(aboutTitle)}</span>
 </span>
 </div>
 <div class="about-placeholder-card">
        <div class="about-logo-title">${window.escapeHTML(appName.toUpperCase())}</div>
        <div style="font-size: 12px; opacity: 0.7;">${window.escapeHTML(formattedVersionText)}</div>
        <div style="font-size: 11px; opacity: 0.5; margin-top: 6px;">${window.escapeHTML(copyrightText)}</div>
        <div style="font-size: 11px; opacity: 0.6; margin-top: 2px;">${window.escapeHTML(contactEmail)}</div>
        <div style="font-size: 11px; margin-top: 4px;"><a href="${window.escapeHTML(projectUrl)}" style="color: var(--accent-pink); text-decoration: none;">${window.escapeHTML(projectUrl)}</a></div>
      </div>
      <div class="settings-group-header">
        <span class="settings-group-title">
          <span data-i18n="about_online_services_title">${window.escapeHTML(onlineTitle)}</span>
        </span>
      </div>
      <div class="settings-card">
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="about_online_services_title">${window.escapeHTML(onlineTitle)}</span>
            <span class="settings-desc" data-i18n="about_online_services_desc">${window.escapeHTML(onlineDescription)}</span>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="about_musicbrainz">${window.escapeHTML(musicBrainzText)}</span>
            <span class="settings-desc">musicbrainz.org</span>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="about_acoustid">${window.escapeHTML(acoustIdText)}</span>
            <span class="settings-desc">acoustid.org</span>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="about_caa">${window.escapeHTML(caaText)}</span>
            <span class="settings-desc">coverartarchive.org</span>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="about_lrclib">${window.escapeHTML(lrclibText)}</span>
            <span class="settings-desc">lrclib.net</span>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-info">
            <span class="settings-label" data-i18n="about_lastfm">${window.escapeHTML(lastFmText)}</span>
            <span class="settings-desc" data-i18n="about_lastfm_desc">${window.escapeHTML(lastFmDescription)}</span>
          </div>
        </div>
      </div>
    `;
    return group;
  }

  filterSettings(rawQuery) {
    const q = rawQuery ? rawQuery.trim().toLowerCase() : '';
    if (!q) {
      this.renderCategory(this.lastManualCat || this.currentCat || 'app', { persist: false });
      return;
    }
    if (this.currentCat !== 'all') {
      this.renderCategory('all', { persist: false });
    }
    const container = document.getElementById('settings-view-container');
    if (!container) return;

    const convertedQ = window.convertKeyboardLayout ? window.convertKeyboardLayout(q).toLowerCase() : '';
    const phoneticQ = window.phoneticTranslit ? window.phoneticTranslit(q) : '';
    const groupBlocks = container.querySelectorAll('.settings-group-block');
    let hasAnyMatches = false;

    groupBlocks.forEach(group => {
      const rows = group.querySelectorAll('.settings-row');
      let groupMatches = false;

      rows.forEach(row => {
        const labelText = row.querySelector('.settings-label')?.textContent || '';
        const descText = row.querySelector('.settings-desc')?.textContent || '';
        const controlsText = Array.from(row.querySelectorAll('.dropdown-option, button, span'))
          .map(el => el.textContent)
          .join(' ');

        const combinedText = `${labelText} ${descText} ${controlsText}`.toLowerCase();
        const matchDirect = combinedText.includes(q);
        const matchConv = convertedQ && convertedQ !== q && combinedText.includes(convertedQ);
        const matchPhonetic = phoneticQ && phoneticQ !== q && combinedText.includes(phoneticQ);
        const fuzzyDirect = window.fuzzyMatch ? window.fuzzyMatch(combinedText, q).match : false;
        const fuzzyConv = convertedQ && window.fuzzyMatch ? window.fuzzyMatch(combinedText, convertedQ).match : false;

        if (matchDirect || matchConv || matchPhonetic || fuzzyDirect || fuzzyConv) {
          row.style.display = 'flex';
          groupMatches = true;
        } else {
          row.style.display = 'none';
        }
      });

      if (groupMatches) {
        group.style.display = 'flex';
        hasAnyMatches = true;
      } else {
        group.style.display = 'none';
      }
    });

    let noResultEl = container.querySelector('.settings-no-results');
    if (!hasAnyMatches) {
      if (!noResultEl) {
        noResultEl = document.createElement('div');
        noResultEl.className = 'settings-no-results';
        noResultEl.style.cssText = 'text-align:center; opacity:0.5; padding:40px; font-size:13px;';
        container.appendChild(noResultEl);
      }
      noResultEl.textContent = `No settings found for "${q}"`;
      noResultEl.style.display = 'block';
 } else if (noResultEl) {
 noResultEl.style.display = 'none';
 }

 if (
 window.SettingsEnhancements
 ) {
 window.SettingsEnhancements
 .notifyFilterChanged();
 }
 }
}
window.SettingsView = new SettingsViewManager();