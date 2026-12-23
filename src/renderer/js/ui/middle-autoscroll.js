/**
 * ORPHIRA - GLOBAL MIDDLE-BUTTON AUTOSCROLL
 *
 * Единый middle-button autoscroll для прокручиваемых Renderer surfaces.
 *
 * Режимы:
 * - быстрый middle click фиксирует autoscroll до следующего клика;
 * - middle hold + движение работает только пока кнопка удерживается;
 * - скорость зависит от вертикального расстояния от точки активации;
 * - динамически созданный DOM поддерживается автоматически;
 * - прокручиваемый контейнер определяется непосредственно в момент нажатия.
 *
 * Fullscreen lyrics исключены из общего менеджера, поскольку имеют
 * собственную karaoke-follow и user-scroll механику.
 */
class MiddleAutoscrollManager {
 constructor() {
 this.active = false;
 this.mode = null;
 this.scrollElement = null;
 this.frameId = null;
 this.originX = 0;
 this.originY = 0;
 this.pointerX = 0;
 this.pointerY = 0;
 this.lastFrameTime = 0;
 this.middleDown = false;
 this.pressStartedAt = 0;
 this.pressOriginX = 0;
 this.pressOriginY = 0;
 this.pressMoved = false;
 this.clickDurationThreshold = 260;
 this.clickMovementThreshold = 7;
 this.deadZone = 10;
 this.accelerationRange = 150;
 this.maximumBaseSpeed = 4200;
 this.maximumOverflowSpeed = 3800;
 this.overflowAcceleration = 12;
 this.initialized = false;
 this._boundFrame =
 timestamp => {
 this._runFrame(
 timestamp
 );
 };
 }

 init() {
 if (this.initialized) {
 return;
 }
 this.initialized = true;

 document.addEventListener(
 'mousedown',
 event => {
 this._handleMouseDown(
 event
 );
 },
 true
 );

 document.addEventListener(
 'mouseup',
 event => {
 this._handleMouseUp(
 event
 );
 },
 true
 );

 document.addEventListener(
 'mousemove',
 event => {
 this._handleMouseMove(
 event
 );
 },
 true
 );

 document.addEventListener(
 'auxclick',
 event => {
 this._handleAuxClick(
 event
 );
 },
 true
 );

 window.addEventListener(
 'blur',
 () => {
 this.stop();
 }
 );

 document.addEventListener(
 'keydown',
 event => {
 if (
 !this.active ||
 event.key !== 'Escape'
 ) {
 return;
 }
 this.stop();
 },
 true
 );
 }

 _isExcludedTarget(target) {
 if (
 !(target instanceof Element)
 ) {
 return true;
 }

 if (
 target.closest(
 '[data-middle-autoscroll="off"]'
 )
 ) {
 return true;
 }

 if (
 target.closest(
 '#fs-lyrics-content'
 )
 ) {
 return true;
 }

 if (
 target.closest(
 '.album-cover-viewer'
 )
 ) {
 return true;
 }

 return false;
 }

 _isVerticallyScrollable(element) {
 if (
 !(element instanceof HTMLElement)
 ) {
 return false;
 }

 if (
 element.dataset
 ?.middleAutoscroll ===
 'off'
 ) {
 return false;
 }

 const style =
 window.getComputedStyle(
 element
 );

 const overflowY =
 style.overflowY;

 const allowsVerticalScroll =
 overflowY === 'auto' ||
 overflowY === 'scroll' ||
 overflowY === 'overlay';

 if (!allowsVerticalScroll) {
 return false;
 }

 return (
 element.scrollHeight >
 element.clientHeight + 1
 );
 }

 _findScrollableElement(target) {
 if (
 !(target instanceof Element) ||
 this._isExcludedTarget(
 target
 )
 ) {
 return null;
 }

 const forced =
 target.closest(
 '[data-middle-autoscroll="on"]'
 );

 if (
 forced instanceof HTMLElement &&
 this._isVerticallyScrollable(
 forced
 )
 ) {
 return forced;
 }

 let current =
 target;

 while (
 current &&
 current !==
 document.body &&
 current !==
 document.documentElement
 ) {
 if (
 current instanceof HTMLElement &&
 this._isVerticallyScrollable(
 current
 )
 ) {
 return current;
 }

 current =
 current.parentElement;
 }

 return null;
 }

 _handleMouseDown(event) {
 if (
 event.button === 1
 ) {
 const target =
 event.target;

 if (
 this.active
 ) {
 event.preventDefault();
 event.stopPropagation();
 this.stop();
 return;
 }

 const scrollElement =
 this._findScrollableElement(
 target
 );

 if (!scrollElement) {
 return;
 }

 event.preventDefault();
 event.stopPropagation();

 this._start(
 scrollElement,
 event
 );

 return;
 }

 if (this.active) {
 this.stop();
 }
 }

 _handleMouseUp(event) {
 if (
 event.button !== 1 ||
 !this.active
 ) {
 return;
 }

 event.preventDefault();
 event.stopPropagation();

 this.middleDown =
 false;

 const pressDuration =
 performance.now() -
 this.pressStartedAt;

 const isQuickClick =
 !this.pressMoved &&
 pressDuration <=
 this.clickDurationThreshold;

 if (isQuickClick) {
 this.mode =
 'latched';
 return;
 }

 this.stop();
 }

 _handleMouseMove(event) {
 if (!this.active) {
 return;
 }

 this.pointerX =
 event.clientX;
 this.pointerY =
 event.clientY;

 if (
 !this.middleDown ||
 this.pressMoved
 ) {
 return;
 }

 const deltaX =
 event.clientX -
 this.pressOriginX;

 const deltaY =
 event.clientY -
 this.pressOriginY;

 const movement =
 Math.hypot(
 deltaX,
 deltaY
 );

 if (
 movement >
 this.clickMovementThreshold
 ) {
 this.pressMoved =
 true;
 this.mode =
 'hold';
 }
 }

 _handleAuxClick(event) {
 if (
 event.button !== 1
 ) {
 return;
 }

 if (
 this.active ||
 this._findScrollableElement(
 event.target
 )
 ) {
 event.preventDefault();
 event.stopPropagation();
 }
 }

 _start(scrollElement, event) {
 this.active =
 true;

 this.mode =
 'pending';

 this.scrollElement =
 scrollElement;

 this.originX =
 event.clientX;

 this.originY =
 event.clientY;

 this.pointerX =
 event.clientX;

 this.pointerY =
 event.clientY;

 this.pressOriginX =
 event.clientX;

 this.pressOriginY =
 event.clientY;

 this.pressStartedAt =
 performance.now();

 this.pressMoved =
 false;

 this.middleDown =
 true;

 this.lastFrameTime =
 0;

 this.scrollElement
 .classList.add(
 'orphira-middle-autoscrolling'
 );

 document.body
 .classList.add(
 'orphira-middle-autoscroll-active'
 );

 if (
 this.frameId === null
 ) {
 this.frameId =
 requestAnimationFrame(
 this._boundFrame
 );
 }
 }

 _calculateSpeed() {
 const distance =
 this.pointerY -
 this.originY;

 const absoluteDistance =
 Math.abs(
 distance
 );

 if (
 absoluteDistance <=
 this.deadZone
 ) {
 return 0;
 }

 const direction =
 Math.sign(
 distance
 );

 const activeDistance =
 absoluteDistance -
 this.deadZone;

 const normalizedDistance =
 Math.min(
 1,
 activeDistance /
 this.accelerationRange
 );

 const acceleration =
 Math.pow(
 normalizedDistance,
 1.55
 );

 let pixelsPerSecond =
 this.maximumBaseSpeed *
 acceleration;

 if (
 activeDistance >
 this.accelerationRange
 ) {
 const overflowDistance =
 activeDistance -
 this.accelerationRange;

 pixelsPerSecond +=
 Math.min(
 this.maximumOverflowSpeed,
 overflowDistance *
 this.overflowAcceleration
 );
 }

 return (
 pixelsPerSecond *
 direction
 );
 }

 _runFrame(timestamp) {
 this.frameId =
 null;

 if (
 !this.active ||
 !this.scrollElement ||
 !this.scrollElement
 .isConnected
 ) {
 this.stop();
 return;
 }

 const previousTime =
 this.lastFrameTime ||
 timestamp;

 const elapsed =
 Math.min(
 34,
 Math.max(
 0,
 timestamp -
 previousTime
 )
 );

 this.lastFrameTime =
 timestamp;

 const speed =
 this._calculateSpeed();

 if (
 Math.abs(speed) >
 0.01 &&
 elapsed >
 0
 ) {
 const maximumScrollTop =
 Math.max(
 0,
 this.scrollElement
 .scrollHeight -
 this.scrollElement
 .clientHeight
 );

 const currentScrollTop =
 this.scrollElement
 .scrollTop;

 const nextScrollTop =
 Math.max(
 0,
 Math.min(
 maximumScrollTop,
 currentScrollTop +
 speed *
 (
 elapsed / 1000
 )
 )
 );

 if (
 Math.abs(
 nextScrollTop -
 currentScrollTop
 ) >= 0.01
 ) {
 this.scrollElement
 .scrollTop =
 nextScrollTop;
 }
 }

 if (this.active) {
 this.frameId =
 requestAnimationFrame(
 this._boundFrame
 );
 }
 }

 stop() {
 const previousElement =
 this.scrollElement;

 this.active =
 false;

 this.mode =
 null;

 this.scrollElement =
 null;

 this.middleDown =
 false;

 this.pressMoved =
 false;

 this.lastFrameTime =
 0;

 if (
 this.frameId !== null
 ) {
 cancelAnimationFrame(
 this.frameId
 );
 this.frameId =
 null;
 }

 previousElement
 ?.classList.remove(
 'orphira-middle-autoscrolling'
 );

 document.body
 ?.classList.remove(
 'orphira-middle-autoscroll-active'
 );
 }
}

window.MiddleAutoscroll =
 new MiddleAutoscrollManager();

window.MiddleAutoscroll.init();