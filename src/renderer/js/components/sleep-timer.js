/**
 * ORPHIRA - SLEEP TIMER CONTROLLER
 * Управление таймером сна, цифровым циферблатом, плавным затуханием звука
 * и выполнением действий после окончания таймера.
 */
class SleepTimerController {
 constructor() {
 this.modalEl = null;
 this.triggerBtn = null;
 this.mainBtn = null;
 this.extensionsRow = null;
 this.statusEl = null;

 this.hours = 0;
 this.minutes = 45;
 this.seconds = 0;

 this.currentSegment = 'minutes';
 this.typeBuffer = '';
 this.typeTimeout = null;

 this.isRunning = false;
 this.remainingSeconds = 0;
 this.timerInterval = null;
 this.isWaitingForTrackEnd = false;
 this.isFadingOut = false;
 this.savedUserVolume = null;

 this.config = {
 duration: 45 * 60,
 action: 'pause',
 finishTrack: false,
 fadeOut: false,
 fadeOutDuration: 30
 };
 }

 init() {
 this._loadConfig();
 this._cacheElements();
 this._bindEvents();
 this._syncUIFromState();
 }

 _loadConfig() {
 const saved = window.state?.config?.sleepTimer;
 if (saved && typeof saved === 'object') {
 this.config = {
 duration: Number.isFinite(saved.duration) ? saved.duration : 45 * 60,
 action: saved.action || 'pause',
 finishTrack: Boolean(saved.finishTrack),
 fadeOut: Boolean(saved.fadeOut),
 fadeOutDuration: Number.isFinite(saved.fadeOutDuration) ? saved.fadeOutDuration : 30
 };
 }

 const totalSec = Math.max(0, this.config.duration);
 this.hours = Math.floor(totalSec / 3600);
 this.minutes = Math.floor((totalSec % 3600) / 60);
 this.seconds = totalSec % 60;
 }

 _saveConfig() {
 if (!window.state?.config) return;
 window.state.config.sleepTimer = {
 duration: this.hours * 3600 + this.minutes * 60 + this.seconds,
 action: this.config.action,
 finishTrack: this.config.finishTrack,
 fadeOut: this.config.fadeOut,
 fadeOutDuration: this.config.fadeOutDuration
 };
 window.api?.db?.saveConfig(window.state.config);
 }

 _cacheElements() {
 this.modalEl = document.getElementById('sleep-timer-modal');
 this.triggerBtn = document.getElementById('btn-sleep-timer');
 this.mainBtn = document.getElementById('sleep-timer-main-btn');
 this.extensionsRow = document.getElementById('sleep-timer-extensions');
 this.statusEl = document.getElementById('sleep-timer-status');
 this.sliderEl = document.getElementById('sleep-timer-slider');
 this.finishTrackCheckbox = document.getElementById('sleep-timer-opt-finish-track');
 this.fadeOutCheckbox = document.getElementById('sleep-timer-opt-fade-out');
 this.fadeBadge = document.getElementById('sleep-timer-fade-badge');
 this.fadeValEl = document.getElementById('sleep-timer-fade-val');
 }

 _bindEvents() {
 this.triggerBtn?.addEventListener('click', (e) => {
 e.stopPropagation();
 this.toggleModal();
 });

 document.getElementById('sleep-timer-close-btn')?.addEventListener('click', () => {
 this.closeModal();
 });

 this.modalEl?.addEventListener('click', (e) => {
 if (e.target === this.modalEl) {
 this.closeModal();
 }
 });

 document.addEventListener('keydown', (e) => {
 if (e.key === 'Escape' && !this.modalEl?.classList.contains('hidden')) {
 this.closeModal();
 }
 });

 // Нажатия и переключение активного сегмента циферблата
 document.querySelectorAll('.sleep-timer-dial-segment').forEach((el) => {
 el.addEventListener('click', () => {
 this._setActiveSegment(el.dataset.segment);
 });

 // Прокрутка колесиком мыши по сегментам
 el.addEventListener('wheel', (e) => {
 e.preventDefault();
 const delta = e.deltaY < 0 ? 1 : -1;
 this._adjustSegment(el.dataset.segment, delta);
 }, { passive: false });
 });

 // Управление клавиатурой при открытом циферблате
 document.querySelector('.sleep-timer-dial-container')?.addEventListener('keydown', (e) => {
 this._handleDialKeydown(e);
 });

 // Слайдер
 this.sliderEl?.addEventListener('input', (e) => {
 const totalMins = parseInt(e.target.value, 10) || 0;
 this.hours = Math.floor(totalMins / 60);
 this.minutes = totalMins % 60;
 this.seconds = 0;
 this._syncDialUI();
 this._syncPresetsUI();
 this._updateMainButtonText();
 this._saveConfig();
 });

 // Быстрые пресеты
 document.querySelectorAll('.sleep-timer-preset-btn').forEach((btn) => {
 btn.addEventListener('click', () => {
 const minutes = parseInt(btn.dataset.preset, 10) || 0;
 this.hours = Math.floor(minutes / 60);
 this.minutes = minutes % 60;
 this.seconds = 0;
 if (this.sliderEl) this.sliderEl.value = Math.min(180, minutes);
 this._syncDialUI();
 this._syncPresetsUI();
 this._updateMainButtonText();
 this._saveConfig();
 });
 });

 // Карточки действий (Остановить, Закрыть приложение, Сон ПК)
 document.querySelectorAll('.sleep-timer-action-card').forEach((card) => {
 card.addEventListener('click', () => {
 this.config.action = card.dataset.action;
 this._syncActionCardsUI();
 this._saveConfig();
 });
 });

 // Переключатель «Доиграть трек»
 this.finishTrackCheckbox?.addEventListener('change', (e) => {
 this.config.finishTrack = e.target.checked;
 this._saveConfig();
 });

 // Переключатель «Мягкое затухание»
 this.fadeOutCheckbox?.addEventListener('change', (e) => {
 this.config.fadeOut = e.target.checked;
 this._saveConfig();
 });

 // Интерактивная плашка времени затухания
 this._bindFadeBadgeEvents();

 // Главная кнопка Старт / Отменить
 this.mainBtn?.addEventListener('click', () => {
 if (this.isRunning) {
 this.cancelTimer();
 } else {
 this.startTimer();
 }
 });

 // Кнопки продления +5 мин и +15 мин
 document.getElementById('sleep-timer-ext-5')?.addEventListener('click', () => {
 this.extendTimer(5 * 60);
 });
 document.getElementById('sleep-timer-ext-15')?.addEventListener('click', () => {
 this.extendTimer(15 * 60);
 });
 }

 _bindFadeBadgeEvents() {
 if (!this.fadeBadge) return;

 // Колесико мыши над бейджем
 this.fadeBadge.addEventListener('wheel', (e) => {
 e.preventDefault();
 const delta = e.deltaY < 0 ? 5 : -5;
 this._setFadeOutDuration(this.config.fadeOutDuration + delta);
 }, { passive: false });

 // Скраббинг перетаскиванием мыши в стороны
 let isDragging = false;
 let startX = 0;
 let startVal = 30;

 this.fadeBadge.addEventListener('pointerdown', (e) => {
 if (e.button !== 0) return;
 isDragging = true;
 startX = e.clientX;
 startVal = this.config.fadeOutDuration;
 this.fadeBadge.setPointerCapture(e.pointerId);
 e.preventDefault();
 });

 this.fadeBadge.addEventListener('pointermove', (e) => {
 if (!isDragging) return;
 const diff = Math.round((e.clientX - startX) / 4);
 this._setFadeOutDuration(startVal + diff);
 });

 const stopDrag = (e) => {
 if (isDragging) {
 isDragging = false;
 try { this.fadeBadge.releasePointerCapture(e.pointerId); } catch (_) {}
 this._saveConfig();
 }
 };
 this.fadeBadge.addEventListener('pointerup', stopDrag);
 this.fadeBadge.addEventListener('pointercancel', stopDrag);
 }

 _setFadeOutDuration(val) {
 const clamped = Math.max(5, Math.min(120, val));
 this.config.fadeOutDuration = clamped;
 if (this.fadeValEl) this.fadeValEl.textContent = clamped;
 }

 _setActiveSegment(segment) {
 this.currentSegment = segment;
 this.typeBuffer = '';
 document.querySelectorAll('.sleep-timer-dial-segment').forEach((el) => {
 el.classList.toggle('active', el.dataset.segment === segment);
 if (el.dataset.segment === segment) el.focus();
 });
 }

 _adjustSegment(segment, delta) {
 if (segment === 'hours') {
 this.hours = (this.hours + delta + 24) % 24;
 } else if (segment === 'minutes') {
 this.minutes = (this.minutes + delta + 60) % 60;
 } else if (segment === 'seconds') {
 this.seconds = (this.seconds + delta + 60) % 60;
 }

 this._syncDialUI();
 if (this.sliderEl) {
 this.sliderEl.value = Math.min(180, this.hours * 60 + this.minutes);
 }
 this._syncPresetsUI();
 this._updateMainButtonText();
 this._saveConfig();
 }

 _handleDialKeydown(e) {
 const isDigit = /^[0-9]$/.test(e.key);

 if (isDigit) {
 e.preventDefault();
 if (this.typeTimeout) clearTimeout(this.typeTimeout);

 this.typeBuffer += e.key;
 const parsed = parseInt(this.typeBuffer, 10);

 if (this.currentSegment === 'hours') {
 this.hours = Math.min(23, parsed);
 } else if (this.currentSegment === 'minutes') {
 this.minutes = Math.min(59, parsed);
 } else if (this.currentSegment === 'seconds') {
 this.seconds = Math.min(59, parsed);
 }

 this._syncDialUI();
 this._updateMainButtonText();

 if (this.typeBuffer.length >= 2) {
 this.typeBuffer = '';
 if (this.currentSegment === 'hours') this._setActiveSegment('minutes');
 else if (this.currentSegment === 'minutes') this._setActiveSegment('seconds');
 } else {
 this.typeTimeout = setTimeout(() => {
 this.typeBuffer = '';
 }, 1200);
 }
 this._saveConfig();
 return;
 }

 if (e.key === 'ArrowUp') {
 e.preventDefault();
 this._adjustSegment(this.currentSegment, 1);
 } else if (e.key === 'ArrowDown') {
 e.preventDefault();
 this._adjustSegment(this.currentSegment, -1);
 } else if (e.key === 'ArrowLeft') {
 e.preventDefault();
 if (this.currentSegment === 'seconds') this._setActiveSegment('minutes');
 else if (this.currentSegment === 'minutes') this._setActiveSegment('hours');
 } else if (e.key === 'ArrowRight') {
 e.preventDefault();
 if (this.currentSegment === 'hours') this._setActiveSegment('minutes');
 else if (this.currentSegment === 'minutes') this._setActiveSegment('seconds');
 } else if (e.key === 'Backspace') {
 e.preventDefault();
 this._adjustSegment(this.currentSegment, -this[this.currentSegment]);
 }
 }

 _renderFlipDigits(element, value) {
  if (!element) return;
  const nextValue = String(value).padStart(2, '0').slice(-2);
  const previousValue = element.dataset.flipValue || '';
  if (previousValue === nextValue) return;

  if (!previousValue || previousValue.length !== nextValue.length) {
   element.replaceChildren();
   [...nextValue].forEach(digit => {
    const cell = document.createElement('span');
    cell.className = 'sleep-flip-digit';
    cell.textContent = digit;
    element.appendChild(cell);
   });
   element.dataset.flipValue = nextValue;
   return;
  }

  element.replaceChildren();
  [...nextValue].forEach((digit, index) => {
   const oldDigit = previousValue[index];
   const cell = document.createElement('span');
   cell.className = 'sleep-flip-digit';
   if (oldDigit === digit) {
    cell.textContent = digit;
   } else if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    cell.textContent = digit;
   } else {
    cell.classList.add('is-flipping');
    const oldFace = document.createElement('span');
    oldFace.className = 'sleep-flip-old';
    oldFace.textContent = oldDigit;
    const newFace = document.createElement('span');
    newFace.className = 'sleep-flip-new';
    newFace.textContent = digit;
    cell.append(oldFace, newFace);
    newFace.addEventListener('animationend', () => {
     cell.classList.remove('is-flipping');
     cell.replaceChildren(document.createTextNode(digit));
    }, { once: true });
   }
   element.appendChild(cell);
  });
  element.dataset.flipValue = nextValue;
 }

 _syncDialUI(countdownSeconds = null) {
  const hEl = document.getElementById('sleep-timer-dial-hours');
  const mEl = document.getElementById('sleep-timer-dial-minutes');
  const sEl = document.getElementById('sleep-timer-dial-seconds');
  const total = Number.isFinite(countdownSeconds) && this.isRunning
   ? Math.max(0, Math.floor(countdownSeconds))
   : (this.hours * 3600 + this.minutes * 60 + this.seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  this._renderFlipDigits(hEl, hours);
  this._renderFlipDigits(mEl, minutes);
  this._renderFlipDigits(sEl, seconds);
 }

 _syncPresetsUI() {
 const totalMins = this.hours * 60 + this.minutes;
 const isExactPreset = this.seconds === 0;

 document.querySelectorAll('.sleep-timer-preset-btn').forEach((btn) => {
 const presetVal = parseInt(btn.dataset.preset, 10);
 btn.classList.toggle('active', isExactPreset && presetVal === totalMins);
 });
 }

 _syncActionCardsUI() {
 document.querySelectorAll('.sleep-timer-action-card').forEach((card) => {
 card.classList.toggle('active', card.dataset.action === this.config.action);
 });
 }

 _formatTime(sec) {
 const h = Math.floor(sec / 3600);
 const m = Math.floor((sec % 3600) / 60);
 const s = sec % 60;
 return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
 }

 _updateMainButtonText() {
  const btnText = document.getElementById('sleep-timer-main-btn-text');
  const iconPath = this.mainBtn?.querySelector('svg path');
  if (!btnText) return;

  if (this.isRunning) {
   btnText.textContent = window.i18n?.t('sleep_timer_btn_cancel') || 'Отменить таймер';
   this.mainBtn?.classList.add('danger', 'is-cancel');
   if (iconPath) iconPath.setAttribute('d', 'M7 7h10v10H7z');
  } else {
   const totalSec = this.hours * 3600 + this.minutes * 60 + this.seconds;
   const tmpl = window.i18n?.t('sleep_timer_btn_start') || 'Запустить таймер • {time}';
   btnText.textContent = tmpl.replace('{time}', this._formatTime(totalSec));
   this.mainBtn?.classList.remove('danger', 'is-cancel');
   if (iconPath) iconPath.setAttribute('d', 'M8 5.2v13.6a.9.9 0 0 0 1.35.78l10.9-6.8a.9.9 0 0 0 0-1.56l-10.9-6.8A.9.9 0 0 0 8 5.2Z');
  }
 }

 _syncUIFromState() {
 this._syncDialUI();
 this._syncPresetsUI();
 this._syncActionCardsUI();

 if (this.sliderEl) {
 this.sliderEl.value = Math.min(180, this.hours * 60 + this.minutes);
 }
 if (this.finishTrackCheckbox) {
 this.finishTrackCheckbox.checked = this.config.finishTrack;
 }
 if (this.fadeOutCheckbox) {
 this.fadeOutCheckbox.checked = this.config.fadeOut;
 }
 if (this.fadeValEl) {
 this.fadeValEl.textContent = this.config.fadeOutDuration;
 }

 this._updateMainButtonText();
 }

 toggleModal() {
 if (!this.modalEl) return;
 if (this.modalEl.classList.contains('hidden')) {
 this.openModal();
 } else {
 this.closeModal();
 }
 }

 openModal() {
 if (!this.modalEl) return;
 this.modalEl.classList.remove('hidden');
 this.triggerBtn?.classList.add('active');
 }

 closeModal() {
 if (!this.modalEl) return;
 this.modalEl.classList.add('hidden');
 if (!this.isRunning) {
 this.triggerBtn?.classList.remove('active');
 }
 }

 _animateTimerState(kind) {
  if (document.body.classList.contains('no-transitions') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const card = this.modalEl?.querySelector('.sleep-timer-card');
  const dial = this.modalEl?.querySelector('.sleep-timer-dial-container');
  const button = this.mainBtn;
  const keyframes = kind === 'start'
    ? [{ opacity: .82, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }]
    : [{ opacity: 1, transform: 'translateY(0)' }, { opacity: .9, transform: 'translateY(2px)' }, { opacity: 1, transform: 'translateY(0)' }];
  [card, dial].filter(Boolean).forEach(element => {
    element.animate(keyframes, { duration: kind === 'start' ? 240 : 190, easing: 'cubic-bezier(.2,.75,.25,1)' });
  });
  if (button?.animate) {
    button.animate(
      kind === 'start'
        ? [{ transform: 'scale(.97)' }, { transform: 'scale(1)' }]
        : [{ transform: 'scale(1)' }, { transform: 'scale(.96)' }, { transform: 'scale(1)' }],
      { duration: 210, easing: 'cubic-bezier(.2,.75,.25,1)' }
    );
  }
 }

 startTimer() {
 const totalSec = this.hours * 3600 + this.minutes * 60 + this.seconds;
 if (totalSec <= 0) return;

 this.remainingSeconds = totalSec;
 this.isRunning = true;
 this.isWaitingForTrackEnd = false;
 this.isFadingOut = false;

 this.triggerBtn?.classList.add('is-running');
 this.mainBtn?.classList.add('danger');
 this.extensionsRow?.classList.remove('hidden');

 this._updateStatusRunning();
 this._syncDialUI(this.remainingSeconds);
 this._updateMainButtonText();
 this._animateTimerState('start');

 if (this.timerInterval) clearInterval(this.timerInterval);
 this.timerInterval = setInterval(() => {
 this._tick();
 }, 1000);
 }

 _tick() {
 this.remainingSeconds--;

 if (this.remainingSeconds > 0) {
 this._syncDialUI(this.remainingSeconds);
 this._updateStatusRunning();

 // Запуск мягкого затухания звука
 if (
 this.config.fadeOut &&
 !this.isFadingOut &&
 this.remainingSeconds <= this.config.fadeOutDuration
 ) {
 this._startFadeOut(this.remainingSeconds);
 }
 } else {
 clearInterval(this.timerInterval);
 this.timerInterval = null;

 if (this.config.finishTrack && window.AudioEngine?.isActiveAudioPlaying?.()) {
 this._waitForTrackEndAndExecute();
 } else {
 this._executeFinalAction();
 }
 }
 }

 _updateStatusRunning() {
 if (!this.statusEl) return;
 this.statusEl.classList.add('running-time');
 const tmpl = window.i18n?.t('sleep_timer_running_hint') || 'Осталось: {time} • Идёт отсчёт';
 this.statusEl.textContent = tmpl.replace('{time}', this._formatTime(this.remainingSeconds));
 }

 _startFadeOut(durationSec) {
 this.isFadingOut = true;
 const engine = window.AudioEngine;
 if (!engine?.masterGain) return;

 const ctx = engine.audioContext;
 if (!ctx) return;

 this.savedUserVolume = engine.masterGain.gain.value;
 const now = ctx.currentTime;
 const fadeTime = Math.max(1, durationSec);

 engine.masterGain.gain.cancelScheduledValues(now);
 engine.masterGain.gain.setValueAtTime(this.savedUserVolume, now);
 engine.masterGain.gain.linearRampToValueAtTime(0.0001, now + fadeTime);
 }

 _waitForTrackEndAndExecute() {
 this.isWaitingForTrackEnd = true;
 if (this.statusEl) {
 this.statusEl.textContent = window.i18n?.t('sleep_timer_waiting_track') || 'Ожидание завершения трека…';
 }
 }

 /**
 * Перехват завершения трека при опции "Доиграть трек":
 * Останавливает плеер, сбрасывает таймлайн в 0:00 и применяет действие.
 */
 handleTrackFinished() {
 this.isWaitingForTrackEnd = false;
 const engine = window.AudioEngine;
 if (engine) {
 engine.pause();
 const audio = engine.audioElement;
 if (audio) {
 try { audio.currentTime = 0; } catch (_) {}
 }
 }

 if (window.Timeline) {
 window.Timeline.resetTime(0);
 window.Timeline.updateUI(0, window.Timeline.getDuration());
 }

 if (window.State) {
 window.State.updatePlayButtonUI();
 }

 this._executeFinalAction();
 }

 async _executeFinalAction() {
 const action = this.config.action;
 this.cancelTimer(true, false);

 if (action === 'quit') {
  if (window.AudioEngine?.pause) window.AudioEngine.pause();
  try {
   await window.api?.system?.quit?.();
  } catch (error) {
   console.error('[SleepTimer] Could not quit the application:', error);
  }
 } else if (action === 'sleep') {
  if (window.AudioEngine?.pause) window.AudioEngine.pause();
  await window.api?.system?.sleep?.();
 } else {
 if (window.AudioEngine?.pause) window.AudioEngine.pause();
 }
 }

 extendTimer(secondsToAdd) {
 if (!this.isRunning) return;

 this.remainingSeconds += secondsToAdd;

 // Если затухание уже началось, отменяем его и возвращаем громкость
 if (this.isFadingOut && this.savedUserVolume !== null) {
 const engine = window.AudioEngine;
 if (engine?.masterGain && engine.audioContext) {
 const now = engine.audioContext.currentTime;
 engine.masterGain.gain.cancelScheduledValues(now);
 engine.masterGain.gain.setValueAtTime(this.savedUserVolume, now);
 }
 this.isFadingOut = false;
 }

 this._syncDialUI(this.remainingSeconds);
 this._updateStatusRunning();

 if (window.Toast) {
 const mins = Math.round(secondsToAdd / 60);
 window.Toast.info(`+${mins} мин добавлено к таймеру`);
 }
 }

 cancelTimer(restoreVolume = true, animate = true) {
 if (animate && this.isRunning) this._animateTimerState('cancel');
 if (this.timerInterval) {
 clearInterval(this.timerInterval);
 this.timerInterval = null;
 }

 this.isRunning = false;
 this.isWaitingForTrackEnd = false;

 // Восстановление громкости
 if (restoreVolume && this.isFadingOut && this.savedUserVolume !== null) {
 const engine = window.AudioEngine;
 if (engine?.masterGain && engine.audioContext) {
 const now = engine.audioContext.currentTime;
 engine.masterGain.gain.cancelScheduledValues(now);
 engine.masterGain.gain.setValueAtTime(this.savedUserVolume, now);
 }
 }
 this.isFadingOut = false;
 this.savedUserVolume = null;

 this.triggerBtn?.classList.remove('is-running');
 this.mainBtn?.classList.remove('danger');
 this.extensionsRow?.classList.add('hidden');

 if (this.statusEl) {
 this.statusEl.classList.remove('running-time');
 this.statusEl.textContent = window.i18n?.t('sleep_timer_saved_hint') || 'Сохранено • Настройки не сбросятся';
 }

 this._syncDialUI();
 this._updateMainButtonText();
 }
}

window.SleepTimer = new SleepTimerController();