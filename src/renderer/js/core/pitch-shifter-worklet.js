/*
 * ORPHIRA - Independent pitch shifter AudioWorklet.
 * Phase-vocoder frequency remapping keeps playback duration/tempo unchanged.
 * N=2048, H=256 (87.5% overlap). A fixed N-sample latency is used for both
 * neutral and shifted audio so changing the parameter does not alter timing.
 */
class OrphiraPitchShifterProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'semitones', defaultValue: 0, minValue: -12, maxValue: 12, automationRate: 'k-rate' }];
  }

  constructor() {
    super();
    this.size = 2048;
    this.hop = 256;
    this.half = this.size >> 1;
    this.ringSize = 32768;
    this.input = [new Float32Array(this.size), new Float32Array(this.size)];
    this.output = [new Float32Array(this.ringSize), new Float32Array(this.ringSize)];
    this.head = 0;
    this.inputCount = 0;
    this.outputCount = 0;
    this.frameCounter = 0;
    this.rmsInputPower = [1e-8, 1e-8];
    this.rmsOutputPower = [1e-8, 1e-8];
    this.outputGain = [1, 1];
    this.rmsAlpha = 1 - Math.exp(-1 / (0.10 * sampleRate));
    this.gainAlpha = 1 - Math.exp(-1 / (0.18 * sampleRate));
    this.window = new Float32Array(this.size);
    for (let i = 0; i < this.size; i++) this.window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (this.size - 1));
    this.channels = [this._createChannelState(), this._createChannelState()];
  }

  _createChannelState() {
    return {
      re: new Float32Array(this.size),
      im: new Float32Array(this.size),
      magnitude: new Float32Array(this.half + 1),
      phase: new Float32Array(this.half + 1),
      previousPhase: new Float32Array(this.half + 1),
      synthesisPhase: new Float32Array(this.half + 1),
      outRe: new Float32Array(this.size),
      outIm: new Float32Array(this.size),
      initialized: false
    };
  }

  _fft(re, im, inverse = false) {
    const n = this.size;
    let j = 0;
    for (let i = 1; i < n; i++) {
      let bit = n >> 1;
      while (j & bit) { j ^= bit; bit >>= 1; }
      j ^= bit;
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let length = 2; length <= n; length <<= 1) {
      const angle = (inverse ? 2 : -2) * Math.PI / length;
      const stepRe = Math.cos(angle);
      const stepIm = Math.sin(angle);
      const halfLength = length >> 1;
      for (let start = 0; start < n; start += length) {
        let wr = 1;
        let wi = 0;
        for (let k = 0; k < halfLength; k++) {
          const even = start + k;
          const odd = even + halfLength;
          const tr = wr * re[odd] - wi * im[odd];
          const ti = wr * im[odd] + wi * re[odd];
          re[odd] = re[even] - tr;
          im[odd] = im[even] - ti;
          re[even] += tr;
          im[even] += ti;
          const nextWr = wr * stepRe - wi * stepIm;
          wi = wr * stepIm + wi * stepRe;
          wr = nextWr;
        }
      }
    }
    if (inverse) {
      const scale = 1 / n;
      for (let i = 0; i < n; i++) { re[i] *= scale; im[i] *= scale; }
    }
  }

  _wrapPhase(value) {
    while (value > Math.PI) value -= 2 * Math.PI;
    while (value < -Math.PI) value += 2 * Math.PI;
    return value;
  }

  _processFrame(channelIndex, ratio) {
    const state = this.channels[channelIndex];
    const ring = this.input[channelIndex];
    const re = state.re;
    const im = state.im;
    for (let i = 0; i < this.size; i++) {
      const sample = ring[(this.head + i) % this.size];
      re[i] = sample * this.window[i];
      im[i] = 0;
    }
    this._fft(re, im, false);

    for (let bin = 0; bin <= this.half; bin++) {
      state.magnitude[bin] = Math.hypot(re[bin], im[bin]);
      state.phase[bin] = Math.atan2(im[bin], re[bin]);
    }

    const outRe = state.outRe;
    const outIm = state.outIm;
    outRe.fill(0);
    outIm.fill(0);
    const expectedScale = (2 * Math.PI * this.hop) / this.size;
    for (let outBin = 0; outBin <= this.half; outBin++) {
      const sourcePosition = outBin / ratio;
      if (sourcePosition > this.half) continue;
      const low = Math.floor(sourcePosition);
      const high = Math.min(this.half, low + 1);
      const fraction = sourcePosition - low;
      const magnitude = state.magnitude[low] * (1 - fraction) + state.magnitude[high] * fraction;
      const phaseLow = state.phase[low];
      const phaseHigh = state.phase[high];
      const phaseDifference = this._wrapPhase(phaseHigh - phaseLow);
      const phase = phaseLow + phaseDifference * fraction;
      const oldLow = state.previousPhase[low];
      const oldHigh = state.previousPhase[high];
      const oldDifference = this._wrapPhase(oldHigh - oldLow);
      const oldPhase = oldLow + oldDifference * fraction;
      const expected = sourcePosition * expectedScale;
      const delta = state.initialized ? this._wrapPhase(phase - oldPhase - expected) : 0;
      const instantaneous = (2 * Math.PI * sourcePosition / this.size) + delta / this.hop;
      if (!state.initialized) state.synthesisPhase[outBin] = phase;
      else state.synthesisPhase[outBin] += instantaneous * ratio * this.hop;
      const valueRe = magnitude * Math.cos(state.synthesisPhase[outBin]);
      const valueIm = magnitude * Math.sin(state.synthesisPhase[outBin]);
      outRe[outBin] = valueRe;
      outIm[outBin] = valueIm;
      if (outBin > 0 && outBin < this.half) {
        outRe[this.size - outBin] = valueRe;
        outIm[this.size - outBin] = -valueIm;
      }
    }
    for (let bin = 0; bin <= this.half; bin++) state.previousPhase[bin] = state.phase[bin];
    state.initialized = true;

    this._fft(outRe, outIm, true);
    const output = this.output[channelIndex];
    const base = this.inputCount % this.ringSize;
    // Hann analysis + Hann synthesis; sum of squared windows at 8x overlap is 3.
    const normalization = 3;
    for (let i = 0; i < this.size; i++) {
      const target = (base + i) % this.ringSize;
      output[target] += outRe[i] * this.window[i] / normalization;
    }
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!output || !output.length) return true;
    const leftIn = input?.[0];
    const rightIn = input?.[1] || leftIn;
    const leftOut = output[0];
    const rightOut = output[1] || output[0];
    const semitones = parameters.semitones.length ? parameters.semitones[0] : 0;
    const ratio = Math.pow(2, semitones / 12);

    for (let i = 0; i < leftOut.length; i++) {
      const inL = leftIn ? leftIn[i] : 0;
      const inR = rightIn ? rightIn[i] : inL;
      const delayedL = this.input[0][this.head];
      const delayedR = this.input[1][this.head];
      this.input[0][this.head] = inL;
      this.input[1][this.head] = inR;
      this.head = (this.head + 1) % this.size;
      this.inputCount++;

      if (this.inputCount >= this.size && (this.inputCount - this.size) % this.hop === 0) {
        this._processFrame(0, ratio);
        this._processFrame(1, ratio);
        this.frameCounter++;
      }

      const outputIndex = this.outputCount % this.ringSize;
      const processedL = this.output[0][outputIndex];
      const processedR = this.output[1][outputIndex];
      // Always drain the overlap-add ring, even in neutral mode, so switching
      // pitch on later cannot reveal stale accumulated audio.
      this.output[0][outputIndex] = 0;
      this.output[1][outputIndex] = 0;
      if (Math.abs(semitones) < 0.001) {
        leftOut[i] = this.inputCount > this.size ? delayedL : 0;
        if (rightOut !== leftOut) rightOut[i] = this.inputCount > this.size ? delayedR : 0;
      } else {
        // Slow loudness compensation compares the processed sample with the
        // matching source sample delayed by the fixed worklet latency. This
        // compensates spectral-remap energy loss without changing playback tempo.
        this.rmsInputPower[0] += this.rmsAlpha * (delayedL * delayedL - this.rmsInputPower[0]);
        this.rmsOutputPower[0] += this.rmsAlpha * (processedL * processedL - this.rmsOutputPower[0]);
        if (this.rmsInputPower[0] > 1e-8 && this.rmsOutputPower[0] > 1e-8) {
          const targetL = Math.max(0.5, Math.min(5, Math.sqrt(this.rmsInputPower[0] / this.rmsOutputPower[0])));
          this.outputGain[0] += this.gainAlpha * (targetL - this.outputGain[0]);
        }
        leftOut[i] = processedL * this.outputGain[0];

        if (rightOut !== leftOut) {
          this.rmsInputPower[1] += this.rmsAlpha * (delayedR * delayedR - this.rmsInputPower[1]);
          this.rmsOutputPower[1] += this.rmsAlpha * (processedR * processedR - this.rmsOutputPower[1]);
          if (this.rmsInputPower[1] > 1e-8 && this.rmsOutputPower[1] > 1e-8) {
            const targetR = Math.max(0.5, Math.min(5, Math.sqrt(this.rmsInputPower[1] / this.rmsOutputPower[1])));
            this.outputGain[1] += this.gainAlpha * (targetR - this.outputGain[1]);
          }
          rightOut[i] = processedR * this.outputGain[1];
        }
      }
      this.outputCount++;
    }
    return true;
  }
}

registerProcessor('orphira-pitch-shifter', OrphiraPitchShifterProcessor);
