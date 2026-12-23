/**
 * ORPHIRA - SETTINGS VIEW TRANSITION
 * Выполняет простой переход между библиотекой и настройками без клонирования DOM.
 */
class SettingsViewTransitionManager {
 constructor() {
 this.isTransitioning = false;
 }

 init() {
 this.mainViewport =
 document.querySelector(
 '.main-viewport'
 );

 this.sidebar =
 document.querySelector(
 '.sidebar'
 );
 }

 async enter(
 applySettings
 ) {
 return this._run(
 'enter',
 applySettings
 );
 }

 async exit(
 applyLibrary
 ) {
 return this._run(
 'exit',
 applyLibrary
 );
 }

 async _run(
 direction,
 applyView
 ) {
 if (
 typeof applyView !==
 'function'
 ) {
 return;
 }

 if (this.isTransitioning) {
 return;
 }

 if (
 document.body.classList.contains(
 'no-transitions'
 )
 ) {
 applyView();
 this._clearTransitionClasses();
 return;
 }

 this.isTransitioning = true;

 const sourceSidebarView =
 direction === 'enter'
 ? document.getElementById(
 'sidebar-music-view'
 )
 : document.getElementById(
 'sidebar-settings-view'
 );

 const targetSidebarView =
 direction === 'enter'
 ? document.getElementById(
 'sidebar-settings-view'
 )
 : document.getElementById(
 'sidebar-music-view'
 );

 if (
 direction === 'exit' &&
 window.SettingsEnhancements
 ) {
 window.SettingsEnhancements
 .clearScrollSpy();
 }

 this._prepareSidebar(
 sourceSidebarView,
 targetSidebarView
 );

 if (this.mainViewport) {
 this.mainViewport.classList.add(
 direction === 'enter'
 ? 'settings-simple-leave-left'
 : 'settings-simple-leave-right'
 );
 }

 if (sourceSidebarView) {
 sourceSidebarView.classList.add(
 'settings-sidebar-view-exit'
 );
 }

 await this._waitForMainPhase();

 applyView();

 if (sourceSidebarView) {
 sourceSidebarView.classList.remove(
 'settings-sidebar-view-source',
 'settings-sidebar-view-target',
 'settings-sidebar-view-exit',
 'settings-sidebar-view-enter',
 'settings-sidebar-view-enter-simple',
 'settings-sidebar-view-enter-simple-active'
 );
 sourceSidebarView.classList.add(
 'hidden'
 );
 }

 if (targetSidebarView) {
 targetSidebarView.classList.remove(
 'hidden',
 'settings-sidebar-view-source',
 'settings-sidebar-view-target',
 'settings-sidebar-view-exit',
 'settings-sidebar-view-enter',
 'settings-sidebar-view-enter-simple',
 'settings-sidebar-view-enter-simple-active'
 );
 }

 if (this.mainViewport) {
 this.mainViewport.classList.remove(
 'settings-simple-leave-left',
 'settings-simple-leave-right',
 'settings-simple-enter-left',
 'settings-simple-enter-right',
 'settings-simple-enter-active'
 );

 this.mainViewport.classList.add(
 direction === 'enter'
 ? 'settings-simple-enter-right'
 : 'settings-simple-enter-left'
 );
 }

 if (targetSidebarView) {
 targetSidebarView.classList.add(
 'settings-sidebar-view-enter-simple'
 );
 }

 // Даём переключённому Tracks / Grid / List физически отрисоваться до начала въезда.
 await this._nextFrame();

 if (this.mainViewport) {
 this.mainViewport.classList.add(
 'settings-simple-enter-active'
 );
 }

 if (targetSidebarView) {
 targetSidebarView.classList.add(
 'settings-sidebar-view-enter-simple-active'
 );
 }

 await this._waitForMainPhase();

 this._clearTransitionClasses();

 if (sourceSidebarView) {
 sourceSidebarView.classList.add(
 'hidden'
 );
 }

 if (targetSidebarView) {
 targetSidebarView.classList.remove(
 'hidden'
 );
 }

 this.isTransitioning = false;
 }

 _prepareSidebar(
 sourceSidebarView,
 targetSidebarView
 ) {
 this._clearTransitionClasses();

 if (this.sidebar) {
 this.sidebar.classList.add(
 'settings-sidebar-transitioning'
 );
 }

 if (sourceSidebarView) {
 sourceSidebarView.classList.remove(
 'hidden'
 );
 sourceSidebarView.classList.add(
 'settings-sidebar-view-source'
 );
 }

 if (targetSidebarView) {
 targetSidebarView.classList.remove(
 'hidden'
 );
 targetSidebarView.classList.add(
 'settings-sidebar-view-target'
 );
 }
 }

 _clearTransitionClasses() {
 if (this.mainViewport) {
 this.mainViewport.classList.remove(
 'settings-simple-leave-left',
 'settings-simple-leave-right',
 'settings-simple-enter-right',
 'settings-simple-enter-left',
 'settings-simple-enter-active',
 'settings-transition-leaving',
 'settings-transition-enter-from-right',
 'settings-transition-enter-from-left',
 'settings-transition-active'
 );
 }

 if (this.sidebar) {
 this.sidebar.classList.remove(
 'settings-sidebar-transitioning'
 );
 }

 document
 .querySelectorAll(
 '#sidebar-music-view, #sidebar-settings-view'
 )
 .forEach(
 view => {
 view.classList.remove(
 'settings-sidebar-view-source',
 'settings-sidebar-view-target',
 'settings-sidebar-view-exit',
 'settings-sidebar-view-enter',
 'settings-sidebar-view-enter-simple',
 'settings-sidebar-view-enter-simple-active'
 );
 }
 );
 }

 _nextFrame() {
 return new Promise(
 resolve => {
 requestAnimationFrame(
 () => {
 requestAnimationFrame(
 resolve
 );
 }
 );
 }
 );
 }

 _waitForMainPhase() {
 const styles =
 getComputedStyle(
 document.documentElement
 );

 const duration =
 this._parseDuration(
 styles
 .getPropertyValue(
 '--settings-view-transition-duration'
 )
 .trim()
 );

 return new Promise(
 resolve => {
 window.setTimeout(
 resolve,
 duration + 20
 );
 }
 );
 }

 _parseDuration(value) {
 if (
 typeof value !== 'string' ||
 value.length === 0
 ) {
 return 0;
 }

 if (value.endsWith('ms')) {
 const milliseconds =
 Number.parseFloat(
 value
 );

 return Number.isFinite(
 milliseconds
 )
 ? milliseconds
 : 0;
 }

 if (value.endsWith('s')) {
 const seconds =
 Number.parseFloat(
 value
 );

 return Number.isFinite(
 seconds
 )
 ? seconds * 1000
 : 0;
 }

 return 0;
 }
}

window.SettingsViewTransition =
 new SettingsViewTransitionManager();