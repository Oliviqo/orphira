/**
 * ORPHIRA - MUSIC ENTITY NAVIGATION
 *
 * Единый presentation/navigation слой для кликабельных музыкальных сущностей.
 *
 * Track -> AlbumIdentity -> AlbumView
 * Artist Credit -> ArtistIdentity -> ArtistView
 *
 * Модуль никогда не изменяет metadata, playback state или storage.
 */
class EntityNavigationManager {
 constructor() {
 this.albumTargets = new WeakMap();
 this.artistTargets = new WeakMap();
 this.initialized = false;
 }

 init() {
 if (this.initialized) {
 return;
 }

 this.initialized = true;

 document.addEventListener(
 'click',
 (event) => {
 this._handleCapturedClick(event);
 },
 true
 );
 }

 _normalizeText(value) {
 return String(value || '')
 .normalize('NFKC')
 .replace(/\s+/g, ' ')
 .trim()
 .toLowerCase();
 }

 _isUnknownAlbum(track) {
 const album =
 this._normalizeText(
 track?.album
 );

 return (
 !album ||
 album === 'unknown album'
 );
 }

 _isUnknownArtist(value) {
 const artist =
 this._normalizeText(value);

 return (
 !artist ||
 artist === 'unknown artist' ||
 artist === 'various artists'
 );
 }

 _getTrackNavigationKey(track) {
 if (!track) {
 return '';
 }

 return String(
 track.id ||
 track.path ||
 ''
 );
 }

 _getCurrentAlbumTrackId() {
 const tracks =
 window.AlbumView
 ?.currentAlbumTracks;

 if (
 !Array.isArray(tracks) ||
 tracks.length === 0
 ) {
 return null;
 }

 return (
 tracks.find(track => track?.id)
 ?.id ||
 null
 );
 }

 _getCurrentAlbumReleaseId() {
 const album =
 window.AlbumView
 ?.currentAlbumInfo;

 if (!album) {
 return '';
 }

 return String(
 album.id ||
 album.key ||
 ''
 );
 }

 _getCurrentArtistId() {
 return String(
 window.ArtistView
 ?.currentArtist
 ?.id ||
 ''
 );
 }

 resolveAlbum(track) {
 if (
 !track ||
 !track.id ||
 this._isUnknownAlbum(track) ||
 !window.AlbumIdentity ||
 typeof window.AlbumIdentity
 .findReleaseByTrackId !==
 'function'
 ) {
 return null;
 }

 const library =
 Array.isArray(
 window.state?.library
 )
 ? window.state.library
 : [];

 return (
 window.AlbumIdentity
 .findReleaseByTrackId(
 library,
 track.id
 ) ||
 null
 );
 }

 resolveArtist(
 track,
 artistId = null,
 artistName = null
 ) {
 if (
 !track ||
 !window.ArtistIdentity
 ) {
 return null;
 }

 if (artistId) {
 const byId =
 window.ArtistIdentity
 .findById(
 artistId
 );

 if (
 byId &&
 !this._isUnknownArtist(
 byId.name
 )
 ) {
 return byId;
 }
 }

 if (artistName) {
 const byName =
 window.ArtistIdentity
 .findByName(
 artistName
 );

 if (
 byName &&
 !this._isUnknownArtist(
 byName.name
 )
 ) {
 return byName;
 }
 }

 const resolved =
 window.ArtistIdentity
 .findForTrack(
 track,
 artistName
 );

 if (
 !resolved ||
 this._isUnknownArtist(
 resolved.name
 )
 ) {
 return null;
 }

 return resolved;
 }

 getArtistCredits(track) {
 if (
 !track ||
 !window.ArtistIdentity ||
 typeof window.ArtistIdentity
 .getTrackCredits !==
 'function'
 ) {
 return [];
 }

 return window.ArtistIdentity
 .getTrackCredits(track)
 .filter(credit => (
 credit &&
 credit.id &&
 !this._isUnknownArtist(
 credit.name
 )
 ));
 }

 clearTarget(element) {
 if (!element) {
 return;
 }

 this.albumTargets.delete(
 element
 );
 this.artistTargets.delete(
 element
 );

 element.removeAttribute(
 'data-entity-navigation'
 );
 element.classList.remove(
 'entity-link'
 );
 }

 bindAlbumTarget(
 element,
 track
 ) {
 if (!element) {
 return false;
 }

 this.clearTarget(
 element
 );

 if (
 !track ||
 !track.id ||
 this._isUnknownAlbum(track)
 ) {
 return false;
 }

 this.albumTargets.set(
 element,
 track
 );

 element.setAttribute(
 'data-entity-navigation',
 'album'
 );
 element.classList.add(
 'entity-link'
 );

 return true;
 }

 bindArtistTarget(
 element,
 track,
 credit
 ) {
 if (
 !element ||
 !track ||
 !credit ||
 !credit.id ||
 this._isUnknownArtist(
 credit.name
 )
 ) {
 return false;
 }

 this.clearTarget(
 element
 );

 this.artistTargets.set(
 element,
 {
 track,
 artistId:
 credit.id,
 artistName:
 credit.name
 }
 );

 element.setAttribute(
 'data-entity-navigation',
 'artist'
 );
 element.classList.add(
 'entity-link'
 );

 return true;
 }

 renderArtistCredits(
 container,
 track,
 options = {}
 ) {
 if (!container) {
 return;
 }

 const separator =
 options.separator !==
 undefined
 ? String(options.separator)
 : ', ';

 const fallback =
 options.fallback !==
 undefined
 ? String(options.fallback)
 : String(
 track?.artist ||
 ''
 );

 this.clearTarget(
 container
 );
 container.replaceChildren();

 const credits =
 this.getArtistCredits(
 track
 );

 if (credits.length === 0) {
 container.textContent =
 fallback;
 return;
 }

 credits.forEach(
 (credit, index) => {
 if (index > 0) {
 const separatorNode =
 document.createElement(
 'span'
 );
 separatorNode.className =
 'entity-credit-separator';
 separatorNode.textContent =
 separator;
 container.appendChild(
 separatorNode
 );
 }

 const creditElement =
 document.createElement(
 'span'
 );
 creditElement.className =
 'entity-credit';
 creditElement.textContent =
 credit.name;

 this.bindArtistTarget(
 creditElement,
 track,
 credit
 );

 container.appendChild(
 creditElement
 );
 }
 );
 }

 renderArtistAlbumLine(
 container,
 track,
 options = {}
 ) {
 if (!container) {
 return;
 }

 const separator =
 options.albumSeparator !==
 undefined
 ? String(
 options.albumSeparator
 )
 : ' • ';

 this.clearTarget(
 container
 );
 container.replaceChildren();

 const credits =
 this.getArtistCredits(
 track
 );

 if (credits.length > 0) {
 credits.forEach(
 (credit, index) => {
 if (index > 0) {
 const creditSeparator =
 document.createElement(
 'span'
 );
 creditSeparator.className =
 'entity-credit-separator';
 creditSeparator.textContent =
 ', ';
 container.appendChild(
 creditSeparator
 );
 }

 const creditElement =
 document.createElement(
 'span'
 );
 creditElement.className =
 'entity-credit';
 creditElement.textContent =
 credit.name;

 this.bindArtistTarget(
 creditElement,
 track,
 credit
 );

 container.appendChild(
 creditElement
 );
 }
 );
 } else {
 const artistText =
 document.createElement(
 'span'
 );
 artistText.textContent =
 track?.artist ||
 'Unknown Artist';
 container.appendChild(
 artistText
 );
 }

 if (!this._isUnknownAlbum(track)) {
 const albumSeparator =
 document.createElement(
 'span'
 );
 albumSeparator.className =
 'entity-credit-separator';
 albumSeparator.textContent =
 separator;

 const albumElement =
 document.createElement(
 'span'
 );
 albumElement.className =
 'entity-album';
 albumElement.textContent =
 String(track.album);

 this.bindAlbumTarget(
 albumElement,
 track
 );

 container.appendChild(
 albumSeparator
 );
 container.appendChild(
 albumElement
 );
 }
 }

 captureNavigationSource() {
 if (
 window.EntitySurfaceManager
 ?.hasOpenSurfaces()
 ) {
 return {
 type: 'entity-surface',
 origin:
 window.EntitySurfaceManager
 .getOrigin()
 };
 }

 return {
 type: 'library',
 searchState:
 window.NavigationHistory
 ?.captureSearchState() || {
 query:
 window.Search
 ?.inputEl
 ?.value ||
 '',
 placeholder:
 window.Search
 ?.inputEl
 ?.getAttribute(
 'placeholder'
 ) ||
 window.i18n?.t(
 'search'
 ) ||
 'Search track, artist, album...'
 },
 libraryView:
 window.LibraryViews
 ?.currentView ||
 'tracks',
 libraryScrollTop:
 document.getElementById(
 'library-grid-view'
 )?.scrollTop ||
 0
 };
 }

 async openAlbum(
 track,
 source = null
 ) {
 const album =
 this.resolveAlbum(
 track
 );

 if (!album) {
 return false;
 }

 if (
 window.EntitySurfaceManager
 ) {
 return await window.EntitySurfaceManager
 .openAlbum(
 album,
 {
 source
 }
 );
 }

 if (!window.AlbumView) {
 return false;
 }

 await window.AlbumView
 .replaceEntity(
 album
 );

 return true;
 }

 async openArtist(
 track,
 artistId = null,
 artistName = null,
 source = null
 ) {
 const artist =
 this.resolveArtist(
 track,
 artistId,
 artistName
 );

 if (!artist) {
 return false;
 }

 if (
 window.EntitySurfaceManager
 ) {
 return await window.EntitySurfaceManager
 .openArtist(
 artist,
 {
 source
 }
 );
 }

 if (!window.ArtistView) {
 return false;
 }

 await window.ArtistView
 .replaceEntity(
 artist
 );

 return true;
 }

 async restoreAlbumNavigationState(
 state
 ) {
 const trackId =
 state?.trackId;

 if (
 !trackId ||
 !window.AlbumIdentity
 ) {
 return false;
 }

 const release =
 window.AlbumIdentity
 .findReleaseByTrackId(
 window.state?.library ||
 [],
 trackId
 );

 if (!release) {
 return false;
 }

 if (
 window.EntitySurfaceManager
 ) {
 return await window.EntitySurfaceManager
 .openAlbum(
 release
 );
 }

 if (!window.AlbumView) {
 return false;
 }

 await window.AlbumView
 .replaceEntity(
 release
 );

 return true;
 }

 _handleCapturedClick(event) {
 if (
 event.defaultPrevented ||
 event.button !== 0
 ) {
 return;
 }

 const target =
 event.target?.closest?.(
 '[data-entity-navigation]'
 );
 if (!target) {
 return;
 }

 const fullscreenOverlay =
 target.closest?.(
 '#fullscreen-overlay'
 );
 if (fullscreenOverlay) {
 event.preventDefault();
 event.stopPropagation();
 event.stopImmediatePropagation();
 return;
 }

 const type =
 target.getAttribute(
 'data-entity-navigation'
 );

 if (
 type !== 'album' &&
 type !== 'artist'
 ) {
 return;
 }

 const source =
 this.captureNavigationSource();

 event.preventDefault();
 event.stopPropagation();
 event.stopImmediatePropagation();

 if (type === 'album') {
 const track =
 this.albumTargets.get(
 target
 );

 if (track) {
 this.openAlbum(
 track,
 source
 );
 }

 return;
 }

 const artistTarget =
 this.artistTargets.get(
 target
 );

 if (!artistTarget) {
 return;
 }

 this.openArtist(
 artistTarget.track,
 artistTarget.artistId,
 artistTarget.artistName,
 source
 );
 }
}

window.EntityNavigation =
 new EntityNavigationManager();

window.EntityNavigation.init();