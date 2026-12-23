/**
 * ORPHIRA - AUDIO CONTROL CENTER
 *
 * Единая панель управления звуком.
 *
 * Интерфейс отделён от аудиодвижка.
 * Все параметры изменяются через AudioSettingsController.
 */
class AudioControlCenterManager {
  constructor() {
    this.initialized = false;
    this.isOpen = false;
    this.modal = null;
    this.previousFocus = null;
    this.surfaceObserver = null;
    this.pitchStatusBound = false;
  }

  init() {
    if (this.initialized) {
      return;
    }

    this.createModal();
    this.bindEvents();
    if (!this.pitchStatusBound) {
      this.pitchStatusBound = true;
      window.addEventListener('orphira:pitch-shifter-ready', () => this.sync());
      window.addEventListener('orphira:pitch-shifter-unavailable', () => {
        this.sync();
        window.Toast?.warn?.(window.i18n?.t?.('audio_center_pitch_unavailable') || 'Independent pitch shift is unavailable in this runtime.');
      });
    }

    window.AudioSettingsController?.subscribe(() => {
      this.sync();
    });

    this.initialized = true;
    this.sync();
  }

  createModal() {
    const modal = document.createElement('div');

    modal.id = 'audio-control-center';
    modal.className = 'modal-overlay audio-center-overlay hidden';

    modal.innerHTML = `
      <div
        class="glass-modal audio-center-window"
        role="dialog"
        aria-modal="true"
        aria-labelledby="audio-center-title"
      >
        <div class="audio-center-header">
          <div class="audio-center-heading">
            <span id="audio-center-title" data-i18n="audio_center_title">Audio Control Center</span>
            <span class="audio-center-beta">BETA</span>
          </div>

          <div class="audio-center-header-actions">
            <button type="button" class="audio-center-reset-all" id="audio-center-reset-all" data-i18n="audio_center_reset_all">Reset all</button>
            <button
            type="button"
            class="audio-center-close"
            id="audio-center-close"
            data-i18n-tooltip="btn_close"
            aria-label="Close"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none"
              stroke="currentColor" stroke-width="2"
              stroke-linecap="round">
              <path d="M18 6L6 18M6 6l12 12"/>
            </svg>
          </button>
          </div>
        </div>

        <div class="audio-center-content">
          <section class="audio-center-section">
            <div class="audio-center-section-header">
              <span data-i18n="speed_title">Speed</span>
              <button class="audio-center-reset" data-reset="speed">1.0x</button>
            </div>

            <div class="audio-center-control-row">
              <input
                type="range"
                data-audio-control="speed"
                min="0.2"
                max="2"
                step="0.05"
                value="1"
              >

              <div class="audio-center-number-box">
                <input
                  type="number"
                  data-audio-number="speed"
                  min="0.2"
                  max="2"
                  step="0.05"
                  value="1"
                >
                <span>x</span>
              </div>
            </div>

            <div class="audio-center-presets">
              <button data-speed-preset="0.5">0.5x</button>
              <button data-speed-preset="0.8">0.8x</button>
              <button data-speed-preset="1">1x</button>
              <button data-speed-preset="1.25">1.25x</button>
              <button data-speed-preset="1.5">1.5x</button>
              <button data-speed-preset="2">2x</button>
            </div>
          </section>

          <section class="audio-center-section">
            <div class="audio-center-section-header">
              <span data-i18n="audio_center_amplification">Amplification</span>
              <button class="audio-center-reset" data-reset="amplification">0 dB</button>
            </div>

            <div class="audio-center-control-row">
              <input
                type="range"
                data-audio-control="amplification"
                min="-12"
                max="12"
                step="0.5"
                value="0"
              >

              <div class="audio-center-number-box">
                <input
                  type="number"
                  data-audio-number="amplification"
                  min="-12"
                  max="12"
                  step="0.5"
                  value="0"
                >
                <span>dB</span>
              </div>
            </div>
          </section>

          <section class="audio-center-section">
            <div class="audio-center-section-header">
              <span data-i18n="set_crossfade">Crossfade Duration</span>

              <span
                class="audio-center-value"
                id="audio-center-crossfade-value"
              >2s</span>
            </div>

            <div class="audio-center-control-row">
              <input
                type="range"
                data-audio-control="crossfade"
                min="0"
                max="8"
                step="1"
                value="2"
              >
            </div>

            <div class="audio-center-range-labels">
              <span data-i18n="audio_center_disabled">Disabled</span>
              <span>8s</span>
            </div>
          </section>

          <section class="audio-center-section">
            <div class="audio-center-section-header">
              <span data-i18n="audio_center_pitch_title">Pitch / Tone</span>
              <button class="audio-center-reset" data-reset="pitchShift">0 st</button>
            </div>
            <div class="audio-center-control-row">
              <input type="range" data-audio-control="pitchShift" min="-12" max="12" step="1" value="0">
              <div class="audio-center-number-box">
                <input type="number" data-audio-number="pitchShift" min="-12" max="12" step="1" value="0">
                <span>st</span>
              </div>
            </div>
            <small class="audio-center-hint" id="audio-center-pitch-hint" data-i18n="audio_center_pitch_hint">Changes pitch independently from playback speed. Tempo stays unchanged.</small>
          </section>

          <section class="audio-center-section audio-center-section-last">
            <div class="audio-center-switch-row">
              <div class="audio-center-switch-info">
                <span data-i18n="audio_center_preserve_pitch">Preserve Pitch</span>
                <small data-i18n="audio_center_preserve_pitch_desc">
                  Keep the original pitch when changing playback speed
                </small>
              </div>

              <label class="toggle-switch">
                <input
                  type="checkbox"
                  id="audio-center-preserve-pitch"
                  checked
                >
                <span class="toggle-slider"></span>
              </label>
            </div>
          </section>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    this.modal = modal;

    // Локализуем динамически созданное окно.
    window.i18n?.updateDOM?.();
  }

  bindEvents() {
    this.modal.querySelector('#audio-center-close')
      ?.addEventListener('click', () => this.close());

    this.modal.querySelector('#audio-center-reset-all')?.addEventListener('click', () => {
      const controller = window.AudioSettingsController;
      if (!controller) return;
      for (const [id, control] of controller.controls) {
        controller.set(id, control.defaultValue);
      }
      this.sync();
      window.Toast?.success?.(window.i18n?.t?.('audio_center_reset_done') || 'Audio settings reset.');
    });

    this.modal.addEventListener('click', event => {
      if (event.target === this.modal) {
        this.close();
      }
    });

    this.modal.querySelectorAll('[data-audio-control]')
      .forEach(input => {
        input.addEventListener('input', () => {
          window.AudioSettingsController?.set(
            input.dataset.audioControl,
            input.value
          );
        });

        // Двойное нажатие возвращает значение по умолчанию.
        input.addEventListener('dblclick', event => {
          event.preventDefault();

          const controller = window.AudioSettingsController;
          const id = input.dataset.audioControl;
          const control = controller?.controls.get(id);

          if (!control) {
            return;
          }

          controller.set(id, control.defaultValue);
        });
      });

    this.modal.querySelectorAll('[data-audio-number]')
      .forEach(input => {
        input.addEventListener('change', () => {
          const controller = window.AudioSettingsController;
          const id = input.dataset.audioNumber;

          if (!controller?.set(id, input.value)) {
            input.value = controller?.get(id) ?? '';
          }

          this.sync();
        });
      });

    this.modal.querySelectorAll('[data-speed-preset]')
      .forEach(button => {
        button.addEventListener('click', () => {
          window.AudioSettingsController?.set(
            'speed',
            Number(button.dataset.speedPreset)
          );
        });
      });

    this.modal.querySelectorAll('[data-reset]')
      .forEach(button => {
        button.addEventListener('click', () => {
          const id = button.dataset.reset;
          const control = window.AudioSettingsController?.controls.get(id);

          if (control) {
            window.AudioSettingsController.set(id, control.defaultValue);
          }
        });
      });

    this.modal.querySelector('#audio-center-preserve-pitch')
      ?.addEventListener('change', event => {
        window.AudioSettingsController?.set(
          'preservePitch',
          event.target.checked ? 1 : 0
        );
      });

    // Перехватываем Escape перед обработчиками Fullscreen Player.
    document.addEventListener('keydown', event => {
      if (!this.isOpen || event.key !== 'Escape') {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      this.close();
    }, true);

    document.addEventListener('click', event => {
      const button = event.target.closest(
        '#btn-speed-toggle, #fs-btn-speed'
      );

      if (!button) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      this.toggle();
    });

    // Следим за сменой поверхностей, чтобы окно не оставалось
    // открытым после перехода из Fullscreen к Artist или Album.
    this.surfaceObserver = new MutationObserver(() => {
      if (
        this.isOpen &&
        window.EntitySurfaceManager?.hasEntitiesAboveFullscreen?.()
      ) {
        this.close();
      }
    });

    this.surfaceObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['class']
    });
  }

  sync() {
    const controller = window.AudioSettingsController;

    if (!controller || !this.modal) {
      return;
    }

    for (const [id] of controller.controls) {
      const value = controller.get(id);

      const slider = this.modal.querySelector(
        `[data-audio-control="${id}"]`
      );

      const number = this.modal.querySelector(
        `[data-audio-number="${id}"]`
      );

      if (slider) {
        slider.value = value;
      }

      if (number && document.activeElement !== number) {
        number.value = value;
      }
    }

    const speed = controller.get('speed');

    const formattedSpeed =
      `${speed.toFixed(2).replace(/\.00$/, '.0')}x`;

    // Кнопки открытия используют SVG, поэтому скорость
    // отображается только внутри Audio Control Center.

    this.modal.querySelectorAll('[data-speed-preset]')
      .forEach(button => {
        button.classList.toggle(
          'active',
          Math.abs(Number(button.dataset.speedPreset) - speed) < 0.001
        );
      });

    const crossfade = controller.get('crossfade');

    const crossfadeValue = this.modal.querySelector(
      '#audio-center-crossfade-value'
    );

    if (crossfadeValue) {
      crossfadeValue.textContent =
        crossfade > 0 ? `${crossfade}s` : '0s';
    }

    const pitchEngine = window.AudioEngine;
    const pitchStatus = pitchEngine?.pitchShifterStatus || 'pending';
    const pitchAvailable = pitchStatus !== 'unavailable';
    const pitchHint = this.modal.querySelector('#audio-center-pitch-hint');
    if (pitchHint) {
      pitchHint.textContent = pitchStatus === 'unavailable'
        ? (window.i18n?.t?.('audio_center_pitch_unavailable') || 'Independent pitch shift is unavailable in this runtime.')
        : (window.i18n?.t?.('audio_center_pitch_hint') || 'Changes pitch independently from playback speed. Tempo stays unchanged.');
      pitchHint.classList.toggle('is-unavailable', pitchStatus === 'unavailable');
    }
    const pitchSlider = this.modal.querySelector('[data-audio-control="pitchShift"]');
    const pitchNumber = this.modal.querySelector('[data-audio-number="pitchShift"]');
    if (pitchSlider) pitchSlider.disabled = !pitchAvailable;
    if (pitchNumber) pitchNumber.disabled = !pitchAvailable;

    const pitchToggle = this.modal.querySelector(
      '#audio-center-preserve-pitch'
    );

    if (pitchToggle) {
      // Preserve Pitch applies to playback-rate changes; the independent Pitch Shift
      // runs later in the AudioWorklet. Both controls can be active simultaneously.
      pitchToggle.checked = controller.get('preservePitch') === 1;
      pitchToggle.disabled = false;
      pitchToggle.title = window.i18n?.t('audio_center_pitch_preserve_hint') || 'Preserve pitch when changing playback speed.';
    }
  }

  open() {
    if (!this.modal) {
      return;
    }

    this.previousFocus = document.activeElement;

    this.sync();

    this.modal.classList.remove('hidden');
    this.isOpen = true;

    document.getElementById('btn-speed-toggle')
      ?.classList.add('active');

    document.getElementById('fs-btn-speed')
      ?.classList.add('active');
  }

  close() {
    if (!this.modal || !this.isOpen) {
      return;
    }

    this.modal.classList.add('hidden');
    this.isOpen = false;

    document.getElementById('btn-speed-toggle')
      ?.classList.remove('active');

    document.getElementById('fs-btn-speed')
      ?.classList.remove('active');

    if (this.previousFocus?.isConnected) {
      this.previousFocus.focus();
    }
  }

  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }
}

window.AudioControlCenter = new AudioControlCenterManager();