/**
 * ORPHIRA - ENTITY SURFACE MANAGER
 *
 * Центральный координатор singleton-поверхностей Artist / Album.
 *
 * Архитектура:
 * - Artist View и Album View существуют в единственном DOM-экземпляре;
 * - MRU содержит максимум один Artist и один Album;
 * - Fullscreen является origin/base context и никогда не входит в MRU;
 * - повторное открытие уже загруженной сущности только поднимает поверхность;
 * - новая сущность того же типа заменяет содержимое существующей поверхности;
 * - состояние search/sort/scroll/page принадлежит конкретной поверхности;
 * - NavigationHistory не управляет Artist/Album lifecycle.
 */
class EntitySurfaceManager {
 constructor() {
 this.surfaceOrder = [];
 this.surfaceState = {
 artist: this._createSurfaceRecord('artist'),
 album: this._createSurfaceRecord('album')
 };
 this.workspaceState = null;
 this.routing = false;
 this.initialized = false;
  this.workspaceRestoreTimer = null;
 this.workspaceRestoreFrame = null;
 this.baseEntityZ = 1000100;
 this.zStep = 10;
 }

 _createSurfaceRecord(type) {
 return {
 type,
 entityId: null,
 entity: null,
 visible: false,
 state: null
 };
 }

 init() {
 if (this.initialized) {
 return;
 }

 this.initialized = true;

 document.addEventListener(
 'keydown',
 event => {
 this._handleEscape(event);
 },
 true
 );

 this._syncLayers();
 }

 isRouting() {
 return this.routing;
 }

 _isEntityType(type) {
 return (
 type === 'artist' ||
 type === 'album'
 );
 }

 _isKnownSurface(type) {
 return (
 this._isEntityType(type) ||
 type === 'fullscreen'
 );
 }

 _removeSurfaceToken(type) {
 this.surfaceOrder =
 this.surfaceOrder.filter(
 item => item !== type
 );
 }

 _raiseSurface(type) {
 if (!this._isKnownSurface(type)) {
 return;
 }

 this._removeSurfaceToken(type);

 this.surfaceOrder.push(type);

 this._syncLayers();
 }

 _removeSurface(type) {
 this._removeSurfaceToken(type);

 this._syncLayers();
 }

 hasOpenSurfaces() {
 return this.surfaceOrder.some(
 type => this._isEntityType(type)
 );
 }

 getTopSurfaceType() {
 if (this.surfaceOrder.length === 0) {
 return null;
 }

 return this.surfaceOrder[
 this.surfaceOrder.length - 1
 ];
 }

 getTopType() {
 for (
 let index =
 this.surfaceOrder.length - 1;
 index >= 0;
 index--
 ) {
 const type =
 this.surfaceOrder[index];

 if (this._isEntityType(type)) {
 return type;
 }
 }

 return null;
 }

 getTopSurface() {
 const type =
 this.getTopType();

 return type
 ? this.surfaceState[type] || null
 : null;
 }

 getOrigin() {
 const fullscreenIndex =
 this.surfaceOrder.indexOf(
 'fullscreen'
 );

 if (fullscreenIndex === -1) {
 return 'workspace';
 }

 const entityAbove =
 this.surfaceOrder
 .slice(fullscreenIndex + 1)
 .some(
 type => this._isEntityType(type)
 );

 return entityAbove
 ? 'fullscreen'
 : 'workspace';
 }

 isFullscreenOpen() {
 return Boolean(
 window.FullscreenPlayer?.isOpen
 );
 }

 hasEntitiesAboveFullscreen() {
 const fullscreenIndex =
 this.surfaceOrder.indexOf(
 'fullscreen'
 );

 if (fullscreenIndex === -1) {
 return false;
 }

 return this.surfaceOrder
 .slice(fullscreenIndex + 1)
 .some(
 type => this._isEntityType(type)
 );
 }

 isFullscreenTopSurface() {
 return (
 this.getTopSurfaceType() ===
 'fullscreen'
 );
 }

 shouldEntitiesBeAboveFullscreen() {
 return this.hasEntitiesAboveFullscreen();
 }

 ownsFullscreenOrigin() {
 return this.hasEntitiesAboveFullscreen();
 }

 isElevatedSession() {
 return this.hasEntitiesAboveFullscreen();
 }

 notifyFullscreenOpened() {
 this._raiseSurface(
 'fullscreen'
 );
 }

 notifyFullscreenClosed() {
 this._removeSurface(
 'fullscreen'
 );

 const topEntity =
 this.getTopType();

 if (topEntity) {
 this._setViewVisible(
 topEntity
 );

 this._restoreSurfaceState(
 topEntity
 );
 }

 this._syncLayers();
 }

 _getView(type) {
 if (type === 'artist') {
 return window.ArtistView || null;
 }

 if (type === 'album') {
 return window.AlbumView || null;
 }

 return null;
 }

 _getElement(type) {
 if (type === 'artist') {
 return document.getElementById(
 'artist-overlay'
 );
 }

 if (type === 'album') {
 return document.getElementById(
 'album-overlay'
 );
 }

 if (type === 'fullscreen') {
 return document.getElementById(
 'fullscreen-overlay'
 );
 }

 return null;
 }

 _getEntityId(type, entity) {
 if (!entity) {
 return null;
 }

 if (type === 'artist') {
 const value =
 entity.id ||
 entity.key ||
 entity.name ||
 '';

 return value
 ? String(value)
 : null;
 }

 const value =
 entity.id ||
 entity.key ||
 (
 Array.isArray(entity.tracks)
 ? entity.tracks[0]?.id
 : null
 ) ||
 entity.title ||
 '';

 return value
 ? String(value)
 : null;
 }

 _captureSearchState() {
 const input =
 window.Search?.inputEl ||
 document.getElementById(
 'search-input'
 );

 return {
 query:
 input?.value || '',
 placeholder:
 input?.getAttribute(
 'placeholder'
 ) || ''
 };
 }

 _captureWorkspaceState() {
 const librarySortConfig =
 window.LibraryViews?.sortConfig &&
 typeof window.LibraryViews.sortConfig ===
 'object'
 ? Object.fromEntries(
 Object.entries(
 window.LibraryViews.sortConfig
 ).map(
 ([view, config]) => [
 view,
 {
 ...config
 }
 ]
 )
 )
 : null;
 const trackSortConfig =
 window.sortConfig &&
 typeof window.sortConfig ===
 'object'
 ? {
 ...window.sortConfig
 }
 : null;
 const settingsContainer =
 document.getElementById(
 'settings-view-container'
 );
 const settingsOpen =
 Boolean(
 settingsContainer &&
 !settingsContainer.classList.contains(
 'hidden'
 )
 );
 return {
 search:
 this._captureSearchState(),
 libraryView:
 window.LibraryViews?.currentView ||
 'tracks',
 libraryScrollTop:
 document.getElementById(
 'library-grid-view'
 )?.scrollTop || 0,
 trackScrollTop:
 document.getElementById(
 'tracklist-body'
 )?.scrollTop || 0,
 activeNav:
 window.state?.activeNav ||
 'library',
 librarySortConfig,
 trackSortConfig,
 settingsOpen,
 settingsCategory:
 window.SettingsView?.currentCat ||
 'all',
 settingsScrollTop:
 settingsContainer?.scrollTop || 0
 };
 }

 _ensureWorkspaceState() {
 if (this.workspaceState) {
 return;
 }

 this.workspaceState =
 this._captureWorkspaceState();
 }

 _createDefaultSurfaceState(type) {
 if (type === 'artist') {
 return {
 search: {
 query: '',
 placeholder: ''
 },
 activePage: 'albums',
 sortConfig: {
 field: 'year',
 order: 'asc'
 },
 albumsScrollTop: 0,
 tracksScrollTop: 0
 };
 }

 return {
 search: {
 query: '',
 placeholder: ''
 },
 activeSearchQuery: '',
 sortConfig: {
 field: 'trackNumber',
 asc: true
 },
 trackScrollTop: 0
 };
 }

 _captureSurfaceState(type) {
 const record =
 this.surfaceState[type];

 const view =
 this._getView(type);

 if (
 !record ||
 !record.visible ||
 !view
 ) {
 return;
 }

 const search =
 this._captureSearchState();

 if (type === 'artist') {
 record.state = {
 search,
 activePage:
 view.activePage ||
 'albums',
 sortConfig: {
 ...(
 view.sortConfig ||
 {
 field: 'year',
 order: 'asc'
 }
 )
 },
 albumsScrollTop:
 document.getElementById(
 'artist-albums-grid'
 )?.parentElement?.scrollTop || 0,
 tracksScrollTop:
 document.getElementById(
 'artist-tracklist-body'
 )?.scrollTop || 0
 };

 return;
 }

 record.state = {
 search,
 activeSearchQuery:
 view.activeSearchQuery ||
 '',
 sortConfig: {
 ...(
 view.currentSort ||
 {
 field: 'trackNumber',
 asc: true
 }
 )
 },
 trackScrollTop:
 document.getElementById(
 'album-tracklist-body'
 )?.scrollTop || 0
 };
 }

 _restoreSurfaceSearch(
 type,
 searchState,
 fallbackQuery = ''
 ) {
 const search =
 window.Search;

 const input =
 search?.inputEl ||
 document.getElementById(
 'search-input'
 );

 if (!input) {
 return;
 }

 const query =
 String(
 searchState?.query ??
 fallbackQuery ??
 ''
 );

 input.value =
 query;

 if (
 typeof search?._toggleClearButton ===
 'function'
 ) {
 search._toggleClearButton(
 query.length > 0
 );
 }

 if (
 typeof search?.hideHistoryDropdown ===
 'function'
 ) {
 search.hideHistoryDropdown();
 }

 if (
 typeof search?.syncContext ===
 'function'
 ) {
 search.syncContext();
 }

 if (
 type === 'album' &&
 window.AlbumView
 ) {
 window.AlbumView.filterTracks(
 query.toLowerCase()
 );
 }
 }

 _restoreSurfaceState(type) {
 const record =
 this.surfaceState[type];

 const view =
 this._getView(type);

 if (
 !record ||
 !record.visible ||
 !view
 ) {
 return;
 }

 const state =
 record.state ||
 this._createDefaultSurfaceState(
 type
 );

 if (type === 'artist') {
 view.activePage =
 state.activePage === 'tracks'
 ? 'tracks'
 : 'albums';

 view.sortConfig = {
 field:
 state.sortConfig?.field ||
 'year',
 order:
 state.sortConfig?.order === 'desc'
 ? 'desc'
 : 'asc'
 };

 view.render();

 requestAnimationFrame(() => {
 const albumsPage =
 document.getElementById(
 'artist-albums-grid'
 )?.parentElement;

 const tracksPage =
 document.getElementById(
 'artist-tracklist-body'
 );

 if (albumsPage) {
 albumsPage.scrollTop =
 Number(
 state.albumsScrollTop
 ) || 0;
 }

 if (tracksPage) {
 tracksPage.scrollTop =
 Number(
 state.tracksScrollTop
 ) || 0;
 }
 });

 this._restoreSurfaceSearch(
 type,
 state.search,
 ''
 );

 return;
 }

 view.currentSort = {
 field:
 state.sortConfig?.field ||
 'trackNumber',
 asc:
 state.sortConfig?.asc !== false
 };

 view.activeSearchQuery =
 state.activeSearchQuery ||
 state.search?.query ||
 '';

 view.renderTracklist();

 requestAnimationFrame(() => {
 const trackBody =
 document.getElementById(
 'album-tracklist-body'
 );

 if (trackBody) {
 trackBody.scrollTop =
 Number(
 state.trackScrollTop
 ) || 0;
 }
 });

 this._restoreSurfaceSearch(
 type,
 state.search,
 view.activeSearchQuery
 );
 }

 _cancelScheduledWorkspaceRestore() {
 if (
 this.workspaceRestoreTimer
 ) {
 clearTimeout(
 this.workspaceRestoreTimer
 );
 this.workspaceRestoreTimer =
 null;
 }

 if (
 this.workspaceRestoreFrame
 ) {
 cancelAnimationFrame(
 this.workspaceRestoreFrame
 );
 this.workspaceRestoreFrame =
 null;
 }
 }

 _scheduleWorkspaceRestore(
 delay = 190
 ) {
 this._cancelScheduledWorkspaceRestore();

 this.workspaceRestoreTimer =
 setTimeout(
 () => {
 this.workspaceRestoreTimer =
 null;

 this.workspaceRestoreFrame =
 requestAnimationFrame(
 () => {
 this.workspaceRestoreFrame =
 null;

 if (
 this.hasOpenSurfaces() ||
 this.isFullscreenOpen()
 ) {
 return;
 }

 this._restoreWorkspaceState();
 this.workspaceState =
 null;
 }
 );
 },
 Math.max(
 0,
 Number(delay) || 0
 )
 );
 }

 _restoreWorkspaceState() {
 const saved =
 this.workspaceState;
 if (!saved) {
 return;
 }

 const input =
 window.Search?.inputEl ||
 document.getElementById(
 'search-input'
 );
 const query =
 String(
 saved.search?.query ||
 ''
 );
 const savedLibraryScrollTop =
 Number(
 saved.libraryScrollTop
 ) || 0;
 const savedTrackScrollTop =
 Number(
 saved.trackScrollTop
 ) || 0;

 // Если Entity View был открыт поверх Settings, возвращаем исходный экран настроек целиком.
 if (saved.settingsOpen) {
 const btnSettings =
 document.getElementById(
 'btn-mode-settings'
 );
 const settingsView =
 document.getElementById(
 'sidebar-settings-view'
 );
 const settingsContainer =
 document.getElementById(
 'settings-view-container'
 );
 const musicView =
 document.getElementById(
 'sidebar-music-view'
 );
 const mainHeaderBar =
 document.getElementById(
 'main-header-bar'
 );
 const libraryTabs =
 document.getElementById(
 'library-tabs'
 );
 const tracklistView =
 document.getElementById(
 'tracklist-view'
 );
 const gridView =
 document.getElementById(
 'library-grid-view'
 );
 const emptyState =
 document.getElementById(
 'empty-state'
 );

 btnSettings?.classList.add(
 'active'
 );
 settingsView?.classList.remove(
 'hidden'
 );
 settingsContainer?.classList.remove(
 'hidden'
 );
 musicView?.classList.add(
 'hidden'
 );
 mainHeaderBar?.classList.add(
 'hidden'
 );
 libraryTabs?.classList.add(
 'hidden'
 );
 tracklistView?.classList.add(
 'hidden'
 );
 gridView?.classList.add(
 'hidden'
 );
 emptyState?.classList.add(
 'hidden'
 );

 const settingsCategory =
 saved.settingsCategory ||
 'all';

 document.querySelectorAll(
 '#sidebar-settings-view .nav-item[data-settings-cat]'
 ).forEach(
 item => {
 item.classList.toggle(
 'active',
 item.dataset.settingsCat ===
 settingsCategory
 );
 }
 );

 if (
 window.SettingsView &&
 window.SettingsView.currentCat !==
 settingsCategory
 ) {
 window.SettingsView.currentCat =
 settingsCategory;
 }

 if (settingsContainer) {
 settingsContainer.scrollTop =
 Number(
 saved.settingsScrollTop
 ) || 0;
 }

 window.Search?.syncContext?.();
 return;
 }

 // Восстанавливаем снимок сортировки до повторного рендера Workspace.
 if (
 saved.librarySortConfig &&
 window.LibraryViews?.sortConfig
 ) {
 Object.entries(
 saved.librarySortConfig
 ).forEach(
 ([view, config]) => {
 if (
 !config ||
 typeof config !==
 'object'
 ) {
 return;
 }
 window.LibraryViews.sortConfig[
 view
 ] = {
 ...config
 };
 }
 );
 }

 // Сохраняем совместимость со старым состоянием сортировки основной таблицы.
 if (
 saved.trackSortConfig &&
 window.sortConfig &&
 typeof window.sortConfig ===
 'object'
 ) {
 Object.assign(
 window.sortConfig,
 saved.trackSortConfig
 );
 }

 if (input) {
 input.value =
 query;
 window.Search
 ?._toggleClearButton(
 query.length > 0
 );
 window.Search
 ?.hideHistoryDropdown?.();
 }

 if (
 saved.libraryView &&
 window.LibraryViews &&
 window.state?.activeNav ===
 'library'
 ) {
 window.LibraryViews.currentView =
 saved.libraryView;
 document
 .querySelectorAll(
 '.library-tab'
 )
 .forEach(
 tab => {
 tab.classList.toggle(
 'active',
 tab.dataset.view ===
 saved.libraryView
 );
 }
 );
 }

 window.Search
 ?.syncContext();

 if (
 query &&
 typeof window.Search
 ?.executeSearch ===
 'function'
 ) {
 window.Search.executeSearch(
 query
 );
 } else if (
 window.LibraryViews
 ) {
 window.LibraryViews.switchView(
 saved.libraryView ||
 window.LibraryViews.currentView ||
 'tracks'
 );
 }

 const grid =
 document.getElementById(
 'library-grid-view'
 );
 const trackBody =
 document.getElementById(
 'tracklist-body'
 );

 if (grid) {
 grid.scrollTop =
 savedLibraryScrollTop;
 }

 if (trackBody) {
 trackBody.scrollTop =
 savedTrackScrollTop;

 if (
 saved.libraryView ===
 'tracks' &&
 window.Tracklist
 ) {
 window.Tracklist.render();
 }
 }

 requestAnimationFrame(
 () => {
 const currentGrid =
 document.getElementById(
 'library-grid-view'
 );
 const currentTrackBody =
 document.getElementById(
 'tracklist-body'
 );

 if (currentGrid) {
 currentGrid.scrollTop =
 savedLibraryScrollTop;
 }

 if (currentTrackBody) {
 currentTrackBody.scrollTop =
 savedTrackScrollTop;
 }
 }
 );
 }

 _setViewVisible(type) {
 const view =
 this._getView(type);

 if (!view) {
 return;
 }

 this.routing = true;

 try {
 view.show?.();
 } finally {
 this.routing = false;
 }
 }

 _setViewHidden(
 type,
 immediate = false
 ) {
 const view =
 this._getView(type);

 if (!view) {
 return;
 }

 this.routing = true;

 try {
 view.hide?.({
 immediate
 });
 } finally {
 this.routing = false;
 }
 }

 _getSurfaceZIndex(type) {
 const index =
 this.surfaceOrder.indexOf(type);

 if (index === -1) {
 return null;
 }

 return (
 this.baseEntityZ +
 index * this.zStep
 );
 }

 _syncLayers() {
 const fullscreen =
 this._getElement(
 'fullscreen'
 );
 const workspace =
 document.querySelector(
 '.workspace'
 );
 const fullscreenIndex =
 this.surfaceOrder.indexOf(
 'fullscreen'
 );
 const fullscreenActive =
 Boolean(
 this.isFullscreenOpen() &&
 fullscreen &&
 fullscreenIndex !== -1
 );
 const topSurfaceType =
 this.getTopSurfaceType();
 const normalBaseZ =
 this.baseEntityZ;
 const fullscreenZ =
 2000000;
 const elevatedWorkspaceZ =
 3000000;

 const entityAboveFullscreen =
 fullscreenActive &&
 this.surfaceOrder
 .slice(
 fullscreenIndex + 1
 )
 .some(
 type =>
 this._isEntityType(type)
 );

 if (workspace) {
 if (entityAboveFullscreen) {
 workspace.style.setProperty(
 'z-index',
 String(elevatedWorkspaceZ),
 'important'
 );
 } else {
 workspace.style.removeProperty(
 'z-index'
 );
 }
 }

 ['artist', 'album']
 .forEach(type => {
 const record =
 this.surfaceState[type];
 const element =
 this._getElement(type);

 if (!element) {
 return;
 }

 const surfaceIndex =
 this.surfaceOrder.indexOf(
 type
 );
 const inStack =
 surfaceIndex !== -1;

 const isClosing =
 Boolean(
 element.classList.contains(
 'album-closing'
 ) ||
 element.classList.contains(
 'artist-closing'
 )
 );

 const visible =
 Boolean(
 inStack &&
 (
 record?.visible ||
 isClosing
 )
 );

 let zIndex = null;
 let isUnderFullscreen = false;
 let isOverFullscreen = false;

 if (visible) {
 if (!fullscreenActive) {
 zIndex =
 normalBaseZ +
 surfaceIndex *
 this.zStep;
 } else if (
 surfaceIndex <
 fullscreenIndex
 ) {
 isUnderFullscreen = true;
 zIndex =
 normalBaseZ +
 surfaceIndex *
 this.zStep;
 } else {
 isOverFullscreen = true;
 zIndex =
 normalBaseZ +
 surfaceIndex *
 this.zStep;
 }
 }

 element.classList.toggle(
 'entity-surface-visible',
 visible
 );
 element.classList.toggle(
 'entity-surface-top',
 visible &&
 type === topSurfaceType
 );
 element.classList.toggle(
 'entity-under-fullscreen',
 isUnderFullscreen
 );
 element.classList.toggle(
 'entity-over-fullscreen',
 isOverFullscreen
 );

 if (
 visible &&
 zIndex !== null
 ) {
 element.style.setProperty(
 'z-index',
 String(zIndex),
 'important'
 );
 element.style.setProperty(
 'visibility',
 'visible',
 'important'
 );
 } else {
 element.style.removeProperty(
 'z-index'
 );
 element.style.removeProperty(
 'visibility'
 );
 }

 element.setAttribute(
 'aria-hidden',
 visible
 ? 'false'
 : 'true'
 );
 });

 if (fullscreen) {
 if (fullscreenActive) {
 fullscreen.style.setProperty(
 'z-index',
 String(fullscreenZ),
 'important'
 );
 } else {
 fullscreen.style.removeProperty(
 'z-index'
 );
 }
 }

 document.body.classList.toggle(
 'entity-surface-active',
 this.hasOpenSurfaces()
 );
 document.body.classList.toggle(
 'entity-surface-elevated',
 entityAboveFullscreen
 );
 document.body.classList.toggle(
 'fullscreen-over-entities',
 fullscreenActive &&
 topSurfaceType ===
 'fullscreen'
 );

 window.AlbumCoverViewer
 ?.syncSurfaceContext?.();
 }

 async openArtist(
 artist,
 options = {}
 ) {
 return this.open(
 'artist',
 artist,
 options
 );
 }

 async openAlbum(
 album,
 options = {}
 ) {
 return this.open(
 'album',
 album,
 options
 );
 }

 async open(
 type,
 entity,
 options = {}
 ) {
 if (
 !this._isEntityType(type) ||
 !entity
 ) {
 return false;
 }

  this._cancelScheduledWorkspaceRestore();

 const view =
 this._getView(type);

 const record =
 this.surfaceState[type];

 const entityId =
 this._getEntityId(
 type,
 entity
 );

 if (
 !view ||
 !record ||
 !entityId
 ) {
 return false;
 }

 this._ensureWorkspaceState();

 const previousTop =
 this.getTopType();

 if (
 previousTop &&
 previousTop !== type
 ) {
 this._captureSurfaceState(
 previousTop
 );
 }

 const sameEntity =
 record.entityId === entityId &&
 record.entity !== null;

 record.visible = true;

 this._raiseSurface(
 type
 );

 if (sameEntity) {
 this._setViewVisible(
 type
 );

 this._restoreSurfaceState(
 type
 );

 this._syncLayers();

 return true;
 }

 record.entityId =
 entityId;

 record.entity =
 entity;

 record.state =
 this._createDefaultSurfaceState(
 type
 );

 this.routing = true;

 try {
 await view.replaceEntity(
 entity,
 {
 source:
 options.source ||
 null
 }
 );
 } finally {
 this.routing = false;
 }

 if (
 record.entityId !== entityId
 ) {
 return false;
 }

 record.visible = true;

 this._raiseSurface(
 type
 );

 return true;
 }

 bringToFront(type) {
 if (
 !this._isEntityType(type) ||
 !this.surfaceOrder.includes(type)
 ) {
 return false;
 }

 const previousTop =
 this.getTopType();

 if (
 previousTop &&
 previousTop !== type
 ) {
 this._captureSurfaceState(
 previousTop
 );
 }

 const record =
 this.surfaceState[type];

 if (!record) {
 return false;
 }

 record.visible = true;

 this._raiseSurface(
 type
 );

 this._setViewVisible(
 type
 );

 this._restoreSurfaceState(
 type
 );

 this._syncLayers();

 return true;
 }

 popSurface() {
 const topType =
 this.getTopSurfaceType();

 if (
 !this._isEntityType(
 topType
 )
 ) {
 return false;
 }

 this._cancelScheduledWorkspaceRestore();

 this._captureSurfaceState(
 topType
 );

 const record =
 this.surfaceState[
 topType
 ];

 if (record) {
 record.visible = false;
 }

 const fullscreenUnderSurface =
 this.isFullscreenOpen() &&
 this.surfaceOrder.includes(
 'fullscreen'
 ) &&
 this.surfaceOrder.indexOf(
 topType
 ) >
 this.surfaceOrder.indexOf(
 'fullscreen'
 );

 const closeDelay =
 topType === 'artist'
 ? 190
 : 170;

 this._setViewHidden(
 topType,
 false
 );

 if (
 fullscreenUnderSurface
 ) {
 setTimeout(
 () => {
 this._removeSurface(
 topType
 );

 const nextTop =
 this.getTopSurfaceType();

 if (
 nextTop ===
 'fullscreen'
 ) {
 window.FullscreenPlayer
 ?.syncAllUI?.();

 return;
 }

 if (
 this._isEntityType(
 nextTop
 )
 ) {
 const nextRecord =
 this.surfaceState[
 nextTop
 ];

 if (nextRecord) {
 nextRecord.visible =
 true;
 }

 this._setViewVisible(
 nextTop
 );

 this._restoreSurfaceState(
 nextTop
 );

 this._syncLayers();
 }
 },
 closeDelay
 );

 return true;
 }

 const remainingEntities =
 this.surfaceOrder.some(
 type =>
 type !== topType &&
 this._isEntityType(type)
 );

 if (
 remainingEntities
 ) {
 setTimeout(
 () => {
 this._removeSurface(
 topType
 );

 const nextTop =
 this.getTopSurfaceType();

 if (
 this._isEntityType(
 nextTop
 )
 ) {
 const nextRecord =
 this.surfaceState[
 nextTop
 ];

 if (nextRecord) {
 nextRecord.visible =
 true;
 }

 this._setViewVisible(
 nextTop
 );

 this._restoreSurfaceState(
 nextTop
 );

 this._syncLayers();
 }
 },
 closeDelay
 );

 return true;
 }

 setTimeout(
 () => {
 this._removeSurface(
 topType
 );
 },
 closeDelay
 );

 this._scheduleWorkspaceRestore(
 closeDelay
 );

 return true;
 }

 closeToBase() {
 this._cancelScheduledWorkspaceRestore();

 const entityTypes =
 this.surfaceOrder.filter(
 type =>
 this._isEntityType(type)
 );

 entityTypes.forEach(type => {
 const record =
 this.surfaceState[type];

 if (record) {
 record.visible = false;
 }

 this._setViewHidden(
 type,
 true
 );

 this._removeSurfaceToken(
 type
 );
 });

 this._syncLayers();

 if (!this.isFullscreenOpen()) {
 this._restoreWorkspaceState();
 this.workspaceState = null;
 }
 }

 reset() {
 this.closeToBase();

 this.surfaceState = {
 artist:
 this._createSurfaceRecord(
 'artist'
 ),
 album:
 this._createSurfaceRecord(
 'album'
 )
 };

 if (!this.isFullscreenOpen()) {
 this._removeSurfaceToken(
 'fullscreen'
 );
 }

 this._syncLayers();
 }

 _hasBlockingModal() {
 return Boolean(
 document.querySelector(
 '.modal-overlay:not(.hidden)'
 )
 );
 }

 _handleEscape(event) {
 if (
 event.key !== 'Escape'
 ) {
 return;
 }

 if (
 this._hasBlockingModal()
 ) {
 return;
 }

 if (
 window.AlbumCoverViewer?.isOpen
 ) {
 return;
 }

 const topType =
 this.getTopSurfaceType();

 if (
 !this._isEntityType(
 topType
 )
 ) {
 return;
 }

 event.preventDefault();
 event.stopPropagation();
 event.stopImmediatePropagation();

 this.popSurface();
 }
}

window.EntitySurfaceManager =
 new EntitySurfaceManager();

document.addEventListener(
 'DOMContentLoaded',
 () => {
 window.EntitySurfaceManager.init();
 }
);

