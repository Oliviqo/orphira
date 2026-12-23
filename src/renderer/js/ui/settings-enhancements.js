/**
 * ORPHIRA - SETTINGS UX ENHANCEMENTS
 * Дополнительная логика интерфейса настроек: группы, scroll-spy,
 * заполнение слайдеров и связанные состояния элементов управления.
 */
class SettingsEnhancementsManager {
 constructor() {
 this.groups = [
 {
 id: 'playback',
 labelKey: 'settings_group_playback',
 categories: [
 'queue',
 'karaoke'
 ]
 },
 {
 id: 'library',
 labelKey: 'settings_group_library',
 categories: [
 'library',
 'search',
 'tools',
 'stats'
 ]
 },
 {
 id: 'interface',
 labelKey: 'settings_group_interface',
 categories: [
 'appearance',
 'animations',
 'app'
 ]
 },
 {
 id: 'controls-services',
 labelKey: 'settings_group_controls_services',
 categories: [
 'hotkeys',
 'lastfm'
 ]
 },
 {
 id: 'system',
 labelKey: 'settings_group_system',
 categories: [
 'plugins',
 'about'
 ]
 }
 ];

 this.scrollContainer = null;
 this.scrollFrame = null;
 this.boundScroll = null;
 this.observer = null;
 }

 init() {
 this.reorderCategoryRegistry();
 this.buildSidebarGroups();
 this.observeSettingsContent();

 if (window.i18n) {
 this.refreshLanguage();
 }
 }

 reorderCategoryRegistry() {
 if (
 !window.SettingsView ||
 !Array.isArray(
 window.SettingsView.categoryRegistry
 )
 ) {
 return;
 }

 const order =
 this.groups.flatMap(
 group => group.categories
 );

 const registryMap =
 new Map(
 window.SettingsView.categoryRegistry.map(
 category => [
 category.id,
 category
 ]
 )
 );

 const orderedRegistry = [];

 for (const id of order) {
 const category =
 registryMap.get(id);

 if (category) {
 orderedRegistry.push(category);
 registryMap.delete(id);
 }
 }

 for (const category of registryMap.values()) {
 orderedRegistry.push(category);
 }

 window.SettingsView.categoryRegistry =
 orderedRegistry;
 }

 buildSidebarGroups() {
 const nav =
 document.querySelector(
 '#sidebar-settings-view .settings-nav'
 );

 if (!nav) {
 return;
 }

 nav
 .querySelectorAll(
 '.settings-nav-group-label'
 )
 .forEach(
 element => element.remove()
 );

 const allItem =
 nav.querySelector(
 '.nav-item[data-settings-cat="all"]'
 );

 if (allItem) {
 nav.insertBefore(
 allItem,
 nav.firstElementChild
 );
 }

 const oldDivider =
 nav.querySelector(
 '.playlists-divider'
 );

 if (oldDivider) {
 oldDivider.remove();
 }

 for (const group of this.groups) {
 const existingItems =
 group.categories
 .map(
 categoryId =>
 nav.querySelector(
 `.nav-item[data-settings-cat="${categoryId}"]`
 )
 )
 .filter(Boolean);

 if (existingItems.length === 0) {
 continue;
 }

 const label =
 document.createElement('div');

 label.className =
 'settings-nav-group-label';

 label.dataset.settingsGroup =
 group.id;

 label.dataset.i18n =
 group.labelKey;

 label.textContent =
 this.translate(
 group.labelKey
 );

 nav.appendChild(label);

 for (const item of existingItems) {
 nav.appendChild(item);
 }
 }

 this.refreshLanguage();
 }

 observeSettingsContent() {
 const container =
 document.getElementById(
 'settings-view-container'
 );

 if (!container) {
 return;
 }

 this.scrollContainer =
 container;

 if (this.observer) {
 this.observer.disconnect();
 }

 this.observer =
 new MutationObserver(
 () => {
 this.scheduleEnhance();
 }
 );

 this.observer.observe(
 container,
 {
 childList: true,
 subtree: true
 }
 );

 this.scheduleEnhance();
 }

 scheduleEnhance() {
 if (this.scrollFrame) {
 cancelAnimationFrame(
 this.scrollFrame
 );
 }

 this.scrollFrame =
 requestAnimationFrame(
 () => {
 this.scrollFrame = null;
 this.enhanceCurrentView();
 }
 );
 }

 enhanceCurrentView() {
 const container =
 document.getElementById(
 'settings-view-container'
 );

 if (!container) {
 return;
 }

 const currentCategory =
 window.SettingsView?.currentCat ||
 'all';

 if (currentCategory === 'all') {
 this.buildContentGroups();
 } else {
 this.removeContentGroups();
 }

 this.setupRanges();
 this.setupLiveScale();
 this.setupStarsDependency();
 this.syncFilteredGroups();

 if (currentCategory === 'all') {
 this.bindScrollSpy();
 this.updateScrollSpy();
 } else {
 this.unbindScrollSpy();
 this.clearScrollSpy();
 }
 }

 buildContentGroups() {
 const container =
 document.getElementById(
 'settings-view-container'
 );

 if (!container) {
 return;
 }

 this.removeContentGroups();

 for (const group of this.groups) {
 const firstSection =
 group.categories
 .map(
 categoryId =>
 container.querySelector(
 `.settings-group-block[data-settings-category="${categoryId}"]`
 )
 )
 .find(Boolean);

 if (!firstSection) {
 continue;
 }

 const header =
 document.createElement(
 'div'
 );

 header.className =
 'settings-content-group-header';

 header.dataset.settingsContentGroup =
 group.id;

 header.dataset.i18n =
 group.labelKey;

 header.textContent =
 this.translate(
 group.labelKey
 );

 container.insertBefore(
 header,
 firstSection
 );
 }
 }

 removeContentGroups() {
 document
 .querySelectorAll(
 '#settings-view-container .settings-content-group-header'
 )
 .forEach(
 element => element.remove()
 );
 }

 setupRanges() {
 const ranges =
 document.querySelectorAll(
 '#settings-view-container .settings-slider-wrapper input[type="range"]'
 );

 ranges.forEach(
 input => {
 if (
 input.dataset.settingsRangeEnhanced ===
 'true'
 ) {
 this.updateRangeFill(input);
 return;
 }

 input.dataset.settingsRangeEnhanced =
 'true';

 const update =
 () => {
 this.updateRangeFill(input);
 };

 input.addEventListener(
 'input',
 update
 );

 input.addEventListener(
 'change',
 update
 );

 this.updateRangeFill(input);
 }
 );
 }

 updateRangeFill(input) {
 const min =
 Number(input.min);

 const max =
 Number(input.max);

 const value =
 Number(input.value);

 const safeMin =
 Number.isFinite(min)
 ? min
 : 0;

 const safeMax =
 Number.isFinite(max)
 ? max
 : 100;

 const safeValue =
 Number.isFinite(value)
 ? value
 : safeMin;

 const span =
 safeMax - safeMin;

 const percent =
 span > 0
 ? (
 (
 safeValue -
 safeMin
 ) /
 span
 ) * 100
 : 0;

 input.style.setProperty(
 '--settings-range-progress',
 `${Math.max(
 0,
 Math.min(
 100,
 percent
 )
 )}%`
 );
 }

 setupLiveScale() {
 const slider =
 document.getElementById(
 'set-range-font-size'
 );

 if (!slider) {
 return;
 }

 const applyButton =
 document.getElementById(
 'btn-apply-font-size'
 );

 if (applyButton) {
 applyButton.style.display =
 'none';
 }

 if (
 slider.dataset.settingsLiveScale ===
 'true'
 ) {
 return;
 }

 slider.dataset.settingsLiveScale =
 'true';

 slider.addEventListener(
 'input',
 () => {
 const value =
 Number.parseInt(
 slider.value,
 10
 );

 if (!Number.isFinite(value)) {
 return;
 }

 if (
 window.state?.config
 ) {
 window.state.config.fontSize =
 value;
 }

 document.documentElement.style.zoom =
 String(value / 100);

 const output =
 document.getElementById(
 'val-font-size'
 );

 if (output) {
 output.textContent =
 `${value}%`;
 }

 this.updateRangeFill(
 slider
 );
 }
 );

 slider.addEventListener(
 'change',
 () => {
 if (
 window.state?.config &&
 window.api?.db?.saveConfig
 ) {
 window.api.db.saveConfig(
 window.state.config
 );
 }
 }
 );
 }

 setupStarsDependency() {
 const enabledInput =
 document.getElementById(
 'set-check-stars'
 );

 if (!enabledInput) {
 return;
 }

 const sync =
 () => {
 const group =
 enabledInput.closest(
 '.settings-group-block'
 );

 if (!group) {
 return;
 }

 const dependentRows = [
 group.querySelector(
 '#set-range-star-count'
 )?.closest(
 '.settings-row'
 ),
 group.querySelector(
 '#set-range-star-speed'
 )?.closest(
 '.settings-row'
 )
 ].filter(Boolean);

 for (const row of dependentRows) {
 row.classList.toggle(
 'settings-row-disabled',
 !enabledInput.checked
 );

 row
 .querySelectorAll(
 'input'
 )
 .forEach(
 input => {
 input.disabled =
 !enabledInput.checked;
 }
 );
 }
 };

 if (
 enabledInput.dataset.settingsStarsDependency !==
 'true'
 ) {
 enabledInput.dataset.settingsStarsDependency =
 'true';

 enabledInput.addEventListener(
 'change',
 sync
 );
 }

 sync();
 }

 bindScrollSpy() {
 const container =
 document.getElementById(
 'settings-view-container'
 );

 if (!container) {
 return;
 }

 if (
 this.boundScroll &&
 this.scrollContainer === container
 ) {
 return;
 }

 this.unbindScrollSpy();

 this.scrollContainer =
 container;

 this.boundScroll =
 () => {
 if (this.scrollFrame) {
 return;
 }

 this.scrollFrame =
 requestAnimationFrame(
 () => {
 this.scrollFrame = null;
 this.updateScrollSpy();
 }
 );
 };

 container.addEventListener(
 'scroll',
 this.boundScroll,
 {
 passive: true
 }
 );
 }

 unbindScrollSpy() {
 if (
 this.scrollContainer &&
 this.boundScroll
 ) {
 this.scrollContainer.removeEventListener(
 'scroll',
 this.boundScroll
 );
 }

 this.boundScroll = null;
 }

 updateScrollSpy() {
 if (
 document.querySelector(
 '.main-viewport'
 )?.classList.contains(
 'settings-transition-leaving'
 )
 ) {
 this.clearScrollSpy();
 return;
 }

 if (
 window.SettingsView?.currentCat !==
 'all'
 ) {
 this.clearScrollSpy();
 return;
 }

 const container =
 document.getElementById(
 'settings-view-container'
 );

 if (!container) {
 return;
 }

 const sections =
 Array.from(
 container.querySelectorAll(
 '.settings-group-block[data-settings-category]'
 )
 ).filter(
 section =>
 section.style.display !==
 'none'
 );

 if (sections.length === 0) {
 this.clearScrollSpy();
 return;
 }

 const containerRect =
 container.getBoundingClientRect();

 const targetY =
 containerRect.top + 100;

 let currentSection =
 sections[0];

 for (const section of sections) {
 const rect =
 section.getBoundingClientRect();

 if (rect.top <= targetY) {
 currentSection =
 section;
 } else {
 break;
 }
 }

 const categoryId =
 currentSection.dataset
 .settingsCategory;

 document
 .querySelectorAll(
 '#sidebar-settings-view .nav-item[data-settings-cat]'
 )
 .forEach(
 item => {
 item.classList.toggle(
 'in-view',
 item.dataset.settingsCat ===
 categoryId
 );
 }
 );
 }

 clearScrollSpy() {
 document
 .querySelectorAll(
 '#sidebar-settings-view .nav-item.in-view'
 )
 .forEach(
 item => {
 item.classList.remove(
 'in-view'
 );
 }
 );
 }

 syncFilteredGroups() {
 const container =
 document.getElementById(
 'settings-view-container'
 );

 if (!container) {
 return;
 }

 if (
 window.SettingsView?.currentCat !==
 'all'
 ) {
 return;
 }

 for (const group of this.groups) {
 const header =
 container.querySelector(
 `.settings-content-group-header[data-settings-content-group="${group.id}"]`
 );

 if (!header) {
 continue;
 }

 const hasVisibleSection =
 group.categories.some(
 categoryId => {
 const section =
 container.querySelector(
 `.settings-group-block[data-settings-category="${categoryId}"]`
 );

 return (
 section &&
 section.style.display !==
 'none'
 );
 }
 );

 header.style.display =
 hasVisibleSection
 ? ''
 : 'none';
 }
 }

 refreshLanguage() {
 document
 .querySelectorAll(
 '.settings-nav-group-label[data-i18n], .settings-content-group-header[data-i18n]'
 )
 .forEach(
 element => {
 const key =
 element.dataset.i18n;

 if (key) {
 element.textContent =
 this.translate(key);
 }
 }
 );
 }

 translate(key) {
 const translated =
 window.i18n?.t(key);

 if (
 translated &&
 translated !== key
 ) {
 return translated;
 }

 const fallbacks = {
 settings_group_playback:
 'PLAYBACK',
 settings_group_library:
 'LIBRARY',
 settings_group_interface:
 'INTERFACE',
 settings_group_system:
 'SYSTEM',
 settings_group_controls_services:
 'CONTROLS & SERVICES'
 };

 return fallbacks[key] || key;
 }

 notifyFilterChanged() {
 requestAnimationFrame(
 () => {
 this.syncFilteredGroups();
 this.updateScrollSpy();
 }
 );
 }
}

window.SettingsEnhancements =
 new SettingsEnhancementsManager();