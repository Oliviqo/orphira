class ArtistStoryManager {
 constructor() {
 this.panelEl = null;
 this.statusEl = null;
 this.teaserEl = null;
 this.surfaceEl = null;
 this.bodyEl = null;
 this.factsEl = null;
 this.titleEl = null;
 this.thumbEl = null;
 this.languageEl = null;
 this.sourceLinkEl = null;
 this.licenseLinkEl = null;
 this.currentArtistId = null;
 this.currentInfo = null;
 this.requestToken = 0;
 this.isExpanded = false;
 this.initialized = false;
 this.sessionCache =
 new Map();
 this.linkPreviewShowTimer = null;
 this.linkPreviewHideTimer = null;
 }

 init() {
 if (this.initialized) {
 return;
 }

 this.panelEl =
 document.querySelector(
 '#artist-overlay .artist-left-panel'
 );

 if (!this.panelEl) {
 return;
 }

 this.initialized = true;
 this._createInterface();
 }

 _createInterface() {
 const status =
 document.createElement('div');

 status.className =
 'artist-story-status hidden';

 const statusText =
 document.createElement('span');

 statusText.className =
 'artist-story-status-text';

 status.appendChild(
 statusText
 );

 const teaser =
 document.createElement('div');

 teaser.className =
 'artist-story-teaser hidden';

 const teaserText =
 document.createElement('span');

 teaserText.className =
 'artist-story-teaser-text';

 const moreButton =
 document.createElement('button');

 moreButton.type =
 'button';

 moreButton.className =
 'artist-story-more';

 moreButton.setAttribute(
 'data-i18n',
 'artist_story_more'
 );

 moreButton.textContent =
 'More…';

 moreButton.addEventListener(
 'click',
 event => {
 event.preventDefault();
 event.stopPropagation();

 this.expand(
 moreButton
 );
 }
 );

 teaser.appendChild(
 teaserText
 );

 teaser.appendChild(
 document.createTextNode(' ')
 );

 teaser.appendChild(
 moreButton
 );

 const surface =
 document.createElement('div');

 surface.className =
 'artist-story-surface';

 const header =
 document.createElement('div');

 header.className =
 'artist-story-header';

 const backButton =
 document.createElement('button');

 backButton.type =
 'button';

 backButton.className =
 'artist-story-back';

 backButton.setAttribute(
 'data-i18n-tooltip',
 'artist_story_back'
 );

 backButton.innerHTML = `
 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
 <path d="M15 5l-7 7 7 7"></path>
 </svg>
 `;

 backButton.addEventListener(
 'click',
 event => {
 event.preventDefault();
 event.stopPropagation();
 this.collapse();
 }
 );

 const identity =
 document.createElement('div');

 identity.className =
 'artist-story-identity';

 const thumb =
 document.createElement('div');

 thumb.className =
 'artist-story-thumb';

 const heading =
 document.createElement('div');

 heading.className =
 'artist-story-heading';

 const eyebrow =
 document.createElement('div');

 eyebrow.className =
 'artist-story-eyebrow';

 eyebrow.setAttribute(
 'data-i18n',
 'artist_story_title'
 );

 eyebrow.textContent =
 'Artist Story';

 const title =
 document.createElement('div');

 title.className =
 'artist-story-name';

 heading.appendChild(
 eyebrow
 );

 heading.appendChild(
 title
 );

 identity.appendChild(
 thumb
 );

 identity.appendChild(
 heading
 );

 header.appendChild(
 backButton
 );

 header.appendChild(
 identity
 );

 const scroll =
 document.createElement('div');

 scroll.className =
 'artist-story-scroll';

 const facts =
 document.createElement('div');

 facts.className =
 'artist-story-facts';

 const body =
 document.createElement('div');

 body.className =
 'artist-story-body';

 scroll.appendChild(
 facts
 );

 scroll.appendChild(
 body
 );

 const footer =
 document.createElement('div');

 footer.className =
 'artist-story-footer';

 const language =
 document.createElement('span');

 language.className =
 'artist-story-language';

 const sourceLink =
 document.createElement('button');

 sourceLink.type =
 'button';

 sourceLink.className =
 'artist-story-source-link';

 sourceLink.textContent =
 'Wikipedia';

 sourceLink.addEventListener(
 'click',
 () => {
 this._openExternal(
 this.currentInfo
 ?.source?.url
 );
 }
 );

 const separator =
 document.createElement('span');

 separator.textContent =
 '·';

 const licenseLink =
 document.createElement('button');

 licenseLink.type =
 'button';

 licenseLink.className =
 'artist-story-license-link';

 licenseLink.textContent =
 'CC BY-SA';

 licenseLink.addEventListener(
 'click',
 () => {
 this._openExternal(
 this.currentInfo
 ?.source
 ?.licenseUrl
 );
 }
 );

 footer.appendChild(
 language
 );

 footer.appendChild(
 sourceLink
 );

 footer.appendChild(
 separator
 );

 footer.appendChild(
 licenseLink
 );

 surface.appendChild(
 header
 );

 surface.appendChild(
 scroll
 );

 surface.appendChild(
 footer
 );

 this.panelEl.appendChild(
 status
 );

 this.panelEl.appendChild(
 teaser
 );

 this.panelEl.appendChild(
 surface
 );

 this.statusEl =
 status;
 this.teaserEl =
 teaser;
 this.surfaceEl =
 surface;
 this.bodyEl =
 body;
 this.factsEl =
 facts;
 this.titleEl =
 title;
 this.thumbEl =
 thumb;
 this.languageEl =
 language;
 this.sourceLinkEl =
 sourceLink;
 this.licenseLinkEl =
 licenseLink;

 document.addEventListener(
 'keydown',
 event => {
 if (
 event.key !== 'Escape' ||
 !this.isExpanded
 ) {
 return;
 }

 event.preventDefault();
 event.stopPropagation();
 event.stopImmediatePropagation();

 this.collapse();
 },
 true
 );

 window.i18n?.updateDOM();
 }

  _getLinkPreview() {
 if (!this.surfaceEl) {
 return null;
 }

 let preview =
 this.surfaceEl.querySelector(
 '.artist-story-link-preview'
 );

 if (preview) {
 return preview;
 }

 preview =
 document.createElement(
 'div'
 );

 preview.className =
 'artist-story-link-preview';

 preview.setAttribute(
 'aria-hidden',
 'true'
 );

 this.surfaceEl.appendChild(
 preview
 );

 return preview;
 }

 _showLinkPreview(url) {
  if (!url) return;
  clearTimeout(this.linkPreviewHideTimer);
  clearTimeout(this.linkPreviewShowTimer);
  this.linkPreviewShowTimer = setTimeout(() => {
   const preview = this._getLinkPreview();
   if (!preview) return;
   preview.textContent = String(url);
   preview.classList.add('is-visible');
  }, 520);
 }

 _hideLinkPreview() {
  clearTimeout(this.linkPreviewShowTimer);
  clearTimeout(this.linkPreviewHideTimer);
  this.linkPreviewHideTimer = setTimeout(() => {
   const preview = this.surfaceEl?.querySelector('.artist-story-link-preview');
   preview?.classList.remove('is-visible');
  }, 300);
 }

 _openExternal(
 url
 ) {
 if (
 !url ||
 !window.api?.os
 ?.openExternal
 ) {
 return;
 }

 window.api.os.openExternal(
 url
 );
 }

 _getLanguage() {
 return (
 window.i18n?.currentLang ||
 'en'
 );
 }

 _getCacheKey(
 artist,
 language
 ) {
 return `${
 artist?.id || ''
 }::${
 language || 'en'
 }`;
 }

 _hideStatus() {
 if (!this.statusEl) {
 return;
 }

 this.statusEl.classList.remove(
 'is-loading',
 'is-unavailable'
 );

 this.statusEl.classList.add(
 'hidden'
 );
 }

 _showLoading() {
 if (!this.statusEl) {
 return;
 }

 const text =
 this.statusEl.querySelector(
 '.artist-story-status-text'
 );

 if (text) {
 text.textContent =
 window.i18n?.t(
 'artist_story_searching'
 ) ||
 'Looking for artist biography…';
 }

 this.statusEl.classList.remove(
 'hidden',
 'is-unavailable'
 );

 this.statusEl.classList.add(
 'is-loading'
 );
 }

 _showUnavailable() {
 if (!this.statusEl) {
 return;
 }

 const text =
 this.statusEl.querySelector(
 '.artist-story-status-text'
 );

 if (text) {
 text.textContent =
 window.i18n?.t(
 'artist_story_not_found'
 ) ||
 'Artist biography not found';
 }

 this.statusEl.classList.remove(
 'hidden',
 'is-loading'
 );

 this.statusEl.classList.add(
 'is-unavailable'
 );
 }

 _showLoadFailed() {
 if (!this.statusEl) {
 return;
 }

 const text =
 this.statusEl.querySelector(
 '.artist-story-status-text'
 );

 if (text) {
 text.textContent =
 window.i18n?.t(
 'artist_story_load_failed'
 ) ||
 'Could not load artist biography';
 }

 this.statusEl.classList.remove(
 'hidden',
 'is-loading'
 );

 this.statusEl.classList.add(
 'is-unavailable'
 );
 }

 _hideTeaser() {
 if (!this.teaserEl) {
 return;
 }

 this.teaserEl.classList.remove(
 'is-ready'
 );

 this.teaserEl.classList.add(
 'hidden'
 );
 }

 _showTeaser() {
 if (!this.teaserEl) {
 return;
 }

 this._hideStatus();

 this.teaserEl.classList.remove(
 'hidden'
 );

 requestAnimationFrame(
 () => {
 if (this.currentInfo) {
 this.teaserEl.classList.add(
 'is-ready'
 );
 }
 }
 );
 }

 reset() {
 this.requestToken++;
 this.currentArtistId = null;
 this.currentInfo = null;
 this.isExpanded = false;

 this.panelEl
 ?.classList.remove(
 'artist-story-expanded'
 );

 this.surfaceEl
 ?.classList.remove(
 'is-visible'
 );

 this._hideStatus();
 this._hideTeaser();

 if (this.surfaceEl) {
 this.surfaceEl.style
 .removeProperty(
 '--story-origin-x'
 );

 this.surfaceEl.style
 .removeProperty(
 '--story-origin-y'
 );
 }
 }

 async _loadLastFmFallback(artist, language, token) {
  if (!window.api?.lastfm?.artistInfo) return false;
  try {
   const lastFm = await window.api.lastfm.artistInfo({ artist: artist.name, language });
   if (token !== this.requestToken || this.currentArtistId !== artist.id || !lastFm?.success || !lastFm.biography) return false;
   const biography = String(lastFm.biography || lastFm.summary || '').trim();
   const summary = String(lastFm.summary || biography).trim();
   const fallback = {
    success: true,
    artistName: lastFm.name || artist.name,
    teaser: summary.replace(/\s+/g, ' ').slice(0, 360),
    article: null,
    biography,
    facts: { genres: (lastFm.tags || []).join(', ') },
    language,
    requestedLanguage: language,
    image: lastFm.image || '',
    source: { url: lastFm.url || `https://www.last.fm/music/${encodeURIComponent(artist.name)}`, title: 'Last.fm' }
   };
   this.currentInfo = fallback;
   this.sessionCache.set(this._getCacheKey(artist, language), fallback);
   this._render(artist, fallback);
   this._showTeaser();
   return true;
  } catch (error) {
   console.warn('[ArtistStory] Last.fm biography fallback failed:', error);
   return false;
  }
 }

 async load(
 artist
 ) {
 if (!this.initialized) {
 this.init();
 }

 if (
 !artist?.id ||
 !artist?.name ||
 !this.panelEl ||
 !window.api
 ?.artistInfo?.get
 ) {
 return;
 }

 const language =
 this._getLanguage();

 const cacheKey =
 this._getCacheKey(
 artist,
 language
 );

 const sameContext =
 this.currentArtistId ===
 artist.id;

 if (
 sameContext &&
 this.currentInfo &&
 this.currentInfo
 .requestedLanguage ===
 language
 ) {
 this._render(
 artist,
 this.currentInfo
 );

 this._showTeaser();
 return;
 }

 const token =
 ++this.requestToken;

 this.currentArtistId =
 artist.id;

 this.currentInfo =
 null;

 this.isExpanded =
 false;

 this.panelEl.classList.remove(
 'artist-story-expanded'
 );

 this.surfaceEl.classList.remove(
 'is-visible'
 );

 this._hideStatus();
 this._hideTeaser();

 const cached =
 this.sessionCache.get(
 cacheKey
 );

 if (
 cached?.success &&
 cached.teaser &&
 cached.article
 ) {
 this.currentInfo =
 cached;

 this._render(
 artist,
 cached
 );

 this._showTeaser();
 return;
 }

 if (
 cached?.success === false &&
 cached.reason ===
 'biography-not-found'
 ) {
 this._showUnavailable();
 return;
 }

 this._showLoading();

 try {
 const result =
 await window.api
 .artistInfo.get(
 {
 id:
 artist.id,
 name:
 artist.name
 },
 language
 );

 if (
 token !==
 this.requestToken ||
 this.currentArtistId !==
 artist.id
 ) {
 return;
 }

 if (
 result?.success &&
 result.teaser &&
 result.article
 ) {
 this.sessionCache.set(
 cacheKey,
 result
 );

 this.currentInfo =
 result;

 this._render(
 artist,
 result
 );

 this._showTeaser();
 return;
 }

 if (
 result?.reason ===
 'biography-not-found'
 ) {
  if (await this._loadLastFmFallback(artist, language, token)) return;
 this.sessionCache.set(
 cacheKey,
 {
 success: false,
 reason:
 'biography-not-found'
 }
 );

 this.currentInfo =
 null;
 this._hideTeaser();
 this._showUnavailable();
 return;
 }

 if (await this._loadLastFmFallback(artist, language, token)) return;
 this.currentInfo =
 null;
 this._hideTeaser();
 this._showLoadFailed();
 } catch (error) {
 if (
 token !==
 this.requestToken ||
 this.currentArtistId !==
 artist.id
 ) {
 return;
 }

 if (await this._loadLastFmFallback(artist, language, token)) return;
 this.currentInfo =
 null;
 this._hideTeaser();
 this._showLoadFailed();
 }
 }

 _renderRichText(
 container,
 rich
 ) {
 if (!container) {
 return;
 }

 const text =
 String(
 rich?.text ||
 ''
 );

 const links =
 Array.isArray(
 rich?.links
 )
 ? rich.links
 .filter(
 link =>
 link?.text &&
 link?.url
 )
 : [];

 if (
 !text ||
 links.length === 0
 ) {
 container.textContent =
 text;
 return;
 }

 let cursor = 0;

 links.forEach(
 link => {
 const position =
 text.indexOf(
 link.text,
 cursor
 );

 if (
 position === -1
 ) {
 return;
 }

 if (
 position > cursor
 ) {
 container.appendChild(
 document.createTextNode(
 text.slice(
 cursor,
 position
 )
 )
 );
 }

 const anchor =
 document.createElement(
 'button'
 );

 anchor.type =
 'button';

 anchor.className =
 'artist-story-inline-link';

 anchor.textContent =
 link.text;

 anchor.setAttribute(
 'data-i18n-tooltip',
 'artist_story_open_link'
 );

 anchor.addEventListener(
 'mouseenter',
 () => {
 this._showLinkPreview(
 link.url
 );
 }
 );

 anchor.addEventListener(
 'mouseleave',
 () => {
 this._hideLinkPreview();
 }
 );

 anchor.addEventListener(
 'focus',
 () => {
 this._showLinkPreview(
 link.url
 );
 }
 );

 anchor.addEventListener(
 'blur',
 () => {
 this._hideLinkPreview();
 }
 );

 anchor.addEventListener(
 'click',
 event => {
 event.preventDefault();
 event.stopPropagation();

 this._hideLinkPreview();

 this._openExternal(
 link.url
 );
 }
 );

 container.appendChild(
 anchor
 );

 cursor =
 position +
 link.text.length;
 }
 );

 if (
 cursor < text.length
 ) {
 container.appendChild(
 document.createTextNode(
 text.slice(
 cursor
 )
 )
 );
 }
 }

 _bindTableScrollHandoff(
 viewport
 ) {
 if (!viewport) {
 return;
 }

 let boundaryDirection = 0;
 let boundaryReachedAt = 0;
 let handoffActive = false;

 const handoffDelay = 180;

 const resetBoundaryState =
 () => {
 boundaryDirection = 0;
 boundaryReachedAt = 0;
 handoffActive = false;
 };

 viewport.addEventListener(
 'wheel',
 event => {
 if (
 event.ctrlKey ||
 event.shiftKey ||
 Math.abs(
 event.deltaY
 ) < 0.5
 ) {
 return;
 }

 const direction =
 event.deltaY > 0
 ? 1
 : -1;

 const maximumScrollTop =
 Math.max(
 0,
 viewport.scrollHeight -
 viewport.clientHeight
 );

 if (
 maximumScrollTop <= 0
 ) {
 return;
 }

 const atTop =
 viewport.scrollTop <= 0.5;

 const atBottom =
 viewport.scrollTop >=
 maximumScrollTop - 0.5;

 const atBoundary =
 direction < 0
 ? atTop
 : atBottom;

 if (!atBoundary) {
 resetBoundaryState();
 return;
 }

 const now =
 performance.now();

 if (
 boundaryDirection !==
 direction
 ) {
 boundaryDirection =
 direction;
 boundaryReachedAt =
 now;
 handoffActive =
 false;

 event.preventDefault();
 event.stopPropagation();
 return;
 }

 if (
 !handoffActive &&
 now -
 boundaryReachedAt <
 handoffDelay
 ) {
 event.preventDefault();
 event.stopPropagation();
 return;
 }

 handoffActive =
 true;
 },
 {
 passive: false
 }
 );

 viewport.addEventListener(
 'scroll',
 () => {
 const maximumScrollTop =
 Math.max(
 0,
 viewport.scrollHeight -
 viewport.clientHeight
 );

 const atTrackedBoundary =
 boundaryDirection < 0
 ? viewport.scrollTop <= 0.5
 : (
 boundaryDirection > 0 &&
 viewport.scrollTop >=
 maximumScrollTop - 0.5
 );

 if (
 !atTrackedBoundary
 ) {
 resetBoundaryState();
 }
 },
 {
 passive: true
 }
 );

 viewport.addEventListener(
 'mouseleave',
 () => {
 resetBoundaryState();
 }
 );
 }

 _renderTable(
 table,
 container
 ) {
 const rows =
 Array.isArray(
 table?.rows
 )
 ? table.rows
 : [];

 if (
 rows.length === 0
 ) {
 return;
 }

 const columnCount =
 Math.max(
 Number(
 table?.columns
 ) || 0,
 ...rows.map(
 row =>
 Array.isArray(row)
 ? row.length
 : 0
 )
 );

 if (
 columnCount === 0
 ) {
 return;
 }

 const firstRow =
 rows[0] || [];

 const firstRowTexts =
 firstRow
 .map(
 cell =>
 String(
 cell?.text || ''
 )
 .trim()
 )
 .filter(Boolean);

 const firstRowIsHeading =
 firstRow.length > 0 &&
 firstRow.every(
 cell =>
 !cell?.text ||
 cell?.header
 );

 const uniqueFirstRowTexts =
 Array.from(
 new Set(
 firstRowTexts
 )
 );

 const structuralTitle =
 firstRowIsHeading &&
 uniqueFirstRowTexts.length === 1
 ? uniqueFirstRowTexts[0]
 : '';

 const tableTitle =
 String(
 table?.caption ||
 structuralTitle ||
 window.i18n?.t(
 'artist_story_table'
 ) ||
 'Table'
 ).trim();

 const wrapper =
 document.createElement(
 'div'
 );

 wrapper.className =
 'artist-story-wiki-table';

 if (
 columnCount > 4
 ) {
 wrapper.classList.add(
 'is-wide'
 );
 }

 if (
 rows.length > 12
 ) {
 wrapper.classList.add(
 'is-long'
 );
 }

 const toggle =
 document.createElement(
 'button'
 );

 toggle.type =
 'button';

 toggle.className =
 'artist-story-wiki-table-toggle';

 toggle.setAttribute(
 'aria-expanded',
 'false'
 );

 const toggleTitle =
 document.createElement(
 'span'
 );

 toggleTitle.className =
 'artist-story-wiki-table-toggle-title';

 toggleTitle.textContent =
 tableTitle;

 const toggleMeta =
 document.createElement(
 'span'
 );

 toggleMeta.className =
 'artist-story-wiki-table-toggle-meta';

 const tableLabel =
 window.i18n?.t(
 'artist_story_table'
 ) ||
 'Table';

 toggleMeta.textContent =
 `${tableLabel} · ${Math.max(
 0,
 rows.length -
 (
 firstRowIsHeading
 ? 1
 : 0
 )
 )}`;

 const chevron =
 document.createElement(
 'span'
 );

 chevron.className =
 'artist-story-wiki-table-chevron';

 chevron.innerHTML = `
 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
 <path d="M6 9l6 6 6-6"></path>
 </svg>
 `;

 const toggleEnd =
 document.createElement(
 'span'
 );

 toggleEnd.className =
 'artist-story-wiki-table-toggle-end';

 toggleEnd.appendChild(
 toggleMeta
 );

 toggleEnd.appendChild(
 chevron
 );

 toggle.appendChild(
 toggleTitle
 );

 toggle.appendChild(
 toggleEnd
 );

 const collapsible =
 document.createElement(
 'div'
 );

 collapsible.className =
 'artist-story-wiki-table-content collapsed';

 const viewport =
 document.createElement(
 'div'
 );

 viewport.className =
 'artist-story-wiki-table-viewport';

 const tableEl =
 document.createElement(
 'table'
 );

 tableEl.className =
 'artist-story-wiki-table-element';

 const firstRowHasHeaders =
 firstRow.some(
 cell =>
 cell?.header
 );

 let startIndex = 0;

 if (
 firstRowHasHeaders
 ) {
 const thead =
 document.createElement(
 'thead'
 );

 const tr =
 document.createElement(
 'tr'
 );

 for (
 let column = 0;
 column <
 columnCount;
 column++
 ) {
 const cell =
 firstRow[column];

 const th =
 document.createElement(
 'th'
 );

 this._renderRichText(
 th,
 cell || {
 text: '',
 links: []
 }
 );

 tr.appendChild(
 th
 );
 }

 thead.appendChild(
 tr
 );

 tableEl.appendChild(
 thead
 );

 startIndex = 1;
 }

 const tbody =
 document.createElement(
 'tbody'
 );

 for (
 let rowIndex =
 startIndex;
 rowIndex <
 rows.length;
 rowIndex++
 ) {
 const row =
 rows[rowIndex];

 if (
 !Array.isArray(
 row
 )
 ) {
 continue;
 }

 const tr =
 document.createElement(
 'tr'
 );

 for (
 let column = 0;
 column <
 columnCount;
 column++
 ) {
 const cell =
 row[column] || {
 text: '',
 links: [],
 header: false
 };

 const cellEl =
 document.createElement(
 cell.header
 ? 'th'
 : 'td'
 );

 if (
 cell.header
 ) {
 cellEl.setAttribute(
 'scope',
 'row'
 );
 }

 this._renderRichText(
 cellEl,
 cell
 );

 tr.appendChild(
 cellEl
 );
 }

 tbody.appendChild(
 tr
 );
 }

 tableEl.appendChild(
 tbody
 );

 viewport.appendChild(
 tableEl
 );

 this._bindTableScrollHandoff(
 viewport
 );

 collapsible.appendChild(
 viewport
 );

 if (
 columnCount > 4
 ) {
 const hint =
 document.createElement(
 'div'
 );

 hint.className =
 'artist-story-wiki-table-hint';

 hint.textContent =
 window.i18n?.t(
 'artist_story_table_scroll'
 ) ||
 'Scroll horizontally to see more';

 collapsible.appendChild(
 hint
 );
 }

 toggle.addEventListener(
 'click',
 () => {
 const expanding =
 collapsible.classList.contains(
 'collapsed'
 );

 if (expanding) {
 collapsible.classList.remove(
 'collapsed'
 );

 requestAnimationFrame(
 () => {
 collapsible.classList.add(
 'is-expanded'
 );
 }
 );
 } else {
 collapsible.classList.remove(
 'is-expanded'
 );

 const finishCollapse =
 event => {
 if (
 event.propertyName !==
 'grid-template-rows'
 ) {
 return;
 }

 collapsible.removeEventListener(
 'transitionend',
 finishCollapse
 );

 collapsible.classList.add(
 'collapsed'
 );
 };

 collapsible.addEventListener(
 'transitionend',
 finishCollapse
 );
 }

 toggle.setAttribute(
 'aria-expanded',
 expanding
 ? 'true'
 : 'false'
 );
 }
 );

 wrapper.appendChild(
 toggle
 );

 wrapper.appendChild(
 collapsible
 );

 container.appendChild(
 wrapper
 );
 }

 _renderBlock(
 block,
 container
 ) {
 if (
 !block ||
 !container
 ) {
 return;
 }

 if (
 block.type ===
 'paragraph'
 ) {
 const paragraph =
 document.createElement('p');

 paragraph.className =
 'artist-story-paragraph';

 this._renderRichText(
 paragraph,
 block
 );

 container.appendChild(
 paragraph
 );
 return;
 }

 if (
 block.type ===
 'subheading'
 ) {
 const heading =
 document.createElement('h4');

 heading.className =
 'artist-story-subheading';

 heading.textContent =
 block.title || '';

 container.appendChild(
 heading
 );
 return;
 }

 if (
 block.type === 'list' ||
 block.type ===
 'ordered-list'
 ) {
 const list =
 document.createElement(
 block.type ===
 'ordered-list'
 ? 'ol'
 : 'ul'
 );

 list.className =
 'artist-story-list';

 (
 Array.isArray(
 block.items
 )
 ? block.items
 : []
 )
 .forEach(
 item => {
 const listItem =
 document.createElement('li');

 this._renderRichText(
 listItem,
 item
 );

 list.appendChild(
 listItem
 );
 }
 );

 container.appendChild(
 list
 );
 return;
 }

 if (
 block.type ===
 'table'
 ) {
 this._renderTable(
 block,
 container
 );
 }
 }

 _renderBiography(
 article,
 biography
 ) {
 if (!this.bodyEl) {
 return;
 }

 this.bodyEl.innerHTML = '';

 const lead =
 Array.isArray(
 article?.lead
 )
 ? article.lead
 : [];

 const sections =
 Array.isArray(
 article?.sections
 )
 ? article.sections
 : [];

 if (
 lead.length === 0 &&
 sections.length === 0
 ) {
 const fallback =
 String(
 biography || ''
 )
 .split(
 /\n{2,}/
 )
 .map(
 value =>
 value.trim()
 )
 .filter(Boolean);

 fallback
 .slice(
 0,
 8
 )
 .forEach(
 (
 text,
 index
 ) => {
 const paragraph =
 document.createElement('p');

 paragraph.className =
 index === 0
 ? 'artist-story-lead-paragraph'
 : 'artist-story-paragraph';

 paragraph.textContent =
 text;

 this.bodyEl.appendChild(
 paragraph
 );
 }
 );

 return;
 }

 if (
 lead.length > 0
 ) {
 const leadContainer =
 document.createElement('div');

 leadContainer.className =
 'artist-story-lead';

 lead.forEach(
 (
 rich,
 index
 ) => {
 const paragraph =
 document.createElement('p');

 paragraph.className =
 index === 0
 ? 'artist-story-lead-paragraph'
 : 'artist-story-paragraph';

 this._renderRichText(
 paragraph,
 rich
 );

 if (
 index >= 2
 ) {
 paragraph.classList.add(
 'artist-story-lead-extra',
 'hidden'
 );
 }

 leadContainer.appendChild(
 paragraph
 );
 }
 );

 if (
 lead.length > 2
 ) {
 const toggle =
 document.createElement('button');

 toggle.type =
 'button';

 toggle.className =
 'artist-story-text-toggle';

 toggle.setAttribute(
 'aria-expanded',
 'false'
 );

 const syncLabel =
 () => {
 const expanded =
 toggle.getAttribute(
 'aria-expanded'
 ) === 'true';

 toggle.textContent =
 window.i18n?.t(
 expanded
 ? 'artist_story_hide_intro'
 : 'artist_story_show_intro'
 ) ||
 (
 expanded
 ? 'Collapse introduction'
 : 'Show full introduction'
 );
 };

 toggle.addEventListener(
 'click',
 () => {
 const expanded =
 toggle.getAttribute(
 'aria-expanded'
 ) === 'true';

 leadContainer
 .querySelectorAll(
 '.artist-story-lead-extra'
 )
 .forEach(
 paragraph => {
 paragraph.classList.toggle(
 'hidden',
 expanded
 );
 }
 );

 toggle.setAttribute(
 'aria-expanded',
 expanded
 ? 'false'
 : 'true'
 );

 syncLabel();
 }
 );

 syncLabel();

 leadContainer.appendChild(
 toggle
 );
 }

 this.bodyEl.appendChild(
 leadContainer
 );
 }

 const sectionsContainer =
 document.createElement('div');

 sectionsContainer.className =
 'artist-story-sections';

 sections.forEach(
 section => {
 const blocks =
 Array.isArray(
 section?.blocks
 )
 ? section.blocks
 : [];

 if (
 !section?.title ||
 blocks.length === 0
 ) {
 return;
 }

 const sectionEl =
 document.createElement(
 'section'
 );

 sectionEl.className =
 'artist-story-section';

 const heading =
 document.createElement(
 'button'
 );

 heading.type =
 'button';

 heading.className =
 'artist-story-section-heading';

 heading.setAttribute(
 'aria-expanded',
 'false'
 );

 const title =
 document.createElement('span');

 title.className =
 'artist-story-section-title';

 title.textContent =
 section.title;

 const chevron =
 document.createElement('span');

 chevron.className =
 'artist-story-section-chevron';

 chevron.innerHTML = `
 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
 <path d="M6 9l6 6 6-6"></path>
 </svg>
 `;

 heading.appendChild(
 title
 );

 heading.appendChild(
 chevron
 );

 const content =
 document.createElement(
 'div'
 );

 content.className =
 'artist-story-section-content collapsed';

 const contentInner =
 document.createElement(
 'div'
 );

 contentInner.className =
 'artist-story-section-content-inner';

 blocks.forEach(
 block => {
 this._renderBlock(
 block,
 contentInner
 );
 }
 );

 content.appendChild(
 contentInner
 );

 heading.addEventListener(
 'click',
 () => {
 const expanding =
 content.classList.contains(
 'collapsed'
 );

 if (expanding) {
 content.classList.remove(
 'collapsed'
 );

 requestAnimationFrame(
 () => {
 content.classList.add(
 'is-expanded'
 );
 }
 );
 } else {
 content.classList.remove(
 'is-expanded'
 );

 const finishCollapse =
 event => {
 if (
 event.propertyName !==
 'grid-template-rows'
 ) {
 return;
 }

 content.removeEventListener(
 'transitionend',
 finishCollapse
 );

 content.classList.add(
 'collapsed'
 );
 };

 content.addEventListener(
 'transitionend',
 finishCollapse
 );
 }

 heading.setAttribute(
 'aria-expanded',
 expanding
 ? 'true'
 : 'false'
 );
 }
 );

 sectionEl.appendChild(
 heading
 );

 sectionEl.appendChild(
 content
 );

 sectionsContainer.appendChild(
 sectionEl
 );
 }
 );

 this.bodyEl.appendChild(
 sectionsContainer
 );
 }

 _renderFacts(
 facts
 ) {
 if (!this.factsEl) {
 return;
 }

 this.factsEl.innerHTML = '';

 const values = [];

 if (
 Array.isArray(
 facts?.genres
 ) &&
 facts.genres.length >
 0
 ) {
 values.push(
 ...facts.genres.slice(
 0,
 3
 )
 );
 }

 if (
 Array.isArray(
 facts?.countries
 ) &&
 facts.countries.length >
 0
 ) {
 values.push(
 ...facts.countries.slice(
 0,
 1
 )
 );
 } else if (
 facts?.country
 ) {
 values.push(
 facts.country
 );
 }

 if (facts?.begin) {
 const year =
 String(
 facts.begin
 ).match(
 /\d{4}/
 )?.[0];

 if (year) {
 values.push(
 (
 window.i18n?.t(
 'artist_story_active_since'
 ) ||
 'Active since {year}'
 )
 .replace(
 '{year}',
 year
 )
 );
 }
 }

 const seen =
 new Set();

 values.forEach(
 value => {
 const text =
 String(
 value || ''
 )
 .trim();

 const key =
 text.toLowerCase();

 if (
 !text ||
 seen.has(key)
 ) {
 return;
 }

 seen.add(key);

 const chip =
 document.createElement('span');

 chip.className =
 'artist-story-fact';

 chip.textContent =
 text;

 this.factsEl.appendChild(
 chip
 );
 }
 );
 }

 _render(
 artist,
 info
 ) {
 const teaserText =
 this.teaserEl
 ?.querySelector(
 '.artist-story-teaser-text'
 );

 if (teaserText) {
 teaserText.textContent =
 info.teaser || '';
 }

 if (this.titleEl) {
 this.titleEl.textContent =
 artist.name ||
 info.artistName ||
 '';
 }

 if (this.thumbEl) {
 if (artist.coverPath) {
 this.thumbEl.style
 .backgroundImage =
 `url("media://${encodeURIComponent(artist.coverPath)}")`;

 this.thumbEl.classList
 .remove(
 'is-empty'
 );
 } else if (info.image) {
 this.thumbEl.style.backgroundImage = `url("${String(info.image).replace(/"/g, '%22')}")`;
 this.thumbEl.classList.remove('is-empty');
 } else {
 this.thumbEl.style
 .backgroundImage =
 'none';

 this.thumbEl.classList
 .add(
 'is-empty'
 );
 }
 }

 this._renderBiography(
 info.article,
 info.biography
 );

 this._renderFacts(
 info.facts
 );

 if (this.languageEl) {
 const language =
 String(
 info.language || 'en'
 )
 .toUpperCase();

 this.languageEl.textContent =
 info.languageFallback
 ? `${language} · ${
 window.i18n?.t(
 'artist_story_fallback'
 ) ||
 'fallback'
 }`
 : language;
 }

 if (this.sourceLinkEl) {
 this.sourceLinkEl.textContent =
 window.i18n?.t(
 'artist_story_read_full'
 ) ||
 'Wikipedia';
 }

 if (this.licenseLinkEl) {
 this.licenseLinkEl.textContent =
 info.source?.license ||
 'CC BY-SA';
 }

 const storyArtworkPath =
 artist.artistArtworkPath ||
 null;

 this.panelEl.style.setProperty(
 '--artist-story-image',
 storyArtworkPath
 ? `url("media://${encodeURIComponent(storyArtworkPath)}")`
 : 'none'
 );

 this.panelEl.classList.toggle(
 'artist-story-has-background',
 Boolean(storyArtworkPath)
 );

 window.i18n?.updateDOM();
 }

 expand(
 originElement
 ) {
 if (
 !this.currentInfo ||
 !this.surfaceEl ||
 !this.panelEl
 ) {
 return;
 }

 const currentArtist =
 window.ArtistView
 ?.currentArtist;

 if (currentArtist) {
 this._render(
 currentArtist,
 this.currentInfo
 );
 }

 const scroll =
 this.surfaceEl.querySelector(
 '.artist-story-scroll'
 );

 if (scroll) {
 scroll.scrollTop = 0;
 }
 
 this._hideLinkPreview();
 
 const panelRect =
 this.panelEl
 .getBoundingClientRect();

 const originRect =
 originElement
 ?.getBoundingClientRect();

 const originX =
 originRect
 ? (
 originRect.left +
 originRect.width / 2 -
 panelRect.left
 )
 : panelRect.width / 2;

 const originY =
 originRect
 ? (
 originRect.top +
 originRect.height / 2 -
 panelRect.top
 )
 : panelRect.height - 40;

 this.surfaceEl.style
 .setProperty(
 '--story-origin-x',
 `${originX}px`
 );

 this.surfaceEl.style
 .setProperty(
 '--story-origin-y',
 `${originY}px`
 );

 this.isExpanded = true;

 this.panelEl.classList.add(
 'artist-story-expanded'
 );

 this.surfaceEl.classList.add(
 'is-visible'
 );

 }

 collapse() {
 if (!this.isExpanded) {
 return;
 }

 this._hideLinkPreview();

 this.isExpanded = false;

 this.panelEl
 ?.classList.remove(
 'artist-story-expanded'
 );

 this.surfaceEl
 ?.classList.remove(
 'is-visible'
 );
 }

 refreshLanguage() {
 if (
 !window.ArtistView
 ?.isOpen ||
 !window.ArtistView
 ?.currentArtist
 ) {
 return;
 }

 this.load(
 window.ArtistView.currentArtist
 );
 }
}

window.ArtistStory =
 new ArtistStoryManager();

document.addEventListener(
 'DOMContentLoaded',
 () => {
 window.ArtistStory.init();
 }
);