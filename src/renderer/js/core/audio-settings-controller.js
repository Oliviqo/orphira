/**
 * ORPHIRA - AUDIO SETTINGS CONTROLLER
 *
 * Центральная система управления аудиопараметрами.
 *
 * Каждый параметр имеет собственное описание, диапазон,
 * способ чтения, сохранения и применения к AudioEngine.
 *
 * Новые аудиофункции добавляются через registerControl().
 */
class AudioSettingsController {
  constructor() {
    this.controls = new Map();
    this.listeners = new Set();

    this.saveTimer = null;
    this.initialized = false;

    this._registerDefaults();
  }

  _registerDefaults() {
    this.registerControl({
      id: 'speed',
      min: 0.2,
      max: 2,
      step: 0.05,
      defaultValue: 1,

      read: config =>
        config.lastState?.playbackRate ?? 1,

      write: (config, value) => {
        config.lastState ||= {};
        config.lastState.playbackRate = value;
      },

      apply: value => {
        window.AudioEngine?.setPlaybackRate(value);
      }
    });

    this.registerControl({
      id: 'amplification',
      min: -12,
      max: 12,
      step: 0.5,
      defaultValue: 0,

      read: config =>
        config.audioAmplificationDb ?? 0,

      write: (config, value) => {
        config.audioAmplificationDb = value;
      },

      apply: value => {
        window.AudioEngine?.setAmplification(value);
      }
    });

    this.registerControl({
      id: 'crossfade',
      min: 0,
      max: 8,
      step: 1,
      defaultValue: 2,

      read: config =>
        config.crossfadeDuration ?? 2,

      write: (config, value) => {
        config.crossfadeDuration = value;
        config.crossfadeEnabled = value > 0;
      },

      apply: () => {
        // Существующий AudioEngine читает настройку при смене трека.
      }
    });

    this.registerControl({
      id: 'pitchShift',
      min: -12,
      max: 12,
      step: 1,
      defaultValue: 0,
      read: config => config.lastState?.pitchShift ?? 0,
      write: (config, value) => {
        config.lastState ||= {};
        config.lastState.pitchShift = value;
      },
      apply: value => window.AudioEngine?.setPitchShift?.(value)
    });

    this.registerControl({
      id: 'preservePitch',
      min: 0,
      max: 1,
      step: 1,
      defaultValue: 1,

      read: config =>
        config.audioPreservePitch === false ? 0 : 1,

      write: (config, value) => {
        config.audioPreservePitch = value === 1;
      },

      apply: value => {
        const engine = window.AudioEngine;

        if (!engine) {
          return;
        }

        if (typeof engine.setPitchPreservation === 'function') {
          engine.setPitchPreservation(value === 1);
          return;
        }

        // Совместимость с AudioEngine без отдельного метода Pitch Preservation.
        const enabled = value === 1;

        engine.preservePitch = enabled;

        [engine.playerA?.audio, engine.playerB?.audio].forEach(audio => {
          if (!audio) {
            return;
          }

          audio.preservesPitch = enabled;
          audio.webkitPreservesPitch = enabled;
        });
      }
    });
  }

  registerControl(definition) {
    if (
      !definition?.id ||
      typeof definition.read !== 'function' ||
      typeof definition.write !== 'function'
    ) {
      throw new Error('[AudioSettings] Invalid control definition');
    }

    if (this.controls.has(definition.id)) {
      throw new Error(
        `[AudioSettings] Duplicate control: ${definition.id}`
      );
    }

    this.controls.set(definition.id, definition);

    if (this.initialized) {
      this.apply(definition.id);
    }
  }

  getConfig() {
    return window.state?.config || null;
  }

  normalize(id, value) {
    const control = this.controls.get(id);
    const number = Number(value);

    if (!control || !Number.isFinite(number)) {
      return null;
    }

    const clamped = Math.max(
      control.min,
      Math.min(control.max, number)
    );

    const precision =
      String(control.step).split('.')[1]?.length || 0;

    return Number(clamped.toFixed(precision));
  }

  get(id) {
    const control = this.controls.get(id);

    if (!control) {
      return null;
    }

    const config = this.getConfig();

    if (!config) {
      return control.defaultValue;
    }

    return this.normalize(id, control.read(config))
      ?? control.defaultValue;
  }

  set(id, value, options = {}) {
    const control = this.controls.get(id);
    const config = this.getConfig();

    if (!control || !config) {
      return false;
    }

    const normalized = this.normalize(id, value);

    if (normalized === null) {
      return false;
    }

    const previous = this.get(id);

    control.write(config, normalized);

    if (typeof control.apply === 'function') {
      control.apply(normalized);
    }

    this.notify(id, normalized);

    if (previous !== normalized && options.save !== false) {
      this.scheduleSave();
    }

    return true;
  }

  apply(id) {
    const control = this.controls.get(id);

    if (!control) {
      return;
    }

    const value = this.get(id);

    control.apply?.(value);

    this.notify(id, value);
  }

  applyAll() {
    for (const id of this.controls.keys()) {
      this.apply(id);
    }
  }

  subscribe(callback) {
    if (typeof callback !== 'function') {
      return () => {};
    }

    this.listeners.add(callback);

    return () => this.listeners.delete(callback);
  }

  notify(id, value) {
    for (const callback of this.listeners) {
      try {
        callback(id, value);
      } catch (error) {
        console.warn('[AudioSettings] Listener error:', error);
      }
    }

    document.dispatchEvent(
      new CustomEvent('orphira:audio-setting-changed', {
        detail: { id, value }
      })
    );
  }

  syncExternal(id) {
    if (!this.controls.has(id)) {
      return;
    }

    this.notify(id, this.get(id));
  }

  scheduleSave() {
    clearTimeout(this.saveTimer);

    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;

      const config = this.getConfig();

      if (config) {
        window.api?.db?.saveConfig(config);
      }
    }, 150);
  }

  init() {
    if (this.initialized) {
      return;
    }

    this.initialized = true;
    this.applyAll();
  }
}

window.AudioSettingsController = new AudioSettingsController();