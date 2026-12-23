/**
 * COSMIC PLAYER - WEB AUDIO API ENGINE
 * Двухканальный звуковой движок с эквалайзером, Crossfade и анализатором спектра
 */

class CosmicAudioEngine {
  constructor() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.audioContext = new AudioCtx();
    this.crossfadeTimer = null;
    this._loadRequestId = 0;
    this._crossfadePending = false;

    // Двойная нода для бесшовного кроссфейда между треками (Player A и Player B)
    this.playerA = {
      audio: new Audio(),
      gain: this.audioContext.createGain(),
      key: 'A'
    };
    this.playerB = {
      audio: new Audio(),
      gain: this.audioContext.createGain(),
      key: 'B'
    };

    this.playerA.audio.crossOrigin = "anonymous";
    this.playerB.audio.crossOrigin = "anonymous";

    this.sourceA = this.audioContext.createMediaElementSource(this.playerA.audio);
    this.sourceB = this.audioContext.createMediaElementSource(this.playerB.audio);
    this.currentPlaybackRate = 1.0;
    this.pitchShiftSemitones = 0;
    this.preservePitch = true;
    this.pitchShifterNode = null;
    this.pitchShifterAvailable = false;
    this.pitchShifterStatus = 'pending';

    this.sourceA.connect(this.playerA.gain);
    this.sourceB.connect(this.playerB.gain);

    this.activeKey = 'A'; // Активный плеер в текущий момент

 // Отдельный узел предварительного усиления эквалайзера (Preamp Gain Stage)
 this.eqPreampGain = this.audioContext.createGain();
 this.eqPreampGain.gain.value = 1;

 // Стереоанализаторы исходного сигнала ПОСЛЕ crossfade, но ДО EQ и усиления.
 // Они отделяют перегрузку, созданную приложением, от уже громкого мастеринга.
 this.inputSplitter = this.audioContext.createChannelSplitter(2);
 this.inputMerger = this.audioContext.createChannelMerger(2);
 this.inputAnalyserL = this.audioContext.createAnalyser();
 this.inputAnalyserR = this.audioContext.createAnalyser();
 this.inputAnalyserL.fftSize = 2048;
 this.inputAnalyserR.fftSize = 2048;
 this.playerA.gain.connect(this.inputSplitter);
 this.playerB.gain.connect(this.inputSplitter);
 this.inputSplitter.connect(this.inputAnalyserL, 0);
 this.inputSplitter.connect(this.inputAnalyserR, 1);
 this.inputAnalyserL.connect(this.inputMerger, 0, 0);
 this.inputAnalyserR.connect(this.inputMerger, 0, 1);
 this.inputMerger.connect(this.eqPreampGain);

 // A silent, latency-matched reference branch lets the clip detector compare
 // the same source frames with the final output. The pitch worklet adds one
 // FFT window of latency (2048 samples); this branch mirrors it without
 // delaying or altering the audible signal.
 this.clipReferenceDelay = this.audioContext.createDelay(1);
 this.clipReferenceDelay.delayTime.value = 0;
 this.clipReferenceSplitter = this.audioContext.createChannelSplitter(2);
 this.clipReferenceAnalyserL = this.audioContext.createAnalyser();
 this.clipReferenceAnalyserR = this.audioContext.createAnalyser();
 this.clipReferenceAnalyserL.fftSize = 2048;
 this.clipReferenceAnalyserR.fftSize = 2048;
 this.clipReferenceSink = this.audioContext.createGain();
 this.clipReferenceSink.gain.value = 0;
 this.inputMerger.connect(this.clipReferenceDelay);
 this.clipReferenceDelay.connect(this.clipReferenceSplitter);
 this.clipReferenceSplitter.connect(this.clipReferenceAnalyserL, 0);
 this.clipReferenceSplitter.connect(this.clipReferenceAnalyserR, 1);
 this.clipReferenceAnalyserL.connect(this.clipReferenceSink);
 this.clipReferenceAnalyserR.connect(this.clipReferenceSink);
 this.clipReferenceSink.connect(this.audioContext.destination);

 // 10-полосный эквалайзер (BiquadFilterNode)
 this.eqBands = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
 this.filters = [];
 let prevNode = this.eqPreampGain;
 this.eqBands.forEach((freq, index) => {
 const filter = this.audioContext.createBiquadFilter();
 filter.type = 'peaking';
 filter.frequency.value = freq;
 filter.Q.value = 1.4;
 filter.gain.value = 0;
 prevNode.connect(filter);
 prevNode = filter;
 this.filters.push(filter);
 });

 // Стерео сплиттер и независимый гейн L/R каналов
 this.splitter = this.audioContext.createChannelSplitter(2);
 this.merger = this.audioContext.createChannelMerger(2);
 this.gainL = this.audioContext.createGain();
 this.gainR = this.audioContext.createGain();
 this.analyserL = this.audioContext.createAnalyser();
 this.analyserR = this.audioContext.createAnalyser();
 // Увеличенное разрешение FFT до 2048 для точного отображения низких частот (32–125 Гц)
 this.analyserL.fftSize = 2048;
 this.analyserR.fftSize = 2048;
 // The EQ output is routed through an AudioWorklet pitch shifter before stereo split.
 // Playback waits for pitchShifterReady so no track starts on a bypass path.
 this.eqOutputNode = prevNode;
 this.pitchShifterReady = this._initializePitchShifter();
 this.splitter.connect(this.gainL, 0);
 this.splitter.connect(this.gainR, 1);
 this.gainL.connect(this.analyserL);
 this.gainR.connect(this.analyserR);
 this.analyserL.connect(this.merger, 0, 0);
 this.analyserR.connect(this.merger, 0, 1);

 // Независимое усиление Audio Control Center (до +12 дБ)
 this.amplificationGain = this.audioContext.createGain();
 this.amplificationGain.gain.value = 1;

 // Анализатор мастер-спектра и детекции клиппинга
 // Подключен ПОСЛЕ дополнительного усиления и ДО Master Gain, что обеспечивает честный контроль перегруза
 this.analyser = this.audioContext.createAnalyser();
 this.analyser.fftSize = 2048;
 this.analyser.smoothingTimeConstant = 0.7;
 this.analyser.minDecibels = -85;
 this.analyser.maxDecibels = -10;

 // Мастер-громкость
 this.masterGain = this.audioContext.createGain();

 // Спектральный анализатор оставлен перед Master Gain, чтобы визуализация
 // спектра не зависела от положения общей громкости.
 this.merger.connect(this.amplificationGain);
 this.amplificationGain.connect(this.analyser);
 this.analyser.connect(this.masterGain);

 // Финальные анализаторы стоят ПОСЛЕ Master Gain и непосредственно перед выходом.
 // PEAK/RMS поэтому учитывают EQ, L/R Gain, Amplification и Master Volume.
 this.outputSplitter = this.audioContext.createChannelSplitter(2);
 this.outputMerger = this.audioContext.createChannelMerger(2);
 this.outputAnalyserL = this.audioContext.createAnalyser();
 this.outputAnalyserR = this.audioContext.createAnalyser();
 this.outputAnalyserL.fftSize = 2048;
 this.outputAnalyserR.fftSize = 2048;
 this.masterGain.connect(this.outputSplitter);
 this.outputSplitter.connect(this.outputAnalyserL, 0);
 this.outputSplitter.connect(this.outputAnalyserR, 1);
 this.outputAnalyserL.connect(this.outputMerger, 0, 0);
 this.outputAnalyserR.connect(this.outputMerger, 0, 1);
 this.outputMerger.connect(this.audioContext.destination);

 // 4x windowed-sinc oversampling для оценки межсэмпловых пиков.
 // Это оценка True Peak, а не сертифицированный измеритель ITU-R BS.1770.
 this._initTruePeakInterpolator();
 this._lastClippingCheckAt = 0;
 this._lastClippingState = false;
 this._lastClipMetrics = null;

    this.playerA.gain.gain.value = 1;
    this.playerB.gain.gain.value = 0;
    this.isPlaying = false;

    [this.playerA.audio, this.playerB.audio].forEach(audioEl => {
      ['loadedmetadata', 'canplay', 'playing'].forEach(eventName => {
        audioEl.addEventListener(eventName, () => this._applyPlaybackSettings(audioEl));
      });
    });

    this._bindPlayerEvents(this.playerA.audio);
    this._bindPlayerEvents(this.playerB.audio);
  }

  async _initializePitchShifter() {
    try {
      if (!this.audioContext.audioWorklet || typeof AudioWorkletNode !== 'function') {
        throw new Error('AudioWorklet is not supported by this runtime.');
      }
      const moduleUrl = new URL('./js/core/pitch-shifter-worklet.js', document.baseURI).href;
      await this.audioContext.audioWorklet.addModule(moduleUrl);
      const node = new AudioWorkletNode(this.audioContext, 'orphira-pitch-shifter', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'explicit',
        channelInterpretation: 'speakers'
      });
      const pitchParam = node.parameters.get('semitones');
      if (pitchParam) pitchParam.value = this.pitchShiftSemitones;
      this.eqOutputNode.connect(node);
      node.connect(this.splitter);
      this.pitchShifterNode = node;
      if (this.clipReferenceDelay) {
        this.clipReferenceDelay.delayTime.setValueAtTime(
          2048 / this.audioContext.sampleRate,
          this.audioContext.currentTime
        );
      }
      this.pitchShifterAvailable = true;
      this.pitchShifterStatus = 'ready';
      window.dispatchEvent?.(new CustomEvent('orphira:pitch-shifter-ready'));
      return true;
    } catch (error) {
      // Do not silently link pitch to tempo. If AudioWorklet fails, keep pitch neutral
      // and expose the failure so the UI can report it honestly.
      try { this.eqOutputNode?.connect(this.splitter); } catch (_) {}
      this.pitchShifterAvailable = false;
      if (this.clipReferenceDelay) {
        this.clipReferenceDelay.delayTime.setValueAtTime(0, this.audioContext.currentTime);
      }
      this.pitchShifterStatus = 'unavailable';
      console.error('[AudioEngine] Independent pitch shifter could not be initialized:', error);
      window.dispatchEvent?.(new CustomEvent('orphira:pitch-shifter-unavailable', { detail: { message: error.message } }));
      return false;
    }
  }

  async _waitForPitchShifter() {
    if (this.pitchShifterReady) await this.pitchShifterReady;
  }

  get audioElement() {
    return this.activePlayer.audio;
  }

  get activePlayer() {
    return this.activeKey === 'A' ? this.playerA : this.playerB;
  }

  get standbyPlayer() {
    return this.activeKey === 'A' ? this.playerB : this.playerA;
  }

   isActiveAudioPlaying() {
 const audio =
 this.audioElement;

 return Boolean(
 this.isPlaying &&
 audio &&
 !audio.paused &&
 !audio.ended &&
 audio.src
 );
 }

  _bindPlayerEvents(audioEl) {
    const updateUI = () => {
      if (window.State && typeof window.State.updatePlayButtonUI === 'function') {
        window.State.updatePlayButtonUI();
      }
    };

 audioEl.addEventListener('play', () => {
 if (audioEl === this.audioElement) {
 const actualState = this.isActiveAudioPlaying() || !audioEl.paused;
 this.isPlaying = actualState;
 if (window.api?.media) window.api.media.syncState(actualState);
 if (window.MediaSession) window.MediaSession.setPlaybackState(actualState);
 if (window.PluginRuntime) {
 window.PluginRuntime.emit('player.stateChanged', {
 isPlaying: true
 });
 }
 updateUI();
      }
    });

 audioEl.addEventListener('pause', () => {
 if (audioEl === this.audioElement) {
 const actualState = false;
 this.isPlaying = actualState;
 if (window.api?.media) window.api.media.syncState(actualState);
 if (window.MediaSession) window.MediaSession.setPlaybackState(actualState);
 if (window.PluginRuntime) {
 window.PluginRuntime.emit('player.stateChanged', {
 isPlaying: false
 });
 }
 updateUI();
      }
    });
  }

  /** Получение массива частот для анимированного Canvas-визуализатора */
  getVisualizerData() {
    if (!this.analyser) return new Uint8Array(0);
    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(dataArray);
    return dataArray;
  }

 /** Загрузка трека в плеер с поддержкой динамического Equal Power Crossfade */
 async loadTrack(filePath, playNow = true, crossfade = false) {
   const requestId = ++this._loadRequestId;
   const safeUrl = `media://${encodeURIComponent(filePath)}`;
   const now = this.audioContext.currentTime;

   // A new selection supersedes both a running fade and a play() that has not
   // resolved yet. Normalize the current active deck before reusing the standby deck.
   if (this.crossfadeTimer) {
     clearTimeout(this.crossfadeTimer);
     this.crossfadeTimer = null;
   }
   const active = this.activePlayer;
   const standby = this.standbyPlayer;
   active.gain.gain.cancelScheduledValues(now);
   active.gain.gain.setValueAtTime(1.0, now);
   standby.gain.gain.cancelScheduledValues(now);
   standby.gain.gain.setValueAtTime(0.0, now);
   try {
     if (this._crossfadePending || (standby.audio.src && !standby.audio.paused)) {
       standby.audio.pause();
       standby.audio.currentTime = 0;
     }
   } catch (_) {}
   this._crossfadePending = false;

   const durationSec = window.state?.config?.crossfadeDuration ?? 2;
   if (crossfade && durationSec > 0 && this.isPlaying && this.audioElement.src) {
     await this.doCrossfade(safeUrl, durationSec * 1000, requestId);
     return;
   }

   // Non-crossfade load: use the currently active element and leave the standby deck silent.
   standby.audio.pause();
   standby.audio.currentTime = 0;
   standby.gain.gain.cancelScheduledValues(now);
   standby.gain.gain.setValueAtTime(0, now);
   active.gain.gain.cancelScheduledValues(now);
   active.gain.gain.setValueAtTime(1, now);
   this._applyPlaybackSettings(active.audio);
   active.audio.src = safeUrl;
   active.audio.load();
   this._applyPlaybackSettings(active.audio);

   if (playNow && requestId === this._loadRequestId) await this.play();
 }

 /** Плавный Equal Power Crossfade заданной длительности между треками */
 async doCrossfade(newSrc, durationMs = 2000, requestId = this._loadRequestId) {
   await this._waitForPitchShifter();
   if (requestId !== this._loadRequestId) return;
   if (this.crossfadeTimer) {
     clearTimeout(this.crossfadeTimer);
     this.crossfadeTimer = null;
   }

   const oldPlayer = this.activePlayer;
   const newPlayer = this.standbyPlayer;
   this._crossfadePending = true;

   this._applyPlaybackSettings(newPlayer.audio);
   newPlayer.audio.src = newSrc;
   newPlayer.audio.load();
   this._applyPlaybackSettings(newPlayer.audio);

   const prepNow = this.audioContext.currentTime;
   oldPlayer.gain.gain.cancelScheduledValues(prepNow);
   oldPlayer.gain.gain.setValueAtTime(1.0, prepNow);
   newPlayer.gain.gain.cancelScheduledValues(prepNow);
   newPlayer.gain.gain.setValueAtTime(0.0, prepNow);

   try {
     if (this.audioContext.state === 'suspended') await this.audioContext.resume();
     await newPlayer.audio.play();
   } catch (error) {
     // A newer selection or pause may have superseded this transition while play() awaited.
     if (requestId === this._loadRequestId) {
       this._crossfadePending = false;
       oldPlayer.gain.gain.cancelScheduledValues(this.audioContext.currentTime);
       oldPlayer.gain.gain.setValueAtTime(1.0, this.audioContext.currentTime);
       newPlayer.gain.gain.cancelScheduledValues(this.audioContext.currentTime);
       newPlayer.gain.gain.setValueAtTime(0.0, this.audioContext.currentTime);
       try { newPlayer.audio.pause(); } catch (_) {}
       console.warn('[AudioEngine] Crossfade could not start; previous track remains active:', error);
     }
     return;
   }

   // Do not let a stale play() promise change the active deck after a newer request.
   if (requestId !== this._loadRequestId) return;
   this._crossfadePending = false;
   this.activeKey = newPlayer.key;

   const now = this.audioContext.currentTime;
   const durationSec = Math.max(0.05, Number(durationMs) || 2000) / 1000;
   const steps = 64;
   const fadeOutCurve = new Float32Array(steps);
   const fadeInCurve = new Float32Array(steps);
   for (let i = 0; i < steps; i++) {
     const t = i / (steps - 1);
     fadeOutCurve[i] = Math.cos(t * 0.5 * Math.PI);
     fadeInCurve[i] = Math.sin(t * 0.5 * Math.PI);
   }

   oldPlayer.gain.gain.cancelScheduledValues(now);
   oldPlayer.gain.gain.setValueAtTime(1.0, now);
   oldPlayer.gain.gain.setValueCurveAtTime(fadeOutCurve, now, durationSec);
   newPlayer.gain.gain.cancelScheduledValues(now);
   newPlayer.gain.gain.setValueAtTime(0.0, now);
   newPlayer.gain.gain.setValueCurveAtTime(fadeInCurve, now, durationSec);

   this.crossfadeTimer = setTimeout(() => {
     if (requestId !== this._loadRequestId) return;
     try {
       oldPlayer.audio.pause();
       oldPlayer.audio.currentTime = 0;
       oldPlayer.gain.gain.cancelScheduledValues(this.audioContext.currentTime);
       oldPlayer.gain.gain.setValueAtTime(0.0, this.audioContext.currentTime);
     } catch (_) {}
     this.crossfadeTimer = null;
   }, durationSec * 1000 + 100);

   this.isPlaying = true;
   if (window.api?.media) window.api.media.syncState(true);
   if (window.MediaSession) window.MediaSession.setPlaybackState(true);
 }

  async play() {
    try {
      await this._waitForPitchShifter();
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }
      if (!this.audioElement.src || this.audioElement.src === window.location.href) {
        return;
      }
      await this.audioElement.play();
      this.isPlaying = true;
      if (window.api?.media) window.api.media.syncState(true);
      if (window.MediaSession) window.MediaSession.setPlaybackState(true);
    } catch (e) {
      console.warn('[AudioEngine] Ошибка воспроизведения:', e);
    }
  }

  pause() {
    // Invalidate a pending play() promise as well as an already-running fade.
    this._loadRequestId += 1;
    this._crossfadePending = false;
    // При паузе посреди Crossfade фиксируем текущую активную деку на полном
    // уровне и убираем вторую, чтобы последующий Play не начинался с Gain,
    // рассчитанного для середины уже прерванного перехода.
    if (this.crossfadeTimer) {
      clearTimeout(this.crossfadeTimer);
      this.crossfadeTimer = null;
      const now = this.audioContext.currentTime;
      const active = this.activePlayer;
      const standby = this.standbyPlayer;
      active.gain.gain.cancelScheduledValues(now);
      active.gain.gain.setValueAtTime(1.0, now);
      standby.gain.gain.cancelScheduledValues(now);
      standby.gain.gain.setValueAtTime(0.0, now);
    }

    this.playerA.audio.pause();
    this.playerB.audio.pause();
    this.isPlaying = false;
    if (window.api?.media) window.api.media.syncState(false);
    if (window.MediaSession) window.MediaSession.setPlaybackState(false);
  }

    /**
   * Дополнительное усиление сигнала в децибелах.
   *
   * 0 dB  = исходная громкость
   * +6 dB = приблизительно двойная амплитуда
   * -6 dB = приблизительно половинная амплитуда
   *
   * Усиление не изменяет masterGain и настройки эквалайзера.
   */
  setAmplification(decibels) {
    if (!this.amplificationGain) {
      return;
    }

    const number = Number(decibels);

    if (!Number.isFinite(number)) {
      return;
    }

    const db = Math.max(-12, Math.min(12, number));

    const linearGain = Math.pow(10, db / 20);

    const now = this.audioContext.currentTime;

    this.amplificationGain.gain.cancelScheduledValues(now);

    this.amplificationGain.gain.setTargetAtTime(
      linearGain,
      now,
      0.015
    );
  }

    /**
   * Управление сохранением тональности при изменении скорости.
   * Настройка применяется к обоим каналам воспроизведения.
   */
  _applyPlaybackSettings(audioEl) {
    if (!audioEl) return;
    const effectiveRate = Math.max(0.2, Math.min(2.0, Number(this.currentPlaybackRate) || 1));
    const preserve = this.preservePitch !== false;
    try {
      // Playback speed and independent semitone shift are separate controls.
      // The former is handled by HTMLMediaElement; the latter by AudioWorklet.
      audioEl.preservesPitch = preserve;
      audioEl.webkitPreservesPitch = preserve;
      audioEl.mozPreservesPitch = preserve;
      audioEl.playbackRate = effectiveRate;
    } catch (error) {
      console.warn('[AudioEngine] Could not apply playback settings:', error);
    }
  }

  setPitchPreservation(enabled) {
    this.preservePitch = Boolean(enabled);
    [this.playerA.audio, this.playerB.audio].forEach(audio => this._applyPlaybackSettings(audio));
  }

  setPitchShift(semitones) {
    const parsed = Number(semitones);
    if (!Number.isFinite(parsed)) return false;
    this.pitchShiftSemitones = Math.max(-12, Math.min(12, Math.round(parsed)));
    const param = this.pitchShifterNode?.parameters?.get('semitones');
    if (param) {
      const now = this.audioContext.currentTime;
      param.cancelScheduledValues(now);
      param.setTargetAtTime(this.pitchShiftSemitones, now, 0.025);
    }
    window.PluginRuntime?.emit('player.pitchShiftChanged', {
      semitones: this.pitchShiftSemitones,
      independent: this.pitchShifterAvailable
    });
    return this.pitchShifterAvailable;
  }

  setVolume(value) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return;
    const normalized = Math.max(0, Math.min(1, parsed));
    this.masterGain.gain.setValueAtTime(normalized, this.audioContext.currentTime);
  }

  setEqBand(index, gainValue) {
    if (!Number.isInteger(index) || !this.filters[index]) return;
    const parsed = Number(gainValue);
    if (!Number.isFinite(parsed)) return;
    const now = this.audioContext.currentTime;
    this.filters[index].gain.setValueAtTime(Math.max(-12, Math.min(12, parsed)), now);
  }

  /** Установка коэффициентов полос эквалайзера */
  applyEqGains(gains) {
    if (!Array.isArray(gains)) return;
    const now = this.audioContext.currentTime;
    gains.forEach((value, index) => {
      if (!this.filters[index]) return;
      const parsed = Number(value);
      if (!Number.isFinite(parsed)) return;
      this.filters[index].gain.setValueAtTime(Math.max(-12, Math.min(12, parsed)), now);
    });
  }
 /**
 * Управление Preamp эквалайзера через отдельный широкополосный узел GainNode.
 * Равномерно усиливает или ослабляет сигнал без гребенчатых искажений АЧХ.
 */
 setEqPreamp(decibels) {
 if (!this.eqPreampGain) return;
 const num = Number(decibels) || 0;
 const db = Math.max(-12, Math.min(12, num));
 const linear = Math.pow(10, db / 20);
 const now = this.audioContext.currentTime;
 this.eqPreampGain.gain.setValueAtTime(linear, now);
 }
  /**
   * Подготавливает 4x windowed-sinc интерполятор для оценки True Peak.
   * Sample Peak измеряется отдельно по исходным цифровым отсчётам.
   */
  _initTruePeakInterpolator() {
    const radius = 12;
    const phases = [];
    for (let phaseIndex = 1; phaseIndex <= 3; phaseIndex++) {
      const phase = phaseIndex / 4;
      const coefficients = [];
      let coefficientSum = 0;
      for (let offset = -radius + 1; offset <= radius; offset++) {
        const x = phase - offset;
        const absX = Math.abs(x);
        let coefficient = 0;
        if (absX < radius) {
          const sinc = absX < 1e-12 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
          const window = 0.42 + 0.5 * Math.cos(Math.PI * x / radius)
            + 0.08 * Math.cos(2 * Math.PI * x / radius);
          coefficient = sinc * window;
        }
        coefficients.push({ offset, coefficient });
        coefficientSum += coefficient;
      }
      const normalizer = Math.abs(coefficientSum) > 1e-12 ? coefficientSum : 1;
      phases.push(coefficients.map(item => ({
        offset: item.offset,
        coefficient: item.coefficient / normalizer
      })));
    }
    this._truePeakRadius = radius;
    this._truePeakPhases = phases;
  }

  /** Возвращает максимальный модуль исходных и интерполированных отсчётов. */
  _measureChannelPeaks(samples) {
    let samplePeak = 0;
    const len = samples.length;
    for (let i = 0; i < len; i++) {
      const value = Math.abs(samples[i]);
      if (value > samplePeak) samplePeak = value;
    }
    let truePeak = samplePeak;

    const radius = this._truePeakRadius || 12;
    const phases = this._truePeakPhases || [];
    for (let i = radius; i < len - radius; i++) {
      for (let p = 0; p < phases.length; p++) {
        const phaseTaps = phases[p];
        let interpolated = 0;
        for (let tap = 0; tap < phaseTaps.length; tap++) {
          const item = phaseTaps[tap];
          interpolated += samples[i + item.offset] * item.coefficient;
        }
        const value = Math.abs(interpolated);
        if (value > truePeak) truePeak = value;
      }
    }
    return { samplePeak, truePeak };
  }

  /**
   * PEAK означает перегрузку, добавленную обработкой Cosmic Player.
   * Сравниваем исходный сигнал после crossfade (до EQ) с конечным сигналом
   * после EQ, channel gains, amplification и Master Volume.
   * Уже громкий мастеринг сам по себе индикатор не зажигает.
   */
  checkClipping() {
    if (!this.isPlaying || !this.clipReferenceAnalyserL || !this.clipReferenceAnalyserR
      || !this.outputAnalyserL || !this.outputAnalyserR) {
      this._lastClippingState = false;
      this._lastClipMetrics = null;
      return false;
    }

    // Проверяем примерно каждые 30 мс. При FFT 2048 это оставляет перекрытие
    // окон анализа на типичных 24–60 FPS и снижает вероятность пропуска транзиентов.
    const now = (typeof performance !== 'undefined' && performance.now)
      ? performance.now()
      : Date.now();
    if (now - this._lastClippingCheckAt < 30) {
      return this._lastClippingState;
    }
    this._lastClippingCheckAt = now;

    const len = this.clipReferenceAnalyserL.fftSize;
    if (!this._clipBuffers || this._clipBuffers.inputL.length !== len) {
      this._clipBuffers = {
        inputL: new Float32Array(len),
        inputR: new Float32Array(len),
        outputL: new Float32Array(len),
        outputR: new Float32Array(len)
      };
    }

    const buffers = this._clipBuffers;
    this.clipReferenceAnalyserL.getFloatTimeDomainData(buffers.inputL);
    this.clipReferenceAnalyserR.getFloatTimeDomainData(buffers.inputR);
    this.outputAnalyserL.getFloatTimeDomainData(buffers.outputL);
    this.outputAnalyserR.getFloatTimeDomainData(buffers.outputR);

    const inputL = this._measureChannelPeaks(buffers.inputL);
    const inputR = this._measureChannelPeaks(buffers.inputR);
    const outputL = this._measureChannelPeaks(buffers.outputL);
    const outputR = this._measureChannelPeaks(buffers.outputR);

    // Допуск на численную погрешность фильтров/интерполятора: 0.001 linear (~0.009 dB).
    const processingDelta = 0.001;
    const sampleOverloadL = outputL.samplePeak > 1.0
      && outputL.samplePeak > inputL.samplePeak + processingDelta;
    const sampleOverloadR = outputR.samplePeak > 1.0
      && outputR.samplePeak > inputR.samplePeak + processingDelta;
    const truePeakOverloadL = outputL.truePeak > 1.0
      && outputL.truePeak > inputL.truePeak + processingDelta;
    const truePeakOverloadR = outputR.truePeak > 1.0
      && outputR.truePeak > inputR.truePeak + processingDelta;

    this._lastClipMetrics = {
      input: { left: inputL, right: inputR },
      output: { left: outputL, right: outputR },
      sampleOverload: sampleOverloadL || sampleOverloadR,
      truePeakOverload: truePeakOverloadL || truePeakOverloadR
    };
    this._lastClippingState = this._lastClipMetrics.sampleOverload
      || this._lastClipMetrics.truePeakOverload;
    return this._lastClippingState;
  }

  getStereoRMS() {
    if (!this.outputAnalyserL || !this.outputAnalyserR || !this.isPlaying) {
      this._lastPeakL = 0;
      this._lastPeakR = 0;
      return { rmsL: 0, rmsR: 0, peakL: 0, peakR: 0, truePeakL: 0, truePeakR: 0 };
    }

    const len = this.outputAnalyserL.fftSize;
    if (!this._rmsBuffers || this._rmsBuffers.left.length !== len) {
      this._rmsBuffers = {
        left: new Float32Array(len),
        right: new Float32Array(len)
      };
    }
    this.outputAnalyserL.getFloatTimeDomainData(this._rmsBuffers.left);
    this.outputAnalyserR.getFloatTimeDomainData(this._rmsBuffers.right);

    let sumL = 0;
    let sumR = 0;
    let peakL = 0;
    let peakR = 0;
    for (let i = 0; i < len; i++) {
      const absL = Math.abs(this._rmsBuffers.left[i]);
      const absR = Math.abs(this._rmsBuffers.right[i]);
      if (absL > peakL) peakL = absL;
      if (absR > peakR) peakR = absR;
      sumL += absL * absL;
      sumR += absR * absR;
    }

    this._lastPeakL = peakL;
    this._lastPeakR = peakR;
    const metrics = this._lastClipMetrics?.output;
    return {
      rmsL: Math.sqrt(sumL / len),
      rmsR: Math.sqrt(sumR / len),
      peakL,
      peakR,
      truePeakL: metrics?.left?.truePeak ?? peakL,
      truePeakR: metrics?.right?.truePeak ?? peakR
    };
  }

  /** Установка скорости воспроизведения с учётом настройки сохранения тональности */
  setPlaybackRate(rate) {
    const parsed = Number(rate);

    const clamped = Number.isFinite(parsed)
      ? Math.max(0.2, Math.min(2.0, parsed))
      : 1.0;

    this.currentPlaybackRate = clamped;

    [this.playerA.audio, this.playerB.audio].forEach(audioEl => this._applyPlaybackSettings(audioEl));

    window.PluginRuntime?.emit(
      'player.playbackRateChanged',
      {
        playbackRate: clamped
      }
    );
  }

  setChannelGains(gainL_dB, gainR_dB) {
    if (!this.gainL || !this.gainR) return;
    const parsedL = Number(gainL_dB);
    const parsedR = Number(gainR_dB);
    const safeL = Number.isFinite(parsedL) ? Math.max(-12, Math.min(6, parsedL)) : 0;
    const safeR = Number.isFinite(parsedR) ? Math.max(-12, Math.min(6, parsedR)) : 0;
    const now = this.audioContext.currentTime;
    this.gainL.gain.setValueAtTime(Math.pow(10, safeL / 20), now);
    this.gainR.gain.setValueAtTime(Math.pow(10, safeR / 20), now);
  }

  getStereoVisualizerData() {
    const dataL = new Uint8Array(this.analyserL ? this.analyserL.frequencyBinCount : 0);
    const dataR = new Uint8Array(this.analyserR ? this.analyserR.frequencyBinCount : 0);
    if (this.analyserL) this.analyserL.getByteFrequencyData(dataL);
    if (this.analyserR) this.analyserR.getByteFrequencyData(dataR);
    return { left: dataL, right: dataR };
  }

}



window.createAudioEngine = function() {
  if (window.AudioEngine) {
    return window.AudioEngine;
  }

  window.AudioEngine =
    new CosmicAudioEngine();

  return window.AudioEngine;
};