/**
 * ORPHIRA - ARTIST ARTWORK PICKER
 *
 * UI выбора изображения артиста.
 *
 * Сеть, artist identity, Commons discovery и загрузка оригинала
 * выполняются исключительно в Main Process.
 *
 * Preview:
 * - максимум 25 кандидатов;
 * - собственная очередь загрузки;
 * - максимум 4 одновременных preview request;
 * - первые изображения начинают загружаться сразу;
 * - остальные ставятся в очередь по мере приближения к viewport;
 * - native loading="lazy" намеренно не используется.
 */
class ArtistArtworkPickerManager {
 constructor() {
 this.overlayEl = null;
 this.panelEl = null;
 this.gridEl = null;
 this.statusEl = null;
 this.countEl = null;

 this.currentArtist = null;
 this.currentViewer = null;

 this.requestToken = 0;
 this.previewGeneration = 0;

 this.isOpen = false;
 this.initialized = false;

 this.maxCandidates = 85;
 this.previewConcurrency = 4;
 this.initialPreviewCount = 8;

 this.previewQueue = [];
 this.previewQueuedUrls = new Set();
 this.previewLoadedUrls = new Set();
 this.activePreviewLoads = 0;

 this.previewObserver = null;
 }

 init() {
 if (
 this.initialized
 ) {
 return;
 }

 this.initialized = true;

 this._createInterface();
 this._createPreviewObserver();
 }

 _createInterface() {
 const overlay =
 document.createElement(
 'div'
 );

 overlay.id =
 'artist-artwork-picker';

 overlay.className =
 'artist-artwork-picker hidden';

 const panel =
 document.createElement(
 'div'
 );

 panel.className =
 'artist-artwork-picker-panel';

 const header =
 document.createElement(
 'div'
 );

 header.className =
 'artist-artwork-picker-header';

 const heading =
 document.createElement(
 'div'
 );

 heading.className =
 'artist-artwork-picker-heading';

 const titleRow =
 document.createElement(
 'div'
 );

 titleRow.className =
 'artist-artwork-picker-title-row';

 const title =
 document.createElement(
 'div'
 );

 title.className =
 'artist-artwork-picker-title';

 title.setAttribute(
 'data-i18n',
 'artist_artwork_picker_title'
 );

 title.textContent =
 'Choose Artist Image';

 const count =
 document.createElement(
 'span'
 );

 count.className =
 'artist-artwork-picker-count hidden';

 titleRow.appendChild(
 title
 );

 titleRow.appendChild(
 count
 );

 const subtitle =
 document.createElement(
 'div'
 );

 subtitle.className =
 'artist-artwork-picker-subtitle';

 subtitle.setAttribute(
 'data-i18n',
 'artist_artwork_picker_desc'
 );

 subtitle.textContent =
 'Images associated with this artist on Wikimedia Commons';

 heading.appendChild(
 titleRow
 );

 heading.appendChild(
 subtitle
 );

 const closeButton =
 document.createElement(
 'button'
 );

 closeButton.type =
 'button';

 closeButton.className =
 'artist-artwork-picker-close';

 closeButton.setAttribute(
 'data-i18n-tooltip',
 'btn_close'
 );

 closeButton.innerHTML = `
 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
  <path d="M6 6l12 12"></path>
  <path d="M18 6L6 18"></path>
 </svg>
 `;

 closeButton.addEventListener(
 'click',
 e => {
 e.preventDefault();
 e.stopPropagation();

 this.close();
 }
 );

 header.appendChild(
 heading
 );

 header.appendChild(
 closeButton
 );

 const status =
 document.createElement(
 'div'
 );

 status.className =
 'artist-artwork-picker-status';

 const grid =
 document.createElement(
 'div'
 );

 grid.className =
 'artist-artwork-picker-grid';

 panel.appendChild(
 header
 );

 panel.appendChild(
 status
 );

 panel.appendChild(
 grid
 );

 overlay.appendChild(
 panel
 );

 overlay.addEventListener(
 'click',
 e => {
 if (
 e.target === overlay
 ) {
 this.close();
 }
 }
 );

 document.body.appendChild(
 overlay
 );

 this.overlayEl =
 overlay;

 this.panelEl =
 panel;

 this.gridEl =
 grid;

 this.statusEl =
 status;

 this.countEl =
 count;
 document.addEventListener(
 'keydown',
 e => {
 if (
 !this.isOpen ||
 e.key !==
 'Escape'
 ) {
 return;
 }

 e.preventDefault();
 e.stopPropagation();
 e.stopImmediatePropagation();

 this.close();
 },
 true
 );

 window.i18n?.updateDOM();
 }

 _createPreviewObserver() {
 if (
 typeof IntersectionObserver !==
 'function'
 ) {
 return;
 }

 this.previewObserver =
 new IntersectionObserver(
 entries => {
 entries.forEach(
 entry => {
 if (
 !entry.isIntersecting
 ) {
 return;
 }

 const previewBox =
 entry.target;

 this.previewObserver
 ?.unobserve(
 previewBox
 );

 this._enqueuePreview(
 previewBox
 );
 }
 );
 },
 {
 root:
 this.gridEl,
 rootMargin:
 '500px 0px',
 threshold:
 0.01
 }
 );
 }

 _resetPreviewPipeline() {
 this.previewGeneration++;
 this.previewQueue = [];
 this.previewQueuedUrls.clear();
 this.previewLoadedUrls.clear();
 this.activePreviewLoads = 0;

 if (
 this.previewObserver
 ) {
 this.previewObserver
 .disconnect();
 }
 }

 _metadataToText(
 value
 ) {
 const raw =
 String(
 value || ''
 );

 if (!raw) {
 return '';
 }

 const parser =
 new DOMParser();

 const parsed =
 parser.parseFromString(
 raw,
 'text/html'
 );

 return String(
 parsed.body
 ?.textContent ||
 raw
 )
 .replace(
 /\s+/g,
 ' '
 )
 .trim();
 }

 async open(
 artist,
 viewer
 ) {
 if (
 !this.initialized
 ) {
 this.init();
 }

 if (
 !artist ||
 !this.overlayEl ||
 !this.gridEl ||
 !this.statusEl ||
 !window.api
 ?.artistArtwork
 ?.candidates
 ) {
 return;
 }

 const token =
 ++this.requestToken;

 this._resetPreviewPipeline();

 this.currentArtist =
 artist;

 this.currentViewer =
 viewer ||
 null;

 this.isOpen = true;

 this.gridEl.innerHTML =
 '';

 this.gridEl.scrollTop =
 0;

 this.countEl.textContent =
 '';

 this.countEl.classList.add(
 'hidden'
 );

 this.statusEl.textContent =
 window.i18n?.t(
 'artist_artwork_picker_searching'
 ) ||
 'Searching Wikimedia Commons...';

 this.statusEl.classList.remove(
 'hidden'
 );

 this.overlayEl.classList.remove(
 'hidden'
 );

 requestAnimationFrame(
 () => {
 if (
 this.isOpen &&
 token ===
 this.requestToken
 ) {
 this.overlayEl.classList.add(
 'is-open'
 );
 }
 }
 );

 try {
 const result =
 await window.api
 .artistArtwork
 .candidates({
 id:
 artist.id,
 name:
 artist.name
 });

 if (
 token !==
 this.requestToken ||
 !this.isOpen
 ) {
 return;
 }

 const candidates =
 (
 Array.isArray(
 result?.candidates
 )
 ? result.candidates
 : []
 )
 .slice(
 0,
 this.maxCandidates
 );

 if (
 !result?.success ||
 candidates.length === 0
 ) {
 this.statusEl.textContent =
 window.i18n?.t(
 'artist_artwork_picker_empty'
 ) ||
 'No additional images found';

 return;
 }

 this.statusEl.classList.add(
 'hidden'
 );

 this.countEl.textContent =
 String(
 candidates.length
 );

 this.countEl.classList.remove(
 'hidden'
 );

 const fragment =
 document.createDocumentFragment();

 candidates.forEach(
 (
 candidate,
 index
 ) => {
 const card =
 this._createCandidateCard(
 candidate,
 index
 );

 fragment.appendChild(
 card
 );
 }
 );

 this.gridEl.appendChild(
 fragment
 );

 this._startInitialPreviews();

 this._pumpPreviewQueue();
 } catch (error) {
 if (
 token !==
 this.requestToken ||
 !this.isOpen
 ) {
 return;
 }

 this.statusEl.textContent =
 window.i18n?.t(
 'artist_artwork_picker_failed'
 ) ||
 'Could not load artist images';
 }
 }

 _createCandidateCard(
 candidate,
 index
 ) {
 const card =
 document.createElement(
 'button'
 );

 card.type =
 'button';

 card.className =
 'artist-artwork-picker-card';

 card.dataset.fileTitle =
 candidate.fileTitle ||
 '';

 if (
 candidate.isPrimary
 ) {
 card.classList.add(
 'is-primary'
 );
 }

 const currentFileTitle =
 this.currentArtist
 ?.artistArtworkMetadata
 ?.commons
 ?.fileTitle ||
 '';

 const normalizeTitle =
 value =>
 String(
 value || ''
 )
 .normalize('NFKC')
 .replace(
 /_/g,
 ' '
 )
 .trim()
 .toLowerCase();

 if (
 currentFileTitle &&
 normalizeTitle(
 currentFileTitle
 ) ===
 normalizeTitle(
 candidate.fileTitle
 )
 ) {
 card.classList.add(
 'is-current'
 );
 }

 const previewBox =
 document.createElement(
 'div'
 );

 previewBox.className =
 'artist-artwork-picker-preview-box is-loading';

 previewBox.dataset.previewUrl =
 candidate.previewUrl ||
 '';

 previewBox.dataset.previewIndex =
 String(
 index
 );

 const preview =
 document.createElement(
 'img'
 );

 preview.className =
 'artist-artwork-picker-preview';

 preview.alt = '';

 preview.decoding =
 'async';

 preview.draggable =
 false;

 previewBox.appendChild(
 preview
 );

 const meta =
 document.createElement(
 'div'
 );

 meta.className =
 'artist-artwork-picker-card-meta';

 const firstLine =
 document.createElement(
 'div'
 );

 firstLine.className =
 'artist-artwork-picker-card-line';

 const resolution =
 document.createElement(
 'div'
 );

 resolution.className =
 'artist-artwork-picker-resolution';

 if (
 candidate.width &&
 candidate.height
 ) {
 resolution.textContent =
 `${candidate.width} × ${candidate.height}`;
 } else {
 resolution.textContent =
 window.i18n?.t(
 'artist_artwork_unknown'
 ) ||
 'Not provided';
 }

 firstLine.appendChild(
 resolution
 );

 if (
 candidate.isPrimary
 ) {
 const primary =
 document.createElement(
 'div'
 );

 primary.className =
 'artist-artwork-picker-primary';

 primary.textContent =
 window.i18n?.t(
 'artist_artwork_picker_primary'
 ) ||
 'Primary';

 firstLine.appendChild(
 primary
 );
 }

 const license =
 document.createElement(
 'div'
 );

 license.className =
 'artist-artwork-picker-license';

 license.textContent =
 this._metadataToText(
 candidate.licenseShortName ||
 candidate.usageTerms
 ) ||
 (
 window.i18n?.t(
 'artist_artwork_unknown'
 ) ||
 'Not provided'
 );

 meta.appendChild(
 firstLine
 );

 meta.appendChild(
 license
 );

 card.appendChild(
 previewBox
 );

 card.appendChild(
 meta
 );

 card.addEventListener(
 'click',
 async e => {
 e.preventDefault();
 e.stopPropagation();

 if (
 card.classList.contains(
 'is-current'
 )
 ) {
 return;
 }

 await this._selectCandidate(
 candidate,
 card
 );
 }
 );

 if (
 index <
 this.initialPreviewCount
 ) {
 previewBox.dataset.previewImmediate =
 'true';
 } else if (
 this.previewObserver
 ) {
 this.previewObserver.observe(
 previewBox
 );
 } else {
 this._enqueuePreview(
 previewBox
 );
 }

 return card;
 }

 _startInitialPreviews() {
 if (!this.gridEl) {
 return;
 }

 const immediate =
 this.gridEl
 .querySelectorAll(
 '[data-preview-immediate="true"]'
 );

 immediate.forEach(
 previewBox => {
 this._enqueuePreview(
 previewBox
 );
 }
 );
 }

 _enqueuePreview(
 previewBox
 ) {
 if (
 !previewBox ||
 !this.isOpen
 ) {
 return;
 }

 const previewUrl =
 String(
 previewBox.dataset
 ?.previewUrl ||
 ''
 );

 if (!previewUrl) {
 previewBox.classList.remove(
 'is-loading'
 );

 previewBox.classList.add(
 'has-error'
 );

 return;
 }

 if (
 this.previewLoadedUrls.has(
 previewUrl
 )
 ) {
 const image =
 previewBox.querySelector(
 '.artist-artwork-picker-preview'
 );

 if (image) {
 image.src =
 previewUrl;
 }

 previewBox.classList.remove(
 'is-loading'
 );

 previewBox.classList.add(
 'is-loaded'
 );

 return;
 }

 if (
 this.previewQueuedUrls.has(
 previewUrl
 )
 ) {
 return;
 }

 this.previewQueuedUrls.add(
 previewUrl
 );

 this.previewQueue.push({
 previewBox,
 previewUrl,
 generation:
 this.previewGeneration
 });

 this._pumpPreviewQueue();
 }

 _pumpPreviewQueue() {
 if (
 !this.isOpen
 ) {
 return;
 }

 while (
 this.activePreviewLoads <
 this.previewConcurrency &&
 this.previewQueue.length >
 0
 ) {
 const job =
 this.previewQueue.shift();

 if (
 !job ||
 job.generation !==
 this.previewGeneration ||
 !job.previewBox
 ?.isConnected
 ) {
 if (
 job?.previewUrl
 ) {
 this.previewQueuedUrls.delete(
 job.previewUrl
 );
 }

 continue;
 }

 this._loadPreview(
 job
 );
 }
 }

 _loadPreview(
 job
 ) {
 const {
 previewBox,
 previewUrl,
 generation
 } =
 job;

 const image =
 previewBox.querySelector(
 '.artist-artwork-picker-preview'
 );

 if (!image) {
 this.previewQueuedUrls.delete(
 previewUrl
 );
 return;
 }

 this.activePreviewLoads++;

 let completed =
 false;

 const finish =
 success => {
 if (completed) {
 return;
 }

 completed = true;

 this.previewQueuedUrls.delete(
 previewUrl
 );

 this.activePreviewLoads =
 Math.max(
 0,
 this.activePreviewLoads -
 1
 );

 if (
 generation !==
 this.previewGeneration ||
 !this.isOpen ||
 !previewBox.isConnected
 ) {
 this._pumpPreviewQueue();
 return;
 }

 previewBox.classList.remove(
 'is-loading'
 );

 if (success) {
 this.previewLoadedUrls.add(
 previewUrl
 );

 previewBox.classList.remove(
 'has-error'
 );

 previewBox.classList.add(
 'is-loaded'
 );
 } else {
 image.removeAttribute(
 'src'
 );

 previewBox.classList.remove(
 'is-loaded'
 );

 previewBox.classList.add(
 'has-error'
 );
 }

 this._pumpPreviewQueue();
 };

 const loadPreview =
 async () => {
 try {
 if (
 generation !==
 this.previewGeneration ||
 !this.isOpen ||
 !window.api
 ?.artistArtwork
 ?.preview
 ) {
 finish(
 false
 );
 return;
 }

 const result =
 await window.api
 .artistArtwork
 .preview(
 previewUrl
 );

 if (
 generation !==
 this.previewGeneration ||
 !this.isOpen ||
 !previewBox.isConnected
 ) {
 finish(
 false
 );
 return;
 }

 if (
 !result?.success ||
 !result.dataUrl
 ) {
 finish(
 false
 );
 return;
 }

 await new Promise(
 (resolve, reject) => {
 let settled =
 false;

 const cleanup =
 () => {
 image.removeEventListener(
 'load',
 handleLoad
 );

 image.removeEventListener(
 'error',
 handleError
 );
 };

 const handleLoad =
 () => {
 if (settled) {
 return;
 }

 settled = true;
 cleanup();
 resolve();
 };

 const handleError =
 () => {
 if (settled) {
 return;
 }

 settled = true;
 cleanup();

 reject(
 new Error(
 'Artist artwork preview decode failed'
 )
 );
 };

 image.addEventListener(
 'load',
 handleLoad,
 {
 once: true
 }
 );

 image.addEventListener(
 'error',
 handleError,
 {
 once: true
 }
 );

 image.src =
 result.dataUrl;

 if (
 image.complete &&
 image.naturalWidth > 0
 ) {
 queueMicrotask(
 handleLoad
 );
 }
 }
 );

 finish(
 true
 );
 } catch (error) {
 finish(
 false
 );
 }
 };

 loadPreview();
 }

 async _selectCandidate(
 candidate,
 card
 ) {
 if (
 !candidate?.fileTitle ||
 !this.currentArtist ||
 !window.api
 ?.artistArtwork
 ?.select
 ) {
 return;
 }

 const cards =
 this.gridEl
 .querySelectorAll(
 '.artist-artwork-picker-card'
 );

 cards.forEach(
 item => {
 item.disabled =
 true;
 }
 );

 card.classList.add(
 'is-selecting'
 );

 try {
 const result =
 await window.api
 .artistArtwork
 .select(
 {
 id:
 this.currentArtist.id,
 name:
 this.currentArtist.name
 },
 candidate.fileTitle
 );

 if (
 !result?.success ||
 !result?.artwork
 ?.filePath
 ) {
 card.classList.remove(
 'is-selecting'
 );

 cards.forEach(
 item => {
 item.disabled =
 false;
 }
 );

 window.Toast?.warn(
 window.i18n?.t(
 'artist_artwork_picker_download_failed'
 ) ||
 'Could not download the selected image'
 );

 return;
 }

 const viewer =
 this.currentViewer;

 this.close();

 if (
 viewer &&
 typeof viewer
 .applySelectedArtistArtwork ===
 'function'
 ) {
 await viewer
 .applySelectedArtistArtwork(
 result.artwork
 );
 }
 } catch (error) {
 card.classList.remove(
 'is-selecting'
 );

 cards.forEach(
 item => {
 item.disabled =
 false;
 }
 );

 window.Toast?.warn(
 window.i18n?.t(
 'artist_artwork_picker_download_failed'
 ) ||
 'Could not download the selected image'
 );
 }
 }

 close() {
 if (
 !this.overlayEl ||
 !this.isOpen
 ) {
 return;
 }
 this.isOpen = false;
 this.requestToken++;
 window.MiddleAutoscroll?.stop();
 this._resetPreviewPipeline();
 this.overlayEl.classList.remove(
 'is-open'
 );

 const overlay =
 this.overlayEl;

 setTimeout(
 () => {
 if (
 !this.isOpen
 ) {
 overlay.classList.add(
 'hidden'
 );
 }
 },
 180
 );

 this.currentArtist =
 null;

 this.currentViewer =
 null;
 }
}

window.ArtistArtworkPicker =
 new ArtistArtworkPickerManager();

document.addEventListener(
 'DOMContentLoaded',
 () => {
 window.ArtistArtworkPicker.init();
 }
);