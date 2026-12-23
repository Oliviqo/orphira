/**
 * ORPHIRA - FULLSCREEN PLAYBACK SPEED
 *
 * Отдельное окно управления скоростью Fullscreen Player.
 *
 * Использует существующий регулятор скорости основного плеера,
 * чтобы не дублировать управление AudioEngine и сохранение настроек.
 */
class FullscreenSpeedManager {
  constructor() {
    this.initialized = false;
    this.isOpen = false;

    this.modal = null;
    this.button = null;
    this.badge = null;
    this.slider = null;

    this.fullscreenObserver = null;
    this.surfaceObserver = null;
    this.speedObserver = null;

    this.presets = [
      0.5,
      0.8,
      1.0,
      1.25,
      1.5,
      2.0
    ];
  }

  init() {
    if (this.initialized) {
      return;
    }

    this.button = document.getElementById('fs-btn-speed');
    this.badge = document.getElementById('fs-speed-text');

    if (!this.button) {
      return;
    }

    this.createModal();
    this.bindEvents();
    this.observeFullscreen();
    this.observeSurfaces();
    this.observeSpeed();

    this.sync();

    this.initialized = true;
  }

  createModal() {
    if (document.getElementById('fs-speed-modal')) {
      this.modal = document.getElementById('fs-speed-modal');
      this.slider = document.getElementById('fs-speed-slider');
      return;
    }

    const modal = document.createElement('div');

    modal.id = 'fs-speed-modal';
    modal.className = 'modal-overlay fs-speed-modal hidden';

    modal.innerHTML = `
      <div
        class="glass-modal fs-speed-modal-content"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fs-speed-title"
      >
        <div class="fs-speed-header">
          <div class="fs-speed-heading">
            <span
              id="fs-speed-title"
              data-i18n="speed_title"
            >Speed</span>

            <span
              class="fs-speed-current"
              id="fs-speed-current"
            >1.0x</span>
          </div>

          <button
            type="button"
            class="fs-speed-close"
            id="fs-speed-close"
            aria-label="Close"
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M18 6L6 18M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <div class="fs-speed-body">
          <div class="fs-speed-range-labels">
            <span>0.2x</span>
            <span>2.0x</span>
          </div>

          <input
            type="range"
            id="fs-speed-slider"
            class="fs-speed-slider"
            min="0.2"
            max="2.0"
            step="0.05"
            value="1.0"
            aria-label="Playback Speed"
            data-i18n-aria-label="btn_speed"
          >

          <div
            class="fs-speed-presets"
            id="fs-speed-presets"
          ></div>

          <button
            type="button"
            class="fs-speed-reset"
            id="fs-speed-reset"
          >
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M3 12a9 9 0 1 0 3-6.7"/>
              <path d="M3 4v5h5"/>
            </svg>

            <span>1.0x</span>
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    this.modal = modal;
    this.slider = document.getElementById('fs-speed-slider');

    this.renderPresets();
  }

  renderPresets() {
    const container = document.getElementById('fs-speed-presets');

    if (!container) {
      return;
    }

    container.innerHTML = '';

    this.presets.forEach(speed => {
      const button = document.createElement('button');

      button.type = 'button';
      button.className = 'fs-speed-preset';
      button.dataset.speed = String(speed);
      button.textContent = `${speed}x`;

      button.addEventListener('click', () => {
        this.setSpeed(speed);
      });

      container.appendChild(button);
    });
  }

  bindEvents() {
    this.button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();

      this.toggle();
    });

    this.slider?.addEventListener('input', event => {
      this.setSpeed(event.target.value);
    });

    document.getElementById('fs-speed-reset')
      ?.addEventListener('click', () => {
        this.setSpeed(1.0);
      });

    document.getElementById('fs-speed-close')
      ?.addEventListener('click', () => {
        this.close();
      });

    this.modal?.addEventListener('click', event => {
      if (event.target === this.modal) {
        this.close();
      }
    });

    // Окно скорости перехватывает Escape раньше обработчиков Fullscreen.
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !this.isOpen) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      this.close();
    }, true);

    // При закрытии других окон скорость не должна оставаться поверх них.
    document.addEventListener('click', event => {
      if (!this.isOpen) {
        return;
      }

      if (
        this.modal?.contains(event.target) ||
        this.button?.contains(event.target)
      ) {
        return;
      }

      this.close();
    });
  }

  getSpeed() {
    const saved = Number(
      window.state?.config?.lastState?.playbackRate
    );

    if (Number.isFinite(saved) && saved >= 0.2 && saved <= 2.0) {
      return saved;
    }

    const mainSlider = document.getElementById('ui-speed');
    const sliderValue = Number(mainSlider?.value);

    if (
      Number.isFinite(sliderValue) &&
      sliderValue >= 0.2 &&
      sliderValue <= 2.0
    ) {
      return sliderValue;
    }

    return 1.0;
  }

  setSpeed(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
      return;
    }

    const speed = Math.max(0.2, Math.min(2.0, number));

    const mainSlider = document.getElementById('ui-speed');

    if (!mainSlider) {
      return;
    }

    // Существующий обработчик input изменяет AudioEngine и сохраняет скорость.
    mainSlider.value = String(speed);

    mainSlider.dispatchEvent(
      new Event('input', {
        bubbles: true
      })
    );

    this.sync(speed);
  }

  formatSpeed(value) {
    const speed = Number(value) || 1.0;

    return `${speed.toFixed(2).replace(/\.00$/, '.0')}x`;
  }

  sync(value = null) {
    const speed = value === null
      ? this.getSpeed()
      : Number(value);

    if (!Number.isFinite(speed)) {
      return;
    }

    const formatted = this.formatSpeed(speed);

    if (this.badge) {
      this.badge.textContent = formatted;
    }

    const current = document.getElementById('fs-speed-current');

    if (current) {
      current.textContent = formatted;
    }

    if (this.slider) {
      this.slider.value = String(speed);
    }

    this.modal?.querySelectorAll('.fs-speed-preset')
      .forEach(button => {
        const preset = Number(button.dataset.speed);

        button.classList.toggle(
          'active',
          Math.abs(preset - speed) < 0.001
        );
      });
  }

  canOpen() {
    const fullscreen = document.getElementById('fullscreen-overlay');

    if (
      !fullscreen ||
      fullscreen.classList.contains('hidden') ||
      !fullscreen.classList.contains('active')
    ) {
      return false;
    }

    const surfaces = window.EntitySurfaceManager;

    if (
      surfaces &&
      typeof surfaces.isFullscreenTopSurface === 'function' &&
      !surfaces.isFullscreenTopSurface()
    ) {
      return false;
    }

    if (
      surfaces &&
      typeof surfaces.hasEntitiesAboveFullscreen === 'function' &&
      surfaces.hasEntitiesAboveFullscreen()
    ) {
      return false;
    }

    return true;
  }

  open() {
    if (!this.canOpen() || !this.modal) {
      return;
    }

    this.sync();

    this.modal.classList.remove('hidden');

    this.button?.classList.add('active');

    this.button?.setAttribute('aria-expanded', 'true');

    this.isOpen = true;
  }

  close() {
    if (!this.modal) {
      return;
    }

    this.modal.classList.add('hidden');

    this.button?.classList.remove('active');

    this.button?.setAttribute('aria-expanded', 'false');

    this.isOpen = false;
  }

  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  observeFullscreen() {
    const fullscreen = document.getElementById('fullscreen-overlay');

    if (!fullscreen) {
      return;
    }

    this.fullscreenObserver = new MutationObserver(() => {
      if (!this.canOpen()) {
        this.close();
      }
    });

    this.fullscreenObserver.observe(fullscreen, {
      attributes: true,
      attributeFilter: [
        'class'
      ]
    });
  }

  observeSurfaces() {
    const workspace = document.querySelector('.workspace');

    if (workspace) {
      this.surfaceObserver = new MutationObserver(() => {
        if (this.isOpen && !this.canOpen()) {
          this.close();
        }
      });

      this.surfaceObserver.observe(workspace, {
        attributes: true,
        attributeFilter: [
          'style'
        ]
      });
    }

    // Изменение состояния поверхностей также отражается классами body.
    const bodyObserver = new MutationObserver(() => {
      if (this.isOpen && !this.canOpen()) {
        this.close();
      }
    });

    bodyObserver.observe(document.body, {
      attributes: true,
      attributeFilter: [
        'class'
      ]
    });
  }

  observeSpeed() {
    const mainSlider = document.getElementById('ui-speed');

    if (mainSlider) {
      mainSlider.addEventListener('input', () => {
        this.sync(Number(mainSlider.value));
      });

      mainSlider.addEventListener('change', () => {
        this.sync(Number(mainSlider.value));
      });
    }

    // Основной регулятор меняет текстовый бейдж после установки скорости.
    // Наблюдение за ним синхронизирует Fullscreen без второго обработчика AudioEngine.
    const mainBadge = document.getElementById('btn-speed-text');

    if (mainBadge) {
      this.speedObserver = new MutationObserver(() => {
        this.sync();
      });

      this.speedObserver.observe(mainBadge, {
        childList: true,
        characterData: true,
        subtree: true
      });
    }
  }
}

window.FullscreenSpeed = new FullscreenSpeedManager();

document.addEventListener('DOMContentLoaded', () => {
  window.FullscreenSpeed.init();
});