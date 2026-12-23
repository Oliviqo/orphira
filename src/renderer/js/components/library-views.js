/**
 * COSMIC PLAYER - LIBRARY VIEWS ENGINE (TRACKS, ALBUMS, ARTISTS, FOLDERS)
 * Модуль управления видами библиотеки, сортировкой и сеткой обложек
 */
class LibraryViewsManager {
 constructor() {
 this.currentView = 'tracks';
 this.sortConfig = {
 tracks: { field: 'addedAt', order: 'asc' },
 albums: { field: 'title', order: 'asc' },
 artists: { field: 'name', order: 'asc' },
 folders: { field: 'name', order: 'asc' }
 };
 this.viewModes = {
 albums: 'grid',
 artists: 'grid',
 folders: 'grid'
 };
 // Каждый основной экран библиотеки хранит собственную позицию прокрутки.
 this.scrollPositions = {
 tracks: 0,
 albums: 0,
 artists: 0,
 folders: 0
 };
 this.sortTimer = null;
 this.gracePeriod = 350;
 this.folderPathStack = [];
 this.scrollTopButton = null;
 this.scrollTopUpdateFrame = 0;
 this.scrollTopMutationObserver = null;
 }

 init() {
 const savedModes =
 window.state?.config?.libraryViewModes;

 if (
 savedModes &&
 typeof savedModes === 'object' &&
 !Array.isArray(savedModes)
 ) {
 ['albums', 'artists', 'folders']
 .forEach(view => {
 const savedMode =
 savedModes[view];

 if (
 savedMode === 'grid' ||
 savedMode === 'list'
 ) {
 this.viewModes[view] =
 savedMode;
 }
 });
 }

 const tabs =
 document.querySelectorAll(
 '.library-tab'
 );
 tabs.forEach(tab => {
 tab.addEventListener(
 'click',
 () => {
 const view =
 tab.dataset.view ||
 'tracks';

 if (
 view === this.currentView
 ) {
 return;
 }

 if (
 window.LibraryViewTransitions
 ) {
 window.LibraryViewTransitions.switch(
 view,
 () => {
 this.switchView(
 view,
 null
 );
 }
 );
 return;
 }

 this.switchView(
 view,
 null
 );
 }
 );
 });

 this._bindLayoutControl();
 this._bindSortControls();
 this._syncLayoutControl();
 this._bindScrollToTop();
 }

 _bindScrollToTop() {
   const button = document.getElementById('btn-library-scroll-top');
   if (!button) return;
   this.scrollTopButton = button;

   const viewport = document.getElementById('drop-zone');
   const scheduleUpdate = () => this._queueScrollTopUpdate();

   // Scroll events do not bubble normally; capture them at the viewport so
   // this works for track rows, album/artist grids, folders and list mode.
   viewport?.addEventListener('scroll', event => {
     const container = this._getScrollContainer(this.currentView);
     if (!container) return;
     if (event.target === container || container.contains(event.target)) {
       this._updateScrollToTop();
     }
   }, { capture: true, passive: true });

   button.addEventListener('click', () => {
     const container = this._getScrollContainer(this.currentView);
     if (!container) return;
     if (typeof container.scrollTo === 'function') {
       container.scrollTo({ top: 0, behavior: 'smooth' });
     } else {
       container.scrollTop = 0;
     }
     if (Object.prototype.hasOwnProperty.call(this.scrollPositions, this.currentView)) {
       this.scrollPositions[this.currentView] = 0;
     }
     this._queueScrollTopUpdate();
   });

   window.addEventListener('resize', scheduleUpdate, { passive: true });
   if (typeof MutationObserver === 'function') {
     this.scrollTopMutationObserver = new MutationObserver(scheduleUpdate);
     ['tracklist-view', 'library-grid-view', 'main-header-bar', 'settings-view-container', 'sidebar-music-view'].forEach(id => {
       const node = document.getElementById(id);
       if (node) this.scrollTopMutationObserver.observe(node, {
         childList: true,
         subtree: ['tracklist-view', 'library-grid-view', 'sidebar-music-view'].includes(id),
         attributes: true,
         attributeFilter: ['class', 'style']
       });
     });
   }
   this._updateScrollToTop();
 }

 _queueScrollTopUpdate() {
   if (this.scrollTopUpdateFrame) return;
   this.scrollTopUpdateFrame = requestAnimationFrame(() => {
     this.scrollTopUpdateFrame = 0;
     this._updateScrollToTop();
   });
 }

 _updateScrollToTop() {
   const button = this.scrollTopButton || document.getElementById('btn-library-scroll-top');
   if (!button) return;
   const view = this.currentView;
   const isLibraryView = ['tracks', 'albums', 'artists', 'folders'].includes(view);
   const tracklist = document.getElementById('tracklist-view');
   const grid = document.getElementById('library-grid-view');
   const correctSurfaceVisible = view === 'tracks'
     ? Boolean(tracklist && !tracklist.classList.contains('hidden'))
     : Boolean(grid && !grid.classList.contains('hidden'));
   const container = isLibraryView ? this._getScrollContainer(view) : null;
   const canScroll = Boolean(container && container.scrollHeight > container.clientHeight + 40);
   const shouldShow = Boolean(
     isLibraryView && correctSurfaceVisible && canScroll && container.scrollTop > 150
   );
   button.classList.toggle('visible', shouldShow);
   button.setAttribute('aria-hidden', String(!shouldShow));
   button.tabIndex = shouldShow ? 0 : -1;
 }

 _getScrollContainer(view) {
 const targetView =
 view || this.currentView;

 if (targetView === 'tracks') {
 return document.getElementById(
 'tracklist-body'
 );
 }

 const gridView =
 document.getElementById(
 'library-grid-view'
 );

 if (!gridView) {
 return null;
 }

 // Folder browser is a single hierarchical scrolling surface, not the generic
 // library-list-body used by album and artist list layouts.
 if (targetView === 'folders') return gridView;

 const mode =
 this.getViewMode(
 targetView
 );

 if (mode === 'list') {
 return gridView.querySelector(
 '.library-list-body'
 );
 }

 return gridView;
 }

 _saveScrollPosition(view) {
 const targetView =
 view || this.currentView;

 if (
 !Object.prototype.hasOwnProperty.call(
 this.scrollPositions,
 targetView
 )
 ) {
 return;
 }

 const scrollContainer =
 this._getScrollContainer(
 targetView
 );

 if (!scrollContainer) {
 return;
 }

 this.scrollPositions[targetView] =
 scrollContainer.scrollTop;
 }

 _restoreScrollPosition(view) {
 if (
 !Object.prototype.hasOwnProperty.call(
 this.scrollPositions,
 view
 )
 ) {
 return;
 }

 const targetScrollTop =
 Number(
 this.scrollPositions[view]
 ) || 0;

 requestAnimationFrame(
 () => {
 const scrollContainer =
 this._getScrollContainer(
 view
 );

 if (!scrollContainer) {
 return;
 }

 scrollContainer.scrollTop =
 targetScrollTop;
 this._queueScrollTopUpdate();
 }
 );
 }

  _bindLayoutControl() {
 const button =
 document.getElementById(
 'btn-library-layout-toggle'
 );

 if (!button) {
 return;
 }

 button.addEventListener(
 'click',
 () => {
 if (
 this.currentView === 'tracks' ||
 !Object.prototype.hasOwnProperty.call(
 this.viewModes,
 this.currentView
 )
 ) {
 return;
 }

 const currentMode =
 this.getViewMode(
 this.currentView
 );

 const nextMode =
 currentMode === 'grid'
 ? 'list'
 : 'grid';

 this.setViewMode(
 this.currentView,
 nextMode
 );
 }
 );
 }

 getViewMode(view) {
 if (
 view === 'tracks' ||
 !Object.prototype.hasOwnProperty.call(
 this.viewModes,
 view
 )
 ) {
 return 'grid';
 }

 return this.viewModes[view] === 'list'
 ? 'list'
 : 'grid';
 }

 setViewMode(
 view,
 mode
 ) {
 if (
 !Object.prototype.hasOwnProperty.call(
 this.viewModes,
 view
 )
 ) {
 return;
 }

 const previousMode = this.getViewMode(view);
 const normalizedMode =
 mode === 'list'
 ? 'list'
 : 'grid';

 this.viewModes[view] =
 normalizedMode;

 if (window.state?.config) {
 window.state.config.libraryViewModes =
 window.state.config.libraryViewModes &&
 typeof window.state.config.libraryViewModes === 'object' &&
 !Array.isArray(
 window.state.config.libraryViewModes
 )
 ? window.state.config.libraryViewModes
 : {};

 window.state.config
 .libraryViewModes[view] =
 normalizedMode;

 window.api?.db?.saveConfig?.(
 window.state.config
 );
 }

 this._syncLayoutControl();

    if (this.currentView === view) {
      const applyGridMode = () => this.renderGrid(view);
      if (window.LibraryViewTransitions?.switchLayout && previousMode !== normalizedMode) {
        window.LibraryViewTransitions.switchLayout(applyGridMode);
      } else {
        applyGridMode();
      }
    }
 }

 _syncLayoutControl() {
 const button =
 document.getElementById(
 'btn-library-layout-toggle'
 );

 if (!button) {
 return;
 }

 const isLibrary =
 window.state?.activeNav ===
 'library';

 const supportsLayoutSwitch =
 isLibrary &&
 (
 this.currentView === 'albums' ||
 this.currentView === 'artists' ||
 this.currentView === 'folders'
 );

 button.classList.toggle(
 'hidden',
 !supportsLayoutSwitch
 );

 if (!supportsLayoutSwitch) {
 return;
 }

 const currentMode =
 this.getViewMode(
 this.currentView
 );

 const switchesToList =
 currentMode === 'grid';

 button.setAttribute(
 'data-i18n-tooltip',
 switchesToList
 ? 'view_switch_to_list'
 : 'view_switch_to_grid'
 );

 button.setAttribute(
 'aria-label',
 switchesToList
 ? (
 window.i18n?.t(
 'view_switch_to_list'
 ) ||
 'Switch to list view'
 )
 : (
 window.i18n?.t(
 'view_switch_to_grid'
 ) ||
 'Switch to grid view'
 )
 );

 if (switchesToList) {
 button.innerHTML = `
 <svg class="icon icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
 <line x1="8" y1="6" x2="21" y2="6"/>
 <line x1="8" y1="12" x2="21" y2="12"/>
 <line x1="8" y1="18" x2="21" y2="18"/>
 <rect x="3" y="5" width="2" height="2" rx="0.5" fill="currentColor" stroke="none"/>
 <rect x="3" y="11" width="2" height="2" rx="0.5" fill="currentColor" stroke="none"/>
 <rect x="3" y="17" width="2" height="2" rx="0.5" fill="currentColor" stroke="none"/>
 </svg>
 `;
 } else {
 button.innerHTML = `
 <svg class="icon icon-sm" viewBox="0 0 24 24" fill="currentColor">
 <rect x="3" y="3" width="7" height="7" rx="1.4"/>
 <rect x="14" y="3" width="7" height="7" rx="1.4"/>
 <rect x="3" y="14" width="7" height="7" rx="1.4"/>
 <rect x="14" y="14" width="7" height="7" rx="1.4"/>
 </svg>
 `;
 }
 }

  _bindSortControls() {
    const wrapper = document.getElementById('sort-dropdown-wrapper');
    const btnToggle = document.getElementById('btn-sort-toggle');
    const menu = document.getElementById('sort-popup-menu');
    if (!wrapper || !btnToggle || !menu) return;

    const hideMenu = () => {
      menu.classList.add('hidden');
      btnToggle.classList.remove('active');
      if (this.sortTimer) {
        clearTimeout(this.sortTimer);
        this.sortTimer = null;
      }
    };

    const startCloseTimer = () => {
      if (this.sortTimer) clearTimeout(this.sortTimer);
      this.sortTimer = setTimeout(() => hideMenu(), this.gracePeriod);
    };

    const cancelCloseTimer = () => {
      if (this.sortTimer) {
        clearTimeout(this.sortTimer);
        this.sortTimer = null;
      }
    };

    btnToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      cancelCloseTimer();
      const isHidden = menu.classList.contains('hidden');
      if (isHidden) {
        this._renderSortMenu();
        menu.classList.remove('hidden');
        btnToggle.classList.add('active');
      } else {
        hideMenu();
      }
    });

    // Предотвращаем закрытие меню при кликах внутри
    menu.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    // Увод курсора скрывает меню с задержкой
    wrapper.addEventListener('mouseleave', () => {
      if (!menu.classList.contains('hidden')) {
        startCloseTimer();
      }
    });

    wrapper.addEventListener('mouseenter', () => {
      cancelCloseTimer();
    });

    document.addEventListener('click', (e) => {
      if (!wrapper.contains(e.target)) {
        hideMenu();
      }
    });
  }

  _getSortFieldOptions(view) {
    if (view === 'albums') {
      return [
        { id: 'title', label: 'Album Title' },
        { id: 'artist', label: 'Artist Name' },
        { id: 'year', label: 'Release Year' },
        { id: 'tracksCount', label: 'Tracks Count' }
      ];
 } else if (view === 'artists') {
 return [
 { id: 'artist', label: 'Artist Name' },
 { id: 'albumsCount', label: 'Albums Count' },
 { id: 'tracksCount', label: 'Tracks Count' }
 ];
    } else if (view === 'folders') {
      return [
        { id: 'folder', label: 'Folder Name' },
        { id: 'tracksCount', label: 'Tracks Count' }
      ];
    }
    // tracks
    return [
      { id: 'date', label: 'Date Added' },
      { id: 'title', label: 'Track Title' },
      { id: 'artist', label: 'Artist Name' },
      { id: 'album', label: 'Album Title' },
      { id: 'duration', label: 'Duration' }
    ];
  }

  _renderSortMenu() {
    const menu = document.getElementById('sort-popup-menu');
    if (!menu) return;
    menu.innerHTML = '';
    const cfg = this.sortConfig[this.currentView] || { field: 'name', order: 'asc' };
    const fieldOpts = this._getSortFieldOptions(this.currentView);
    // 1. Заголовок "СОРТИРОВАТЬ ПО"
    const h1 = document.createElement('div');
    h1.className = 'sort-menu-header';
    h1.textContent = window.i18n?.t('sort_by') || 'СОРТИРОВАТЬ ПО';
    menu.appendChild(h1);
    // 2. Список полей
    fieldOpts.forEach(opt => {
      const item = document.createElement('div');
      const isActive = cfg.field === opt.id;
      item.className = `sort-menu-item ${isActive ? 'active' : ''}`;
      const translatedLabel = window.i18n?.t(`sort_${opt.id}`) || opt.label;
      item.innerHTML = `<span class="item-check">✓</span><span>${translatedLabel}</span>`;
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        cfg.field = opt.id;
        if (this.currentView === 'tracks' && window.sortConfig) {
          window.sortConfig.field = opt.id;
        }
        this.switchView(this.currentView, null);
        this._renderSortMenu();
      });
      menu.appendChild(item);
    });
    // 3. Разделитель
    const divider = document.createElement('div');
    divider.className = 'ctx-divider';
    menu.appendChild(divider);
    // 4. Заголовок "ПОРЯДОК"
    const h2 = document.createElement('div');
    h2.className = 'sort-menu-header';
    h2.textContent = window.i18n?.t('sort_order') || 'ПОРЯДОК';
    menu.appendChild(h2);
    // 5. Переключатели порядка
    const orderOpts = [
      { id: 'asc', label: window.i18n?.t('sort_asc') || 'По возрастанию' },
      { id: 'desc', label: window.i18n?.t('sort_desc') || 'По убыванию' }
    ];

    orderOpts.forEach(opt => {
      const item = document.createElement('div');
      const isActive = cfg.order === opt.id;
      item.className = `sort-menu-item ${isActive ? 'active' : ''}`;
      item.innerHTML = `<span class="item-check">✓</span><span>${opt.label}</span>`;
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        cfg.order = opt.id;
        if (this.currentView === 'tracks' && window.sortConfig) {
          window.sortConfig.asc = opt.id === 'asc';
        }
        this.switchView(this.currentView, null);
        this._renderSortMenu(); // Обновление активного состояния без закрытия меню
      });
      menu.appendChild(item);
    });
  }

   applyTracksSort(list) {
 const source =
 Array.isArray(list)
 ? [...list]
 : [];

 const cfg =
 this.sortConfig?.tracks || {
 field: 'addedAt',
 order: 'asc'
 };

 const configuredField =
 cfg.field ||
 'addedAt';

 // В интерфейсе поле даты исторически называется date, а в треке хранится как addedAt.
 const field =
 configuredField === 'date'
 ? 'addedAt'
 : configuredField;

 const order =
 cfg.order === 'desc'
 ? 'desc'
 : 'asc';

 const direction =
 order === 'asc'
 ? 1
 : -1;

 return source.sort(
 (a, b) => {
 if (
 a?.isSectionHeader ||
 b?.isSectionHeader
 ) {
 return 0;
 }

 let valueA =
 a?.[field] ?? '';

 let valueB =
 b?.[field] ?? '';

 if (
 field === 'duration' ||
 field === 'addedAt'
 ) {
 const numericA =
 Number(valueA);

 const numericB =
 Number(valueB);

 if (
 Number.isFinite(numericA) &&
 Number.isFinite(numericB) &&
 numericA !== numericB
 ) {
 return (
 numericA - numericB
 ) * direction;
 }
 }

 valueA =
 String(valueA)
 .toLocaleLowerCase();

 valueB =
 String(valueB)
 .toLocaleLowerCase();

 return (
 valueA.localeCompare(
 valueB,
 undefined,
 {
 numeric: true,
 sensitivity: 'base'
 }
 ) * direction
 );
 }
 );
 }

  updateHeaderInfo(count = 0) {
    const titleEl = document.getElementById('view-title');
    const subtitleEl = document.getElementById('view-subtitle');
    const searchQuery = window.Search?.inputEl?.value?.trim() || '';
    const isSearching = searchQuery.length > 0;
    const cfg = this.sortConfig[this.currentView] || { field: 'name', order: 'asc' };
    const opts = this._getSortFieldOptions(this.currentView);
    const activeOpt = opts.find(o => o.id === cfg.field) || opts[0];
    const orderLabel = cfg.order === 'asc'
      ? (window.i18n?.t('sort_asc') || 'по возрастанию')
      : (window.i18n?.t('sort_desc') || 'по убыванию');
    const sortedByStr = window.i18n?.t('sorted_by') || 'Отсортировано по';
    const foundByStr = window.i18n?.t('found_by_query') || 'Найдено по запросу';
 const sortTranslationKey =
 this.currentView === 'albums' &&
 activeOpt.id === 'title'
 ? 'sort_album_title'
 : `sort_${activeOpt.id}`;

 const activeOptLabel =
 window.i18n?.t(
 sortTranslationKey
 ) ||
 activeOpt.label;
     const lang = window.i18n?.currentLang || 'en';

    const getPluralStr = (cnt, singularKey, pluralKey, ruOne, ruFew, ruMany) => {
      if (lang === 'ru') {
        let word = ruMany;
        if (cnt % 10 === 1 && cnt % 100 !== 11) word = ruOne;
        else if ([2, 3, 4].includes(cnt % 10) && ![12, 13, 14].includes(cnt % 100)) word = ruFew;
        return `${cnt} ${word}`;
      }
      const itemLabel = cnt === 1 
        ? (window.i18n?.t(singularKey) || 'item') 
        : (window.i18n?.t(pluralKey) || 'items');
      return `${cnt} ${itemLabel}`;
    };

    if (this.currentView === 'tracks') {
      if (titleEl) {
        if (window.state.activeNav === 'library') {
          titleEl.textContent = window.i18n?.t('nav_library') || 'Моя Музыка';
        } else if (window.state.activeNav === 'queue') {
          titleEl.textContent = window.i18n?.t('nav_queue') || 'Очередь';
        } else if (window.state.playlists) {
          const pl = window.state.playlists.find(p => p.id === window.state.activeNav);
          if (pl) titleEl.textContent = pl.name;
        }
      }
      if (subtitleEl) {
        const countStr = getPluralStr(count, 'col_track', 'tab_tracks', 'трек', 'трека', 'треков');
        subtitleEl.textContent = isSearching
          ? `${countStr} • ${foundByStr} "${searchQuery}"`
          : `${countStr} • ${sortedByStr} ${activeOptLabel.toLowerCase()} (${orderLabel.toLowerCase()})`;
      }
    } else if (this.currentView === 'albums') {
      if (titleEl) titleEl.textContent = window.i18n?.t('tab_albums') || 'Альбомы';
      if (subtitleEl) {
        const countStr = getPluralStr(count, 'tab_albums', 'tab_albums', 'альбом', 'альбома', 'альбомов');
        subtitleEl.textContent = isSearching
          ? `${countStr} • ${foundByStr} "${searchQuery}"`
          : `${countStr} • ${sortedByStr} ${activeOptLabel.toLowerCase()} (${orderLabel.toLowerCase()})`;
      }
    } else if (this.currentView === 'artists') {
      if (titleEl) titleEl.textContent = window.i18n?.t('tab_artists') || 'Артисты';
      if (subtitleEl) {
        const countStr = getPluralStr(count, 'col_artist', 'tab_artists', 'артист', 'артиста', 'артистов');
        subtitleEl.textContent = isSearching
          ? `${countStr} • ${foundByStr} "${searchQuery}"`
          : `${countStr} • ${sortedByStr} ${activeOptLabel.toLowerCase()} (${orderLabel.toLowerCase()})`;
      }
    } else if (this.currentView === 'folders') {
      if (titleEl) titleEl.textContent = window.i18n?.t('tab_folders') || 'Папки';
      if (subtitleEl) {
        const countStr = getPluralStr(count, 'tab_folders', 'tab_folders', 'папка', 'папки', 'папок');
        subtitleEl.textContent = isSearching
          ? `${countStr} • ${foundByStr} "${searchQuery}"`
          : `${countStr} • ${sortedByStr} ${activeOptLabel.toLowerCase()} (${orderLabel.toLowerCase()})`;
      }
    }
  }

 _syncGridSurface() {
  const gridView = document.getElementById('library-grid-view');
  const mainContent = document.querySelector('.main-content');
  const viewport = document.querySelector('.main-viewport');
  const isOpenGrid = Boolean(
    gridView &&
    !gridView.classList.contains('hidden') &&
    !gridView.classList.contains('library-list-mode') &&
    ['albums', 'artists', 'folders'].includes(this.currentView)
  );
  mainContent?.classList.toggle('library-grid-open', isOpenGrid);
  viewport?.classList.toggle('library-grid-open', isOpenGrid);
 }

 switchView(view = 'tracks', customList = null) {
 const previousView =
 this.currentView;
 const isMainLibraryView =
 Object.prototype.hasOwnProperty.call(
 this.scrollPositions,
 view
 );
 const isChangingMainView =
 isMainLibraryView &&
 previousView !== view;

 if (isChangingMainView) {
 this._saveScrollPosition(
 previousView
 );
 }

 // Keep the folder breadcrumb stack while switching to another library tab.
 // Returning to Folders should restore the folder the user was browsing.

 this.currentView = view;
 this._syncLayoutControl();
 this._queueScrollTopUpdate();

 if (window.Search) {
 window.Search.syncContext();
 }

 const tracklistView =
 document.getElementById(
 'tracklist-view'
 );
 const gridView =
 document.getElementById(
 'library-grid-view'
 );

 if (!tracklistView || !gridView) {
 return;
 }

 document
 .querySelectorAll(
 '.library-tab'
 )
 .forEach(tab => {
 tab.classList.toggle(
 'active',
 tab.dataset.view ===
 (customList ? 'tracks' : view)
 );
 });

 const activeQuery =
 window.Search?.inputEl?.value || '';
 const hasActiveQuery =
 activeQuery.trim().length > 0;

 if (view === 'tracks') {
 gridView.classList.add(
 'hidden'
 );
 tracklistView.classList.remove(
 'hidden'
 );
 this._syncGridSurface();

 if (
 customList &&
 Array.isArray(customList)
 ) {
 window.state.currentList = [
 ...customList
 ];
 } else if (
 hasActiveQuery &&
 window.Search
 ) {
 window.Search.executeSearch(
 activeQuery
 );
 if (
 isChangingMainView &&
 !customList
 ) {
 this._restoreScrollPosition(
 'tracks'
 );
 }
 return;
 } else {
 let baseList =
 window.state.library;

 if (
 window.state.activeNav ===
 'queue'
 ) {
 baseList =
 window.state.queue;
 } else if (
 window.state.activeNav !==
 'library' &&
 window.Playlists
 ) {
 baseList =
 window.Playlists
 .getPlaylistTracks(
 window.state.activeNav
 ) || [];
 }

 window.state.currentList = [
 ...baseList
 ];
 }

 window.state.currentList =
 this.applyTracksSort(
 window.state.currentList
 );

 if (window.Tracklist) {
 window.Tracklist.render();
 }

 this.updateHeaderInfo(
 window.state.currentList
 .filter(
 track =>
 !track.isSectionHeader
 )
 .length
 );

 if (
 isChangingMainView &&
 !customList
 ) {
 this._restoreScrollPosition(
 'tracks'
 );
 }

 return;
 }

 tracklistView.classList.add(
 'hidden'
 );
 gridView.classList.remove(
 'hidden'
 );

 if (
 hasActiveQuery &&
 window.Search
 ) {
 window.Search.executeSearch(
 activeQuery
 );
 this._syncGridSurface();
 if (isChangingMainView) {
 this._restoreScrollPosition(
 view
 );
 }
 return;
 }

 this.renderGrid(
 view
 );
 this._syncGridSurface();

 if (isChangingMainView) {
 this._restoreScrollPosition(
 view
 );
 }
 }

 renderGrid(view) {
 const gridView =
 document.getElementById(
 'library-grid-view'
 );

 if (!gridView) {
 return;
 }

 const library =
 window.state?.library ||
 [];

 if (
 view === 'artists' &&
 window.ArtistIdentity &&
 !window.ArtistIdentity
 .artworkLoaded
 ) {
 window.ArtistIdentity
 .loadArtworkIndex()
 .then(
 () => {
 if (
 this.currentView ===
 'artists'
 ) {
 this.renderGrid(
 'artists'
 );
 }
 }
 );

 return;
 }

 const mode =
 this.getViewMode(
 view
 );

 gridView.innerHTML = '';
 gridView.classList.toggle(
 'library-list-mode',
 mode === 'list'
 );

 if (
 view !== 'folders' &&
 mode === 'list' &&
 window.LibraryListView
 ) {
 window.LibraryListView.render(
 view,
 gridView,
 library
 );
 this._syncGridSurface();
 return;
 }

 gridView.classList.remove(
 'library-list-mode'
 );

 if (view === 'albums') {
 this._renderAlbumsGrid(
 gridView,
 library
 );
 } else if (
 view === 'artists'
 ) {
 this._renderArtistsGrid(
 gridView,
 library
 );
 } else if (
 view === 'folders'
 ) {
 this._renderFoldersGrid(
 gridView,
 library
 );
 }
 this._syncGridSurface();
 }

  syncAlbumPlaybackState() {
 if (
 this.currentView !== 'albums'
 ) {
 return;
 }

 const container =
 document.getElementById(
 'library-grid-view'
 );

 if (!container) {
 return;
 }

 container
 .querySelectorAll(
 '.grid-card, .library-list-row'
 )
 .forEach(
 element => {
 const album =
 element._albumEntity;

 if (!album) {
 return;
 }

 const button =
 element.querySelector(
 '.grid-card-play-btn, .library-list-play-btn'
 );

 window.AlbumPlaybackState
 ?.syncEntity(
 element,
 button,
 album
 );
 }
 );
 }

  _renderAlbumsGrid(container, library) {
 const uniqueMap = new Map();
 const rawList = window.state.currentList || library || [];

 rawList.forEach(track => {
 if (
  track &&
  track.id &&
  !track.isSectionHeader &&
  !uniqueMap.has(track.id)
 ) {
  uniqueMap.set(track.id, track);
 }
 });

 const listToRender = Array.from(uniqueMap.values());

 let albumsArray = window.AlbumIdentity
 ? window.AlbumIdentity.buildReleases(listToRender)
 : [];

 if (!window.AlbumIdentity) {
 console.error(
  '[LibraryViews] AlbumIdentityResolver is not available.'
 );
 }
    this.updateHeaderInfo(albumsArray.length);
    if (albumsArray.length === 0) {
      container.innerHTML = '<div style="grid-column: 1/-1; text-align:center; opacity:0.5; padding: 40px;">No albums found</div>';
      return;
    }
    const cfg = this.sortConfig.albums;
    const searchQuery = window.Search?.inputEl?.value?.trim()?.toLowerCase() || '';
    const convertedQ = window.convertKeyboardLayout ? window.convertKeyboardLayout(searchQuery).toLowerCase() : '';
    const isSearching = searchQuery.length > 0;
    const renderAlbumCard = (album) => {
      const card = document.createElement('div');
 card.className = 'grid-card album-card';
      card._albumEntity = album;
      card.setAttribute('draggable', 'true');
      const coverUrl = album.coverPath ? `media://${encodeURIComponent(album.coverPath)}` : '';
      const coverStyle = coverUrl ? `style="background-image: url('${coverUrl}')"` : '';
      const yearStr = album.year ? ` • ${album.year}` : '';
      card.innerHTML = `
        <div class="grid-card-cover" ${coverStyle}>
          ${!coverUrl ? '<svg class="icon cover-placeholder-icon" viewBox="0 0 24 24"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>' : ''}
 <button class="grid-card-play-btn" title="Play Album">
 <svg class="icon icon-sm" viewBox="0 0 24 24" fill="currentColor">
 <path d="M8.65 6.85C8.65 5.72 9.9 5.04 10.84 5.66L18.1 10.47C19.11 11.14 19.11 12.86 18.1 13.53L10.84 18.34C9.9 18.96 8.65 18.28 8.65 17.15V6.85Z"></path>
 </svg>
 </button>
        </div>
        <div class="grid-card-meta">
          <div class="grid-card-title">${window.escapeHTML(album.title)}</div>
          <div class="grid-card-subtitle">${window.escapeHTML(album.artist)}${yearStr}</div>
        </div>
      `;
      
 const albumPlayButton =
 card.querySelector(
 '.grid-card-play-btn'
 );

 albumPlayButton
 ?.addEventListener(
 'click',
 e => {
 e.stopPropagation();

 window.AlbumPlaybackState
 ?.handleButton(
 album,
 () => {
 if (
 !Array.isArray(album.tracks) ||
 album.tracks.length === 0 ||
 !window.State
 ) {
 return;
 }

 const albumOrderContext =
 window.AlbumOrder
 ? window.AlbumOrder
 .createContext(
 album.tracks
 )
 : null;

 const albumPlaybackList =
 [...album.tracks]
 .sort(
 (a, b) => {
 if (
 !window.AlbumOrder
 ) {
 return 0;
 }

 const getDisplayTitle =
 track => {
 const title =
 String(
 track?.title || ''
 )
 .trim();

 if (
 title &&
 title.toLowerCase() !==
 'unknown track' &&
 title.toLowerCase() !==
 'unknown title'
 ) {
 return title;
 }

 if (!track?.path) {
 return (
 window.i18n?.t(
 'unknown_track'
 ) ||
 'Unknown Track'
 );
 }

 const normalized =
 String(
 track.path
 )
 .replace(
 /\\/g,
 '/'
 );

 const fileName =
 normalized.substring(
 normalized.lastIndexOf(
 '/'
 ) + 1
 );

 return (
 fileName.replace(
 /\.[^.]+$/,
 ''
 ) ||
 window.i18n?.t(
 'unknown_track'
 ) ||
 'Unknown Track'
 );
 };

 const getTrackFilename =
 track => {
 if (!track?.path) {
 return '';
 }

 const normalized =
 String(
 track.path
 )
 .replace(
 /\\/g,
 '/'
 );

 const fileName =
 normalized.substring(
 normalized.lastIndexOf(
 '/'
 ) + 1
 );

 return fileName.replace(
 /\.[^.]+$/,
 ''
 );
 };

 return window.AlbumOrder
 .compare(
 a,
 b,
 albumOrderContext,
 getDisplayTitle,
 getTrackFilename
 );
 }
 );

 const sourceId =
 `album:${
 album.id ||
 album.key ||
 album.title ||
 'grid'
 }`;

 window.PlaybackContext
 ?.beginAlbum(
 sourceId
 );

 let startTrack =
 albumPlaybackList[0];

 if (
 window.state.shuffle &&
 albumPlaybackList.length > 1
 ) {
 const randomIndex =
 Math.floor(
 Math.random() *
 albumPlaybackList.length
 );

 startTrack =
 albumPlaybackList[
 randomIndex
 ];
 }

 window.State.playTrack(
 startTrack,
 false,
 sourceId,
 albumPlaybackList
 );
 }
 );
 }
 );

 window.AlbumPlaybackState
 ?.syncEntity(
 card,
 albumPlayButton,
 album
 );
 card.addEventListener('click', () => {
 if (
 window.EntitySurfaceManager
 ) {
 window.EntitySurfaceManager
 .openAlbum(
 album
 );
 return;
 }

 if (window.AlbumView) {
 window.AlbumView.openAlbum(
 album
 );
 } else {
 this.switchView(
 'tracks',
 album.tracks
 );
 }
 });
        card.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (window.ContextMenu && album.tracks && album.tracks.length > 0) {
            window.ContextMenu.showTrackMenu(e, album.tracks[0], album.tracks, { type: 'album', album });
          }
        });
      return card;
    };
    if (!isSearching && (cfg.field === 'artist' || cfg.field === 'year')) {
      const groupMap = new Map();
      albumsArray.forEach(album => {
        let groupKey = cfg.field === 'artist' ? (album.artist || 'Unknown Artist') : (album.year ? String(album.year) : 'Неизвестный год');
        if (!groupMap.has(groupKey)) {
          groupMap.set(groupKey, []);
        }
        groupMap.get(groupKey).push(album);
      });
      let sortedGroupKeys = Array.from(groupMap.keys());
      sortedGroupKeys.sort((a, b) => {
        if (a < b) return cfg.order === 'asc' ? -1 : 1;
        if (a > b) return cfg.order === 'asc' ? 1 : -1;
        return 0;
      });
      sortedGroupKeys.forEach(groupKey => {
        const groupAlbums = groupMap.get(groupKey);
        groupAlbums.sort((a, b) => a.title.localeCompare(b.title));
        const allGroupTracks = [];
        groupAlbums.forEach(alb => allGroupTracks.push(...alb.tracks));
        const groupHeader = document.createElement('div');
        groupHeader.className = 'grid-group-header';
        groupHeader.innerHTML = `
          <span class="grid-group-title">${window.escapeHTML(groupKey)}</span>
          <button class="grid-group-play-btn" title="Воспроизвести всю группу">
            <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
          </button>
        `;
        groupHeader.querySelector('.grid-group-play-btn')?.addEventListener('click', (e) => {
          e.stopPropagation();
          if (allGroupTracks.length > 0) {
            const sourceId = `group:${groupKey}`;
            window.State.playTrack(allGroupTracks[0], false, sourceId, allGroupTracks);
          }
        });
        container.appendChild(groupHeader);
        groupAlbums.forEach(album => {
          container.appendChild(renderAlbumCard(album));
        });
      });
    } else {
      if (isSearching) {
        albumsArray.forEach(album => {
          let maxTrackScore = 0;
          album.tracks.forEach(t => {
            if (t._score && t._score > maxTrackScore) maxTrackScore = t._score;
          });
          const aTitle = album.title.toLowerCase();
          let titleBonus = 0;
          if (aTitle === searchQuery) titleBonus = 3000;
          else if (aTitle.startsWith(searchQuery)) titleBonus = 2000;
          else if (aTitle.includes(searchQuery)) titleBonus = 1000;
          else if (convertedQ && aTitle.includes(convertedQ)) titleBonus = 800;
          album._relevance = titleBonus + maxTrackScore;
        });
        albumsArray.sort((a, b) => (b._relevance || 0) - (a._relevance || 0));
      } else {
        albumsArray.sort((a, b) => {
          let valA = cfg.field === 'tracksCount' ? a.tracks.length : (a[cfg.field] ?? '');
          let valB = cfg.field === 'tracksCount' ? b.tracks.length : (b[cfg.field] ?? '');
          if (typeof valA === 'string') valA = valA.toLowerCase();
          if (typeof valB === 'string') valB = valB.toLowerCase();
          if (valA < valB) return cfg.order === 'asc' ? -1 : 1;
          if (valA > valB) return cfg.order === 'asc' ? 1 : -1;
          return 0;
        });
      }
      albumsArray.forEach(album => {
        container.appendChild(renderAlbumCard(album));
      });
    }
  }
  
 _renderArtistsGrid(container, library) {
 const rawList =
 window.state.currentList ||
 library ||
 [];

 const listToRender =
 rawList.filter(
 track =>
 track &&
 !track.isSectionHeader
 );

 let artistsArray = [];

 if (
 window.ArtistIdentity &&
 typeof window.ArtistIdentity.getEntities === 'function'
 ) {
 artistsArray =
 window.ArtistIdentity.getEntities(
 listToRender
 );
 } else {
 console.error(
 '[LibraryViews] ArtistIdentityResolver is not available.'
 );
 }

 this.updateHeaderInfo(
 artistsArray.length
 );

 if (artistsArray.length === 0) {
 const emptyText =
 window.i18n?.t('no_artists_found') ||
 'No artists found';

 container.innerHTML =
 `<div style="grid-column: 1/-1; text-align:center; opacity:0.5; padding: 40px;">${window.escapeHTML(emptyText)}</div>`;

 return;
 }

 const cfg =
 this.sortConfig.artists;

 const searchQuery =
 window.Search?.inputEl?.value
 ?.trim()
 ?.toLowerCase() || '';

 const convertedQ =
 window.convertKeyboardLayout
 ? window.convertKeyboardLayout(
 searchQuery
 ).toLowerCase()
 : '';

 const isSearching =
 searchQuery.length > 0;

 if (isSearching) {
 artistsArray.forEach(artist => {
 let maxTrackScore = 0;

 artist.tracks.forEach(track => {
 if (
 track._score &&
 track._score > maxTrackScore
 ) {
 maxTrackScore =
 track._score;
 }
 });

 const artistName =
 artist.name.toLowerCase();

 let nameBonus = 0;

 if (artistName === searchQuery) {
 nameBonus = 3000;
 } else if (
 artistName.startsWith(searchQuery)
 ) {
 nameBonus = 2000;
 } else if (
 artistName.includes(searchQuery)
 ) {
 nameBonus = 1000;
 } else if (
 convertedQ &&
 artistName.includes(convertedQ)
 ) {
 nameBonus = 800;
 }

 artist._relevance =
 nameBonus + maxTrackScore;
 });

 artistsArray.sort(
 (a, b) =>
 (b._relevance || 0) -
 (a._relevance || 0)
 );
 } else {
 artistsArray.sort((a, b) => {
 let valA =
 cfg.field === 'tracksCount'
 ? a.tracks.length
 : (a.name ?? '');

 let valB =
 cfg.field === 'tracksCount'
 ? b.tracks.length
 : (b.name ?? '');

 if (typeof valA === 'string') {
 valA = valA.toLowerCase();
 }

 if (typeof valB === 'string') {
 valB = valB.toLowerCase();
 }

 if (valA < valB) {
 return cfg.order === 'asc'
 ? -1
 : 1;
 }

 if (valA > valB) {
 return cfg.order === 'asc'
 ? 1
 : -1;
 }

 return 0;
 });
 }

 artistsArray.forEach(artist => {
 const card =
 document.createElement('div');

 card.className =
 'grid-card artist-card';

 card.dataset.artistId =
 artist.id;

 card.setAttribute(
 'draggable',
 'true'
 );

 const gridCoverPath =
 artist.artistArtworkThumbnailPath ||
 artist.coverPath ||
 null;
 const coverUrl =
 gridCoverPath
 ? `media://${encodeURIComponent(gridCoverPath)}`
 : '';

 const coverStyle =
 coverUrl
 ? `style="background-image: url('${coverUrl}')"`
 : '';

 const tracksLabel =
 window.i18n?.t('artist_tracks_count') ||
 '{count} tracks';

 card.innerHTML = `
 <div class="grid-card-cover" ${coverStyle}>
 ${!coverUrl ? '<svg class="icon cover-placeholder-icon" viewBox="0 0 24 24"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>' : ''}
 <button class="grid-card-play-btn" data-i18n-tooltip="artist_play">
 <svg class="icon icon-sm" viewBox="0 0 24 24" fill="currentColor">
 <path d="M8.65 6.85C8.65 5.72 9.9 5.04 10.84 5.66L18.1 10.47C19.11 11.14 19.11 12.86 18.1 13.53L10.84 18.34C9.9 18.96 8.65 18.28 8.65 17.15V6.85Z"></path>
 </svg>
 </button>
 </div>
 <div class="grid-card-meta" style="text-align: center;">
 <div class="grid-card-title">${window.escapeHTML(artist.name)}</div>
 <div class="grid-card-subtitle">${window.escapeHTML(tracksLabel.replace('{count}', artist.tracks.length))}</div>
 </div>
 `;

 card
 .querySelector('.grid-card-play-btn')
 ?.addEventListener('click', (e) => {
 e.stopPropagation();

 if (
 artist.tracks.length === 0 ||
 !window.State
 ) {
 return;
 }

          const sourceId =
            window.AlbumPlaybackState?.getArtistSourceId(artist) ||
            `artist:${artist.id}`;

          window.PlaybackContext?.beginArtist(sourceId);

          window.State.playTrack(
            artist.tracks[0],
            false,
            sourceId,
            artist.tracks
          );
 });

 card.addEventListener(
 'click',
 () => {
 if (
 window.EntitySurfaceManager
 ) {
 window.EntitySurfaceManager
 .openArtist(
 artist
 );
 return;
 }

 if (
 window.ArtistView &&
 typeof window.ArtistView
 .openArtist ===
 'function'
 ) {
 window.ArtistView.openArtist(
 artist
 );
 return;
 }

 this.switchView(
 'tracks',
 artist.tracks
 );
 }
 );

 card.addEventListener(
 'contextmenu',
 (e) => {
 e.preventDefault();
 e.stopPropagation();


 if (
 window.ContextMenu &&
 artist.tracks.length > 0
 ) {
 window.ContextMenu.showTrackMenu(
 e,
 artist.tracks[0],
 artist.tracks,
 { type: 'artist', artist }
 );
 }
 }
 );

 container.appendChild(card);
 });
 }

  _renderFoldersGrid(container, library) {
    const t = (key, fallback, values = {}) => {
      const translated = window.i18n?.t?.(key);
      let value = translated && translated !== key ? translated : fallback;
      for (const [name, replacement] of Object.entries(values)) value = value.replaceAll(`{${name}}`, String(replacement));
      return value;
    };
    const normalize = value => String(value || '').replace(/\\/g, '/').replace(/\/{2,}/g, '/').replace(/\/$/, '');
    const keyOf = value => normalize(value).toLocaleLowerCase();
    const allTracks = (library || []).filter(track => track && track.path && !track.isSectionHeader);
    const dirname = filePath => {
      const clean = normalize(filePath);
      const slash = clean.lastIndexOf('/');
      return slash > 0 ? clean.slice(0, slash) : clean;
    };
    const tracksUnder = (basePath, recursive = true) => {
      const baseKey = keyOf(basePath);
      return allTracks.filter(track => {
        const dirKey = keyOf(dirname(track.path));
        if (recursive) return dirKey === baseKey || dirKey.startsWith(`${baseKey}/`);
        return dirKey === baseKey;
      }).sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), undefined, { numeric: true, sensitivity: 'base' }));
    };
    const rootsConfigured = Array.isArray(window.state?.config?.libraryPaths) ? window.state.config.libraryPaths : [];
    let roots = rootsConfigured.map(normalize).filter(Boolean).map(path => ({ path, name: path.split('/').pop() || path }));

    // Older libraries may not have libraryPaths populated. Derive a useful common parent.
    if (!roots.length && allTracks.length) {
      const dirs = allTracks.map(track => dirname(track.path).split('/'));
      const common = [];
      for (let i = 0; i < Math.min(...dirs.map(parts => parts.length)); i++) {
        const candidate = dirs[0][i];
        if (dirs.every(parts => parts[i]?.toLocaleLowerCase() === candidate.toLocaleLowerCase())) common.push(candidate);
        else break;
      }
      let inferred = common.join('/');
      if (!inferred || inferred === '/') inferred = dirname(allTracks[0].path);
      roots = [{ path: inferred, name: inferred.split('/').pop() || inferred }];
    }

    // Remove stale saved roots and roots that no longer contain indexed tracks.
    roots = roots.filter(root => tracksUnder(root.path, true).length > 0);
    this.folderPathStack = Array.isArray(this.folderPathStack) ? this.folderPathStack : [];
    if (this.folderPathStack.length && !roots.some(root => keyOf(this.folderPathStack[0]) === keyOf(root.path))) this.folderPathStack = [];
    // Always show connected roots first; the user explicitly enters a root before browsing children.
    // This keeps top-level folders visually distinct from their nested folders even with one root.
    const navigateFolderStack = nextStack => {
      const previousKey = `folder:${this.folderPathStack.join('/')}`;
      const nextKey = `folder:${nextStack.join('/')}`;
      const applyNavigation = () => {
        this.folderPathStack = nextStack;
        return this.renderGrid('folders');
      };
      if (window.LibraryViewTransitions?.switch && previousKey !== nextKey) {
        return window.LibraryViewTransitions.switch(nextKey, applyNavigation, previousKey);
      }
      return applyNavigation();
    };

    container.classList.remove('library-list-mode');
    container.replaceChildren();
    const browser = document.createElement('div'); browser.className = 'folder-browser';
    container.appendChild(browser);

    const addFolderCard = (folderPath, folderName, folderTracks, isRoot = false) => {
      const card = document.createElement('article');
      card.className = 'folder-browser-card';
      card.setAttribute('draggable', 'false');
      const coverPath = folderTracks.find(track => track.coverPath)?.coverPath;
      const openButton = document.createElement('button');
      openButton.type = 'button';
      openButton.className = 'folder-browser-open';
      openButton.setAttribute('aria-label', t('folders_open_named', 'Open folder: {name}', { name: folderName }));
      const cover = document.createElement('div');
      cover.className = 'folder-browser-cover';
      if (coverPath) cover.style.backgroundImage = `url("media://${encodeURIComponent(coverPath)}")`;
      else {
        cover.innerHTML = '<svg class="icon cover-placeholder-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6h-8l-2-2H4c-1.1 0-2 .9-2 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm0 12H4V8h16v10z"/></svg>';
      }
      const meta = document.createElement('div');
      meta.className = 'folder-browser-card-meta';
      const title = document.createElement('div');
      title.className = 'folder-browser-card-title';
      title.textContent = folderName;
      const subtitle = document.createElement('div');
      subtitle.className = 'folder-browser-card-subtitle';
      subtitle.textContent = t('folders_track_count', '{count} tracks', { count: folderTracks.length });
      meta.append(title, subtitle);
      openButton.append(cover, meta);

      const playButton = document.createElement('button');
      playButton.type = 'button';
      playButton.className = 'folder-browser-play';
      playButton.title = t('folders_play_title', 'Play this folder');
      playButton.setAttribute('aria-label', t('folders_play_named', 'Play folder: {name}', { name: folderName }));
      playButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6a.9.9 0 0 0 1.35.78l10.9-6.8a.9.9 0 0 0 0-1.56l-10.9-6.8A.9.9 0 0 0 8 5.2Z"/></svg>';
      const playFolder = event => {
        event?.stopPropagation?.();
        const list = tracksUnder(folderPath, true);
        if (list.length && window.State) window.State.playTrack(list[0], false, `folder:${folderPath}`, list);
      };
      playButton.addEventListener('click', playFolder);
      const moreButton = document.createElement('button');
      moreButton.type = 'button';
      moreButton.className = 'folder-browser-card-more';
      moreButton.title = t('folders_more_actions', 'More folder actions');
      moreButton.setAttribute('aria-label', t('folders_more_actions', 'More folder actions'));
      moreButton.setAttribute('aria-haspopup', 'menu');
      moreButton.setAttribute('aria-expanded', 'false');
      moreButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>';
      moreButton.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        window.ContextMenu?.showTrackMenu?.(event, folderTracks[0] || null, folderTracks, {
          type: 'folder',
          folder: { name: folderName, path: folderPath, tracks: folderTracks }
        });
      });
      openButton.addEventListener('click', () => {
        const nextStack = isRoot && roots.length > 1 && this.folderPathStack.length === 0
          ? [folderPath]
          : [...this.folderPathStack, folderPath];
        navigateFolderStack(nextStack);
      });
      const actions = document.createElement('div');
      actions.className = 'folder-browser-card-actions';
      actions.append(playButton, moreButton);
      card.append(openButton, actions);
      card.addEventListener('contextmenu', event => {
        event.preventDefault();
        event.stopPropagation();
        if (folderTracks.length) window.ContextMenu?.showTrackMenu?.(event, folderTracks[0], folderTracks, { type: 'folder', folder: { name: folderName, path: folderPath, tracks: folderTracks } });
      });
      return card;
    };

    if (!roots.length) {
      const empty = document.createElement('div'); empty.className = 'folder-browser-empty'; empty.textContent = t('folders_no_connected', 'No connected music folders. Add a folder in Settings → Music Folders.'); browser.appendChild(empty); this.updateHeaderInfo(0); return;
    }

    const isRootChooser = this.folderPathStack.length === 0;
    if (isRootChooser) {
      const head = document.createElement('div'); head.className = 'folder-browser-breadcrumbs'; head.textContent = t('folders_connected', 'Connected music folders'); browser.appendChild(head);
      const grid = document.createElement('div'); grid.className = 'folder-browser-grid'; browser.appendChild(grid);
      roots.forEach(root => grid.appendChild(addFolderCard(root.path, root.name, tracksUnder(root.path, true), true)));
      this.updateHeaderInfo(roots.length);
      return;
    }

    const currentPath = this.folderPathStack[this.folderPathStack.length - 1];
    const currentTracks = tracksUnder(currentPath, true);
    const root = roots.find(item => keyOf(item.path) === keyOf(this.folderPathStack[0]));
    const toolbar = document.createElement('div'); toolbar.className = 'folder-browser-toolbar';
    const backButton = document.createElement('button'); backButton.type = 'button'; backButton.className = 'folder-browser-back'; backButton.textContent = `‹ ${t('folders_back', 'Back')}`;
    backButton.addEventListener('click', () => navigateFolderStack(this.folderPathStack.slice(0, -1)));
    toolbar.appendChild(backButton);
    const crumb = document.createElement('div'); crumb.className = 'folder-browser-breadcrumbs';
    const rootButton = document.createElement('button'); rootButton.type = 'button'; rootButton.textContent = t('folders_root_label', 'Folders');
    rootButton.addEventListener('click', () => navigateFolderStack([]));
    crumb.appendChild(rootButton);
    this.folderPathStack.forEach((folderPath, index) => {
      const separator = document.createElement('span'); separator.textContent = '›'; crumb.appendChild(separator);
      const button = document.createElement('button'); button.type = 'button'; button.textContent = index === 0 ? (root?.name || folderPath.split('/').pop()) : folderPath.split('/').pop();
      if (index === this.folderPathStack.length - 1) button.disabled = true;
      else button.addEventListener('click', () => navigateFolderStack(this.folderPathStack.slice(0, index + 1)));
      crumb.appendChild(button);
    });
    const commandActions = document.createElement('div'); commandActions.className = 'folder-browser-command-actions';
    const playCurrent = document.createElement('button'); playCurrent.type = 'button'; playCurrent.className = 'custom-btn'; playCurrent.textContent = t('folders_play', 'Play folder');
    playCurrent.addEventListener('click', () => {
      if (currentTracks.length) window.State?.playTrack(currentTracks[0], false, `folder:${currentPath}`, currentTracks);
    });
    const folderMenuButton = document.createElement('button');
    folderMenuButton.type = 'button';
    folderMenuButton.className = 'folder-browser-more';
    folderMenuButton.title = t('folders_more_actions', 'More folder actions');
    folderMenuButton.setAttribute('aria-label', t('folders_more_actions', 'More folder actions'));
    folderMenuButton.setAttribute('aria-haspopup', 'menu');
    folderMenuButton.setAttribute('aria-expanded', 'false');
    folderMenuButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>';
    folderMenuButton.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      window.ContextMenu?.showTrackMenu?.(event, currentTracks[0] || null, currentTracks, {
        type: 'folder',
        folder: { name: currentPath.split(/[\\/]/).filter(Boolean).pop() || currentPath, path: currentPath, tracks: currentTracks }
      });
    });
    commandActions.append(playCurrent, folderMenuButton);
    crumb.appendChild(commandActions); toolbar.appendChild(crumb); browser.appendChild(toolbar);
    const currentKey = keyOf(currentPath);
    const childFolders = new Map();
    allTracks.forEach(track => {
      const dir = dirname(track.path); const dirKey = keyOf(dir);
      if (!dirKey.startsWith(`${currentKey}/`)) return;
      const relative = normalize(dir).slice(normalize(currentPath).length + 1);
      const firstSegment = relative.split('/')[0];
      if (!firstSegment) return;
      const childPath = `${normalize(currentPath)}/${firstSegment}`;
      if (!childFolders.has(keyOf(childPath))) childFolders.set(keyOf(childPath), { path: childPath, name: firstSegment });
    });
    const sortedChildren = [...childFolders.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
    if (sortedChildren.length) {
      const grid = document.createElement('div'); grid.className = 'folder-browser-grid';
      sortedChildren.forEach(child => grid.appendChild(addFolderCard(child.path, child.name, tracksUnder(child.path, true))));
      browser.appendChild(grid);
    }

    const directTracks = tracksUnder(currentPath, false);
    if (directTracks.length) {
      const list = document.createElement('div'); list.className = 'folder-browser-tracklist';
      const heading = document.createElement('div'); heading.className = 'folder-browser-tracklist-head'; heading.textContent = t('folders_direct_tracks', 'Tracks in this folder · {count}', { count: directTracks.length }); list.appendChild(heading);
      directTracks.forEach(track => {
        const row = document.createElement('button'); row.type = 'button'; row.className = 'folder-browser-track';
        row.setAttribute('aria-label', `${track.title || 'Unknown track'} — ${track.artist || 'Unknown artist'}`);
        const title = document.createElement('span'); title.className = 'folder-track-title'; title.textContent = track.title || 'Unknown track';
        const artist = document.createElement('span'); artist.className = 'folder-track-artist'; artist.textContent = track.artist || 'Unknown artist';
        const meta = document.createElement('span'); meta.className = 'folder-track-metadata';
        const year = track.year || track.releaseYear || (String(track.date || '').match(/(?:18|19|20)\d{2}/)?.[0] || '');
        const format = track.format || track.codec || (String(track.path || '').match(/\.([a-z0-9]{2,6})$/i)?.[1]?.toUpperCase() || '');
        const bitrate = Number(track.bitrate || track.bitRate || 0);
        const details = [track.album, year, track.genre, format, bitrate > 0 ? `${bitrate > 10000 ? Math.round(bitrate / 1000) : Math.round(bitrate)} kbps` : ''].filter(value => String(value || '').trim());
        meta.textContent = details.join(' · ');
        meta.title = meta.textContent;
        const duration = document.createElement('span'); duration.className = 'folder-track-duration'; duration.textContent = track.duration ? this._formatFolderDuration(track.duration) : '';
        row.append(title, artist, meta, duration);
        row.addEventListener('click', () => window.State?.playTrack(track, false, `folder:${currentPath}`, currentTracks));
        row.addEventListener('contextmenu', event => { event.preventDefault(); event.stopPropagation(); window.ContextMenu?.showTrackMenu?.(event, track, currentTracks); });
        list.appendChild(row);
      });
      browser.appendChild(list);
    }
    if (!sortedChildren.length && !directTracks.length) {
      const empty = document.createElement('div'); empty.className = 'folder-browser-empty'; empty.textContent = t('folders_empty', 'This folder contains no indexed tracks or subfolders.'); browser.appendChild(empty);
    }
    this.updateHeaderInfo(sortedChildren.length + directTracks.length);
  }

  _formatFolderDuration(value) {
    const seconds = Number(value) || 0;
    if (seconds <= 0) return '';
    return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  }

}

window.LibraryViews = new LibraryViewsManager();

