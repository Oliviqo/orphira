/**
 * COSMIC PLAYER - 10-BAND EQUALIZER MANAGER
 * UI Контроллер: Кастомные фейдеры, Preamp слева, сброс двойным кликом, пресеты с мгновенной локализацией, Undo Reset
 */
class EqualizerManager {
  constructor() {
    this.bands = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
    this.bandLabels = ['32Hz', '64Hz', '125Hz', '250Hz', '500Hz', '1kHz', '2kHz', '4kHz', '8kHz', '16kHz'];
    this.presetTimer = null;
    this.gracePeriod = 350;
    // Раздельные снимки настроек перед сбросом для каждого пресета отдельно
    this.undoSnapshots = {};
    this.standardPresets = {
      flat: { name: 'Flat (Reset)', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      bass: { name: 'Bass Boost', gains: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0] },
      treble: { name: 'Treble Boost', gains: [0, 0, 0, 0, 0, 1, 3, 5, 6, 7] },
      rock: { name: 'Rock', gains: [5, 4, 3, 1, -1, 0, 2, 4, 5, 5] },
      pop: { name: 'Pop', gains: [-1, 1, 3, 4, 4, 3, 1, -1, -1, -1] },
      jazz: { name: 'Jazz', gains: [3, 2, 1, 2, -1, -1, 0, 1, 3, 4] },
      classical: { name: 'Classical', gains: [4, 3, 2, 2, -1, -1, 0, 2, 3, 4] },
      vocal: { name: 'Vocal Boost', gains: [-2, -1, 1, 3, 5, 4, 2, 0, -1, -2] }
    };
  }

  init() {
    this.ensureConfig();
    this.injectModalHTML();
    this.bindEscapeGuard();
    this.renderSliders();
    this.renderPresetsDropdown();
    this.bindEvents();
    this.syncQFactorUI();
    this.applyToEngine();
    this.syncToolbarState();
    const canvas = document.getElementById('eq-canvas');
    if (canvas && window.EQVisualizer) {
      window.EQVisualizer.init(canvas);
    }
  }

  ensureConfig() {
    if (!window.state.config) window.state.config = {};
    if (!window.state.config.eq) {
      window.state.config.eq = {
        preset: 'custom1',
        preamp: 0,
        qFactor: 1.4,
        bypass: false,
        gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        customPresets: {
          custom1: { name: 'Custom Preset 1', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
          custom2: { name: 'Custom Preset 2', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
          custom3: { name: 'Custom Preset 3', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }
        }
      };
    }

    if (window.state.config.eq.gainL === undefined) window.state.config.eq.gainL = 0;
    if (window.state.config.eq.gainR === undefined) window.state.config.eq.gainR = 0;
    if (window.state.config.eq.bypass === undefined) window.state.config.eq.bypass = false;
    if (window.state.config.eq.qFactor === undefined) window.state.config.eq.qFactor = 1.4;
    if (window.state.config.eq.resetLinkedLevels === undefined) {
      window.state.config.eq.resetLinkedLevels = true;
    }
    if (window.state.config.eq.bypassLinkedLevels === undefined) {
      window.state.config.eq.bypassLinkedLevels = false;
    }

    const eqConf = window.state.config.eq;

    // Миграция старых конфигураций: пользовательские слоты должны существовать,
    // но уже сохранённые значения и дополнительные пользовательские пресеты сохраняются.
    if (!eqConf.customPresets || typeof eqConf.customPresets !== 'object' || Array.isArray(eqConf.customPresets)) {
      eqConf.customPresets = {};
    }
    const defaultCustomPresets = {
      custom1: { name: 'Custom Preset 1', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      custom2: { name: 'Custom Preset 2', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      custom3: { name: 'Custom Preset 3', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }
    };
    Object.entries(defaultCustomPresets).forEach(([key, preset]) => {
      if (!eqConf.customPresets[key] || typeof eqConf.customPresets[key] !== 'object') {
        eqConf.customPresets[key] = { name: preset.name, gains: [...preset.gains] };
      } else if (!Array.isArray(eqConf.customPresets[key].gains) || eqConf.customPresets[key].gains.length !== 10) {
        eqConf.customPresets[key].gains = [...preset.gains];
      }
    });

    // Восстанавливаем коэффициенты выбранного пресета только при отсутствии/повреждении массива.
    if (!Array.isArray(eqConf.gains) || eqConf.gains.length !== 10) {
      if (eqConf.customPresets[eqConf.preset] && Array.isArray(eqConf.customPresets[eqConf.preset].gains)) {
        eqConf.gains = [...eqConf.customPresets[eqConf.preset].gains];
      } else if (this.standardPresets[eqConf.preset]) {
        eqConf.gains = [...this.standardPresets[eqConf.preset].gains];
      } else {
        eqConf.gains = [...defaultCustomPresets.custom1.gains];
        eqConf.preset = 'custom1';
      }
    }
    eqConf.gains = eqConf.gains.map(value => {
      const numeric = Number(value);
      return Number.isFinite(numeric) ? Math.max(-12, Math.min(12, numeric)) : 0;
    });
    if (!this.standardPresets[eqConf.preset] && !eqConf.customPresets[eqConf.preset]) {
      eqConf.preset = 'custom1';
      eqConf.customPresets.custom1.gains = [...eqConf.gains];
    }

    // Активный массив gains — источник истины при миграции старых конфигураций.
    // Синхронизируем выбранный пользовательский слот, чтобы при переключении
    // на другой пресет и обратно не восстановились устаревшие коэффициенты.
    if (eqConf.customPresets[eqConf.preset]) {
      eqConf.customPresets[eqConf.preset].gains = [...eqConf.gains];
    }
  }

  injectModalHTML() {
    if (document.getElementById('eq-modal')) return;
    const modalOverlay = document.createElement('div');
    modalOverlay.className = 'modal-overlay hidden';
    modalOverlay.id = 'eq-modal';
    const modeName = window.i18n?.t('eq_mode_graph') || 'АЧХ и RTA Спектр';
    const qLabel = window.i18n?.t('eq_q_label') || 'Ширина (Q):';
    const qWide = window.i18n?.t('eq_q_wide') || '0.7 Wide';
    const qNormal = window.i18n?.t('eq_q_normal') || '1.4 Normal';
    const qSharp = window.i18n?.t('eq_q_sharp') || '2.8 Sharp';
    const bypassText = window.i18n?.t('eq_bypass_active') || 'EQ: ACTIVE';
    const resetText = window.i18n?.t('eq_reset_all') || 'Reset All';

    modalOverlay.innerHTML = `
      <div class="modal-content glass-modal eq-modal-content">
        <div class="modal-header">
          <div class="eq-header-left">
            <span data-i18n="eq_title">Эквалайзер (10-полосный)</span>
            <div class="eq-peak-led" id="eq-peak-led" data-i18n-tooltip="eq_peak_tooltip">PEAK</div>
          </div>
          <button class="btn-icon" id="btn-close-eq" data-i18n-tooltip="btn_close">
            <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
          </button>
        </div>
        <div class="eq-canvas-wrapper">
          <canvas id="eq-canvas" class="eq-canvas"></canvas>
          <button class="eq-mode-btn" id="btn-eq-mode-switch" data-i18n-tooltip="eq_mode_switch_tooltip">
            <svg class="icon icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M4 12h16M4 6h16M4 18h16"/>
            </svg>
            <span id="eq-mode-name" data-i18n="eq_mode_graph">${modeName}</span>
          </button>
        </div>
        <div class="eq-mid-toolbar">
          <div class="custom-dropdown eq-custom-dropdown" id="eq-preset-dropdown">
            <div class="dropdown-selected" id="eq-preset-selected">
              <span id="eq-preset-label">Custom 1</span>
              <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M7 10l5 5 5-5z"/></svg>
            </div>
            <div class="dropdown-options eq-dropdown-options" id="eq-preset-options"></div>
          </div>
          <div class="eq-controls-right">
            <div class="eq-qfactor-box" data-i18n-tooltip="eq_q_tooltip">
              <span class="eq-q-label" data-i18n="eq_q_label">${qLabel}</span>
              <button class="eq-q-btn" data-q="0.7" data-i18n="eq_q_wide" data-i18n-tooltip="eq_q_wide_tooltip">${qWide}</button>
              <button class="eq-q-btn active" data-q="1.4" data-i18n="eq_q_normal" data-i18n-tooltip="eq_q_normal_tooltip">${qNormal}</button>
              <button class="eq-q-btn" data-q="2.8" data-i18n="eq_q_sharp" data-i18n-tooltip="eq_q_sharp_tooltip">${qSharp}</button>
            </div>
            <button class="custom-btn eq-bypass-btn" id="btn-eq-bypass" data-i18n="eq_bypass_active">${bypassText}</button>
            <button
              class="eq-reset-link-btn"
              id="btn-eq-bypass-link"
              type="button"
              data-i18n-tooltip="eq_bypass_unlinked_tooltip"
              aria-pressed="false"
            >
              <svg class="eq-reset-link-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <path d="M10 13a5 5 0 0 0 7.54.54l2-2a5 5 0 0 0-7.07-7.07l-1.15 1.15"/>
                <path d="M14 11a5 5 0 0 0-7.54-.54l-2 2a5 5 0 0 0 7.07 7.07l1.15-1.15"/>
              </svg>
            </button>
            <button class="custom-btn danger-btn" id="btn-eq-reset" data-i18n="eq_reset_all">${resetText}</button>
            <button
              class="eq-reset-link-btn"
              id="btn-eq-reset-link"
              type="button"
              data-i18n-tooltip="eq_reset_linked_tooltip"
              aria-pressed="true"
            >
              <svg class="eq-reset-link-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <path d="M10 13a5 5 0 0 0 7.54.54l2-2a5 5 0 0 0-7.07-7.07l-1.15 1.15"/>
                <path d="M14 11a5 5 0 0 0-7.54-.54l-2 2a5 5 0 0 0 7.07 7.07l1.15-1.15"/>
              </svg>
            </button>
          </div>
        </div>
        <div class="eq-console-body">
          <div class="eq-preamp-col">
            <span class="eq-db-badge" id="eq-preamp-badge">0dB</span>
            <input type="range" min="-12" max="12" step="0.1" value="0" class="eq-fader eq-preamp-fader" id="eq-preamp" data-i18n-tooltip="eq_preamp_fader_tooltip">
            <span class="eq-preamp-label">PREAMP</span>
          </div>
          <div class="eq-console-divider"></div>
          <div class="eq-bands-grid" id="eq-container"></div>
          <div class="eq-console-divider"></div>
          <div class="eq-master-col">
            <div class="eq-master-faders">
              <div class="eq-band-col">
                <span class="eq-db-badge" id="eq-badge-master-l">0dB</span>
                <input type="range" min="-12" max="6" step="0.1" value="0" class="eq-fader" id="eq-fader-l" data-i18n-tooltip="eq_channel_l_tooltip">
                <span class="eq-freq-label" data-i18n="eq_channel_l">L</span>
              </div>
              <div class="eq-band-col">
                <span class="eq-db-badge" id="eq-badge-master-r">0dB</span>
                <input type="range" min="-12" max="6" step="0.1" value="0" class="eq-fader" id="eq-fader-r" data-i18n-tooltip="eq_channel_r_tooltip">
                <span class="eq-freq-label" data-i18n="eq_channel_r">R</span>
              </div>
            </div>
            <span class="eq-preamp-label" data-i18n="eq_master_title">MASTER</span>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modalOverlay);
  }

  renderSliders() {
    const container = document.getElementById('eq-container');
    if (!container) return;
    container.innerHTML = '';
    const gains = window.state.config.eq.gains;
    this.bands.forEach((freq, idx) => {
      const val = gains[idx] !== undefined ? gains[idx] : 0;
      const col = document.createElement('div');
      col.className = 'eq-band-col';
      const numVal = Number(val) || 0;
      const badge = document.createElement('span');
      badge.className = 'eq-db-badge';
      badge.id = `eq-badge-${idx}`;
      badge.textContent = `${numVal > 0 ? '+' : ''}${numVal.toFixed(1)}dB`;
      const input = document.createElement('input');
      input.type = 'range';
      input.min = '-12';
      input.max = '12';
      input.step = '0.1';
      input.value = numVal;
      input.className = 'eq-fader';
      input.dataset.index = idx;
      input.setAttribute('data-i18n-tooltip', 'eq_band_fader_tooltip');
      const label = document.createElement('span');
      label.className = 'eq-freq-label';
      label.textContent = this.bandLabels[idx];
      input.addEventListener('input', (e) => {
        this.clearUndoSnapshot();
        this.updateBand(idx, parseFloat(e.target.value));
      });
      input.addEventListener('dblclick', () => {
        this.clearUndoSnapshot();
        input.value = 0;
        this.updateBand(idx, 0);
      });
      col.appendChild(badge);
      col.appendChild(input);
      col.appendChild(label);
      container.appendChild(col);
    });

    const preampInput = document.getElementById('eq-preamp');
    const preampBadge = document.getElementById('eq-preamp-badge');
    if (preampInput && preampBadge) {
      const pVal = Number(window.state.config.eq.preamp) || 0;
      preampInput.value = pVal;
      preampBadge.textContent = `${pVal > 0 ? '+' : ''}${pVal.toFixed(1)}dB`;
    }

    const gainL = Number(window.state.config.eq.gainL) || 0;
    const gainR = Number(window.state.config.eq.gainR) || 0;
    const faderL = document.getElementById('eq-fader-l');
    const faderR = document.getElementById('eq-fader-r');
    const badgeL = document.getElementById('eq-badge-master-l');
    const badgeR = document.getElementById('eq-badge-master-r');
    if (faderL && badgeL) {
      faderL.value = gainL;
      badgeL.textContent = `${gainL > 0 ? '+' : ''}${gainL.toFixed(1)}dB`;
    }
    if (faderR && badgeR) {
      faderR.value = gainR;
      badgeR.textContent = `${gainR > 0 ? '+' : ''}${gainR.toFixed(1)}dB`;
    }
  }

  renderPresetsDropdown() {
    const optionsContainer = document.getElementById('eq-preset-options');
    const labelSpan = document.getElementById('eq-preset-label');
    if (!optionsContainer || !labelSpan) return;
    const eqConf = window.state.config.eq;
    optionsContainer.innerHTML = '';

    const head1 = document.createElement('div');
    head1.className = 'eq-dropdown-header';
    head1.setAttribute('data-i18n', 'eq_custom_header');
    head1.textContent = window.i18n?.t('eq_custom_header') || 'ПОЛЬЗОВАТЕЛЬСКИЕ';
    optionsContainer.appendChild(head1);

    Object.keys(eqConf.customPresets).forEach(key => {
      const item = document.createElement('div');
      item.className = `dropdown-option ${eqConf.preset === key ? 'active' : ''}`;
      const presetKey = `eq_preset_${key}`;
      item.setAttribute('data-i18n', presetKey);
      item.textContent = window.i18n?.t(presetKey) || eqConf.customPresets[key].name;
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selectPreset(key);
        optionsContainer.classList.remove('show');
      });
      optionsContainer.appendChild(item);
    });

    const head2 = document.createElement('div');
    head2.className = 'eq-dropdown-header';
    head2.setAttribute('data-i18n', 'eq_presets_header');
    head2.textContent = window.i18n?.t('eq_presets_header') || 'ГОТОВЫЕ ПРЕСЕТЫ';
    optionsContainer.appendChild(head2);

    Object.keys(this.standardPresets).forEach(key => {
      const item = document.createElement('div');
      item.className = `dropdown-option ${eqConf.preset === key ? 'active' : ''}`;
      const presetKey = `eq_preset_${key}`;
      item.setAttribute('data-i18n', presetKey);
      item.textContent = window.i18n?.t(presetKey) || this.standardPresets[key].name;
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selectPreset(key);
        optionsContainer.classList.remove('show');
      });
      optionsContainer.appendChild(item);
    });

    const pluginPresets =
      window.PluginRuntime?.eqPresets
        ? [...window.PluginRuntime.eqPresets.values()]
        : [];

    if (pluginPresets.length > 0) {
      const pluginHeader = document.createElement('div');
      pluginHeader.className = 'eq-dropdown-header';
      pluginHeader.textContent = window.i18n?.t('eq_plugin_presets') || 'PLUGIN PRESETS';
      optionsContainer.appendChild(pluginHeader);

      pluginPresets.forEach(preset => {
        const item = document.createElement('div');
        item.className = 'dropdown-option';
        item.textContent = preset.name;
        item.addEventListener('click', e => {
          e.stopPropagation();
          window.OrphiraPluginApi?._applyEqPreset(preset.gains);
          optionsContainer.classList.remove('show');
        });
        optionsContainer.appendChild(item);
      });
    }

    const activePresetKey = `eq_preset_${eqConf.preset}`;
    labelSpan.setAttribute('data-i18n', activePresetKey);
    labelSpan.textContent =
      window.i18n?.t(activePresetKey) ||
      eqConf.customPresets[eqConf.preset]?.name ||
      this.standardPresets[eqConf.preset]?.name ||
      'Custom 1';
  }

  bindEscapeGuard() {
    if (this.escapeGuardBound) return;
    this.escapeGuardBound = true;
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape') return;
        const eqModal = document.getElementById('eq-modal');
        if (!eqModal || eqModal.classList.contains('hidden')) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        eqModal.classList.add('hidden');
      },
      true
    );
  }

  bindEvents() {
    const dropdown = document.getElementById('eq-preset-dropdown');
    const selected = document.getElementById('eq-preset-selected');
    const options = document.getElementById('eq-preset-options');
    if (dropdown && selected && options) {
      const hideOptions = () => {
        options.classList.remove('show');
        if (this.presetTimer) {
          clearTimeout(this.presetTimer);
          this.presetTimer = null;
        }
      };
      const startCloseTimer = () => {
        if (this.presetTimer) clearTimeout(this.presetTimer);
        this.presetTimer = setTimeout(() => hideOptions(), this.gracePeriod);
      };

      selected.addEventListener('click', (e) => {
        e.stopPropagation();
        options.classList.toggle('show');
      });

      dropdown.addEventListener('mouseleave', () => {
        if (options.classList.contains('show')) startCloseTimer();
      });

      dropdown.addEventListener('mouseenter', () => {
        if (this.presetTimer) {
          clearTimeout(this.presetTimer);
          this.presetTimer = null;
        }
      });

      document.addEventListener('click', (e) => {
        if (!dropdown.contains(e.target)) hideOptions();
      });
    }

    const btnMode = document.getElementById('btn-eq-mode-switch');
    const modeNameEl = document.getElementById('eq-mode-name');
    if (btnMode && window.EQVisualizer) {
      btnMode.addEventListener('click', () => {
        const res = window.EQVisualizer.nextMode();
        if (modeNameEl) {
          const modeKey = res.mode === 0 ? 'eq_mode_graph' : 'eq_mode_rta';
          modeNameEl.setAttribute('data-i18n', modeKey);
          modeNameEl.textContent = window.i18n?.t(modeKey) || res.name;
        }
      });
    }

    const preampInput = document.getElementById('eq-preamp');
    if (preampInput) {
      preampInput.addEventListener('input', (e) => {
        this.clearUndoSnapshots();
        const val = parseFloat(e.target.value) || 0;
        window.state.config.eq.preamp = val;
        const badge = document.getElementById('eq-preamp-badge');
        if (badge) badge.textContent = `${val > 0 ? '+' : ''}${val.toFixed(1)}dB`;
        this.applyToEngine();
        this.saveConfig();
      });
      preampInput.addEventListener('dblclick', () => {
        this.clearUndoSnapshots();
        preampInput.value = 0;
        window.state.config.eq.preamp = 0;
        const badge = document.getElementById('eq-preamp-badge');
        if (badge) badge.textContent = '0.0dB';
        this.applyToEngine();
        this.saveConfig();
      });
    }

    const faderL = document.getElementById('eq-fader-l');
    const faderR = document.getElementById('eq-fader-r');
    if (faderL) {
      faderL.addEventListener('input', (e) => {
        this.clearUndoSnapshots();
        const val = parseFloat(e.target.value) || 0;
        window.state.config.eq.gainL = val;
        const badgeL = document.getElementById('eq-badge-master-l');
        if (badgeL) badgeL.textContent = `${val > 0 ? '+' : ''}${val.toFixed(1)}dB`;
        this.applyToEngine();
        this.saveConfig();
      });
      faderL.addEventListener('dblclick', () => {
        this.clearUndoSnapshots();
        faderL.value = 0;
        window.state.config.eq.gainL = 0;
        const badgeL = document.getElementById('eq-badge-master-l');
        if (badgeL) badgeL.textContent = '0.0dB';
        this.applyToEngine();
        this.saveConfig();
      });
    }

    if (faderR) {
      faderR.addEventListener('input', (e) => {
        this.clearUndoSnapshots();
        const val = parseFloat(e.target.value) || 0;
        window.state.config.eq.gainR = val;
        const badgeR = document.getElementById('eq-badge-master-r');
        if (badgeR) badgeR.textContent = `${val > 0 ? '+' : ''}${val.toFixed(1)}dB`;
        this.applyToEngine();
        this.saveConfig();
      });
      faderR.addEventListener('dblclick', () => {
        this.clearUndoSnapshots();
        faderR.value = 0;
        window.state.config.eq.gainR = 0;
        const badgeR = document.getElementById('eq-badge-master-r');
        if (badgeR) badgeR.textContent = '0.0dB';
        this.applyToEngine();
        this.saveConfig();
      });
    }

    document.querySelectorAll('.eq-q-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.eq-q-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const qVal = parseFloat(btn.dataset.q);
        window.state.config.eq.qFactor = qVal;
        if (window.AudioEngine && window.AudioEngine.filters) {
          window.AudioEngine.filters.forEach(filter => {
            if (filter.Q) filter.Q.value = qVal;
          });
        }
        this.syncToolbarState();
        this.saveConfig();
      });
    });

    const btnBypass = document.getElementById('btn-eq-bypass');
    if (btnBypass) {
      this._updateBypassUI(btnBypass);
      btnBypass.addEventListener('click', () => {
        window.state.config.eq.bypass = !window.state.config.eq.bypass;
        this._updateBypassUI(btnBypass);
        this.applyToEngine();
        this.saveConfig();
      });
    }

    const btnBypassLink = document.getElementById('btn-eq-bypass-link');
    if (btnBypassLink) {
      this._updateBypassLinkUI(btnBypassLink);
      btnBypassLink.addEventListener('click', () => {
        window.state.config.eq.bypassLinkedLevels = !window.state.config.eq.bypassLinkedLevels;
        this._updateBypassLinkUI(btnBypassLink);
        this.applyToEngine();
        this.saveConfig();
      });
    }

    const btnReset = document.getElementById('btn-eq-reset');
    if (btnReset) {
      btnReset.addEventListener('click', () => this.resetAll());
    }

    const btnResetLink = document.getElementById('btn-eq-reset-link');
    if (btnResetLink) {
      this._updateResetLinkUI(btnResetLink);
      btnResetLink.addEventListener('click', () => {
        window.state.config.eq.resetLinkedLevels = !window.state.config.eq.resetLinkedLevels;
        this._updateResetLinkUI(btnResetLink);
        this.saveConfig();
      });
    }

    document.getElementById('btn-eq-toggle')?.addEventListener('click', () => {
      const eqModal = document.getElementById('eq-modal');
      if (eqModal) eqModal.classList.remove('hidden');
    });

    document.getElementById('btn-close-eq')?.addEventListener('click', () => {
      document.getElementById('eq-modal')?.classList.add('hidden');
    });
  }

  syncQFactorUI() {
    const eqConf = window.state?.config?.eq;
    if (!eqConf) return;
    const savedQ = Number(eqConf.qFactor);
    const qFactor = [0.7, 1.4, 2.8].includes(savedQ) ? savedQ : 1.4;
    eqConf.qFactor = qFactor;
    document.querySelectorAll('.eq-q-btn').forEach(btn => {
      const buttonQ = Number(btn.dataset.q);
      btn.classList.toggle('active', buttonQ === qFactor);
    });
    if (window.AudioEngine?.filters) {
      window.AudioEngine.filters.forEach(filter => {
        if (filter.Q) {
          filter.Q.value = qFactor;
        }
      });
    }
  }

  _updateResetLinkUI(btn) {
    const isLinked = window.state.config.eq.resetLinkedLevels !== false;
    btn.classList.toggle('active', isLinked);
    btn.setAttribute('aria-pressed', String(isLinked));
    const tooltipKey = isLinked ? 'eq_reset_linked_tooltip' : 'eq_reset_unlinked_tooltip';
    btn.setAttribute('data-i18n-tooltip', tooltipKey);
    if (window.Tooltip) window.Tooltip.hide?.();
  }

  _updateBypassLinkUI(btn) {
    const isLinked = window.state.config.eq.bypassLinkedLevels === true;
    btn.classList.toggle('active', isLinked);
    btn.setAttribute('aria-pressed', String(isLinked));
    const tooltipKey = isLinked ? 'eq_bypass_linked_tooltip' : 'eq_bypass_unlinked_tooltip';
    btn.setAttribute('data-i18n-tooltip', tooltipKey);
    if (window.Tooltip) window.Tooltip.hide?.();
  }

  _updateBypassUI(btn) {
    const isBypass = window.state.config.eq.bypass;
    const key = isBypass ? 'eq_bypass_bypassed' : 'eq_bypass_active';
    btn.setAttribute('data-i18n', key);
    btn.textContent = window.i18n?.t(key) || (isBypass ? 'EQ: BYPASSED' : 'EQ: ACTIVE');
    btn.classList.toggle('active-bypass', isBypass);
  }

  clearUndoSnapshot(presetKey = null) {
    const targetKey = presetKey || window.state.config?.eq?.preset;
    if (targetKey && this.undoSnapshots[targetKey]) {
      delete this.undoSnapshots[targetKey];
    }
    this.syncResetButtonUI();
  }

  // Preamp and L/R trim are shared between presets, so changing them invalidates
  // every reset snapshot that contains their previous values.
  clearUndoSnapshots() {
    this.undoSnapshots = {};
    this.syncResetButtonUI();
  }

  syncResetButtonUI() {
    const btnReset = document.getElementById('btn-eq-reset');
    if (!btnReset) return;
    const currentPreset = window.state.config?.eq?.preset;
    const hasUndo = Boolean(currentPreset && this.undoSnapshots[currentPreset]);
    if (hasUndo) {
      btnReset.setAttribute('data-i18n', 'eq_undo_reset');
      btnReset.textContent = window.i18n?.t('eq_undo_reset') || 'Undo Reset';
      btnReset.style.backgroundColor = 'rgba(129, 140, 248, 0.2)';
      btnReset.style.borderColor = 'var(--accent-pink)';
    } else {
      btnReset.setAttribute('data-i18n', 'eq_reset_all');
      btnReset.textContent = window.i18n?.t('eq_reset_all') || 'Reset All';
      btnReset.style.backgroundColor = '';
      btnReset.style.borderColor = '';
    }
  }

  updateBand(index, gainVal) {
    const eqConf = window.state.config.eq;
    const previousPreset = eqConf.preset;
    this.clearUndoSnapshot(previousPreset);

    const parsedGain = Number(gainVal);
    const numGain = Number.isFinite(parsedGain) ? Math.max(-12, Math.min(12, parsedGain)) : 0;
    if (!Number.isInteger(index) || index < 0 || index >= this.bands.length) return;
    eqConf.gains[index] = numGain;

    // Изменение заводского пресета создаёт отдельную пользовательскую копию.
    // Слоты Custom 1–3 и оригинальный заводской пресет не перезаписываются.
    if (this.standardPresets[previousPreset]) {
      const baseKey = `modified_${previousPreset}`;
      let modifiedKey = baseKey;
      let suffix = 2;
      while (eqConf.customPresets[modifiedKey]
        && eqConf.customPresets[modifiedKey].sourcePreset !== previousPreset) {
        modifiedKey = `${baseKey}_${suffix++}`;
      }
      if (!eqConf.customPresets[modifiedKey]) {
        eqConf.customPresets[modifiedKey] = {
          name: `${this.standardPresets[previousPreset].name} (Custom)`,
          gains: [...eqConf.gains],
          sourcePreset: previousPreset
        };
      }
      eqConf.preset = modifiedKey;
    }

    if (eqConf.customPresets[eqConf.preset]) {
      eqConf.customPresets[eqConf.preset].gains = [...eqConf.gains];
    }

    const badge = document.getElementById(`eq-badge-${index}`);
    if (badge) badge.textContent = `${numGain > 0 ? '+' : ''}${numGain.toFixed(1)}dB`;
    this.renderPresetsDropdown();
    this.syncResetButtonUI();
    this.applyToEngine();
    this.saveConfig();
  }

  selectPreset(key) {
    const eqConf = window.state.config.eq;
    let targetGains;
    if (eqConf.customPresets[key] && Array.isArray(eqConf.customPresets[key].gains)) {
      targetGains = [...eqConf.customPresets[key].gains];
    } else if (this.standardPresets[key]) {
      targetGains = [...this.standardPresets[key].gains];
    } else {
      return;
    }
    eqConf.preset = key;
    eqConf.gains = targetGains.map(value => {
      const numeric = Number(value);
      return Number.isFinite(numeric) ? Math.max(-12, Math.min(12, numeric)) : 0;
    });

    this.renderSliders();
    this.renderPresetsDropdown();
    this.syncResetButtonUI();
    this.applyToEngine();
    this.saveConfig();
  }

  resetAll() {
    const eqConf = window.state.config.eq;
    const resetLinkedLevels = eqConf.resetLinkedLevels !== false;
    const currentPreset = eqConf.preset;

    if (!this.undoSnapshots[currentPreset]) {
      // Сохраняем изолированный снимок для конкретно выбранного пресета
      this.undoSnapshots[currentPreset] = {
        gains: [...eqConf.gains],
        preamp: Number(eqConf.preamp) || 0,
        gainL: Number(eqConf.gainL) || 0,
        gainR: Number(eqConf.gainR) || 0,
        resetLinkedLevels
      };
      eqConf.gains = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      eqConf.preamp = 0;
      if (resetLinkedLevels) {
        eqConf.gainL = 0;
        eqConf.gainR = 0;
      }
      if (eqConf.customPresets[currentPreset]) {
        eqConf.customPresets[currentPreset].gains = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      }
    } else {
      // Восстанавливаем сохраненные параметры именно этого пресета
      const snapshot = this.undoSnapshots[currentPreset];
      eqConf.gains = [...snapshot.gains];
      eqConf.preamp = Number(snapshot.preamp) || 0;
      if (snapshot.resetLinkedLevels) {
        eqConf.gainL = Number(snapshot.gainL) || 0;
        eqConf.gainR = Number(snapshot.gainR) || 0;
      }
      if (eqConf.customPresets[currentPreset]) {
        eqConf.customPresets[currentPreset].gains = [...eqConf.gains];
      }
      delete this.undoSnapshots[currentPreset];
    }

    this.renderSliders();
    this.renderPresetsDropdown();
    this.syncResetButtonUI();
    this.applyToEngine();
    this.saveConfig();
  }

  applyToEngine() {
    const eqConf = window.state.config?.eq;
    if (!eqConf) return;
    const isBypass = Boolean(eqConf.bypass);
    const gains = isBypass ? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] : (eqConf.gains || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const preamp = isBypass ? 0 : (eqConf.preamp || 0);
    const bypassLinked = eqConf.bypassLinkedLevels === true;
    const gainL = (isBypass && bypassLinked) ? 0 : (eqConf.gainL || 0);
    const gainR = (isBypass && bypassLinked) ? 0 : (eqConf.gainR || 0);

    if (window.AudioEngine) {
      if (typeof window.AudioEngine.applyEqGains === 'function') {
        window.AudioEngine.applyEqGains(gains);
      }
      if (typeof window.AudioEngine.setEqPreamp === 'function') {
        window.AudioEngine.setEqPreamp(preamp);
      }
      if (typeof window.AudioEngine.setChannelGains === 'function') {
        window.AudioEngine.setChannelGains(gainL, gainR);
      }
    }
    this.syncToolbarState();
  }

  hasModifiedSettings() {
    const eqConf = window.state?.config?.eq;
    if (!eqConf) return false;
    const epsilon = 0.0001;
    const gains = Array.isArray(eqConf.gains) ? eqConf.gains : [];
    const hasBandChange = gains.some(value => Math.abs(Number(value) || 0) > epsilon);
    const hasPreampChange = Math.abs(Number(eqConf.preamp) || 0) > epsilon;
    const hasChannelChange =
      Math.abs(Number(eqConf.gainL) || 0) > epsilon ||
      Math.abs(Number(eqConf.gainR) || 0) > epsilon;
    const hasQChange = Math.abs((Number(eqConf.qFactor) || 1.4) - 1.4) > epsilon;
    // The toolbar indicator reflects audible processing only. Band gains and
    // preamp are bypassed with the EQ; independent L/R gains remain audible
    // unless the user's linked-level bypass option explicitly disables them.
    const audibleBandProcessing = !eqConf.bypass && (hasBandChange || hasPreampChange || (hasQChange && hasBandChange));
    const audibleChannelProcessing = !(eqConf.bypass && eqConf.bypassLinkedLevels === true) && hasChannelChange;
    return Boolean(audibleBandProcessing || audibleChannelProcessing);
  }

  syncToolbarState() {
    const modified = this.hasModifiedSettings();
    ['btn-eq-toggle', 'fs-btn-eq'].forEach(id => {
      const button = document.getElementById(id);
      if (!button) return;
      button.classList.toggle('eq-modified', modified);
      button.setAttribute('data-eq-modified', String(modified));
      const labelKey = modified ? 'btn_eq_modified' : 'btn_eq';
      button.setAttribute('data-i18n-tooltip', labelKey);
      button.setAttribute('aria-label', window.i18n?.t(labelKey) || (modified ? 'Equalizer settings changed' : 'Equalizer'));
    });
    return modified;
  }

  saveConfig() {
    window.api.db.saveConfig(window.state.config);
  }
}

window.Equalizer = new EqualizerManager();