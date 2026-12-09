import {
  audioBufferToWavBlob,
  renderCombinedBuffersToWavBlob,
} from './wavEncoder.js';

/**
 * Sample-accurate multi-stem playback and mixing engine built on the Web Audio API.
 * All stems share a single AudioContext and are scheduled on the exact same hardware
 * clock timestamp so they never drift out of phase.
 */

export function extractWaveformPeaks(audioBuffer, targetSamples = 2400) {
  const channels = [];
  const numChannels = Math.min(2, audioBuffer.numberOfChannels);
  const length = audioBuffer.length;
  const blockSize = Math.max(1, Math.floor(length / targetSamples));
  const outLength = Math.ceil(length / blockSize);

  for (let ch = 0; ch < numChannels; ch++) {
    const raw = audioBuffer.getChannelData(ch);
    const peaks = new Float32Array(outLength);
    for (let i = 0; i < outLength; i++) {
      const start = i * blockSize;
      const end = Math.min(length, start + blockSize);
      let maxAbs = 0;
      let signedPeak = 0;
      for (let j = start; j < end; j++) {
        const v = raw[j];
        const abs = v < 0 ? -v : v;
        if (abs > maxAbs) {
          maxAbs = abs;
          signedPeak = v;
        }
      }
      peaks[i] = signedPeak;
    }
    channels.push(peaks);
  }
  return channels;
}

export class StemMixerEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.masterAnalyser = null;
    this.stemGainNodes = {};
    this.buffers = {};
    this.peaks = {};
    this.activeSources = [];

    this.duration = 0;
    this.isPlaying = false;
    this.pauseOffset = 0;
    this.startedAtAudioTime = 0;
    this.startedAtOffset = 0;
    this.loadGeneration = 0;
    this.rafId = null;

    this.stemStates = {};
    this.separationMode = '4-stems';
    this.masterVolume = 1;
    this.masterMuted = false;

    this.onTimeUpdate = null;
    this.onPlayStateChange = null;
    this.onEnded = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser.fftSize = 256;

      this.masterGain.connect(this.masterAnalyser);
      this.masterAnalyser.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  async loadStems(stemUrls, onProgress) {
    const generation = ++this.loadGeneration;
    this.stop();

    const ctx = this.ensureContext();
    const entries = Object.entries(stemUrls);
    const total = entries.length;
    let completed = 0;

    const decodedEntries = await Promise.all(
      entries.map(async ([id, url]) => {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`Failed to fetch ${id} stem (${res.status})`);
        }
        const arrayBuf = await res.arrayBuffer();
        const audioBuf = await ctx.decodeAudioData(arrayBuf);
        completed += 1;
        if (onProgress && generation === this.loadGeneration) {
          onProgress(completed / total, id);
        }
        return [id, audioBuf];
      })
    );

    // Ignore stale load if another track started loading
    if (generation !== this.loadGeneration) {
      return null;
    }

    // Reset previous stem nodes
    Object.values(this.stemGainNodes).forEach((node) => {
      try {
        node.disconnect();
      } catch {
        // Ignore already disconnected nodes
      }
    });

    this.stemGainNodes = {};
    this.buffers = {};
    this.peaks = {};

    let maxDuration = 0;
    for (const [id, audioBuf] of decodedEntries) {
      const gainNode = ctx.createGain();
      gainNode.connect(this.masterGain);
      this.stemGainNodes[id] = gainNode;
      this.buffers[id] = audioBuf;
      this.peaks[id] = extractWaveformPeaks(audioBuf);
      if (audioBuf.duration > maxDuration) {
        maxDuration = audioBuf.duration;
      }
    }

    this.duration = maxDuration;
    this.pauseOffset = 0;
    this.applyMixState(
      this.stemStates,
      this.masterVolume,
      this.masterMuted,
      true,
      this.separationMode
    );

    return {
      duration: this.duration,
      peaks: this.peaks,
      buffers: this.buffers,
    };
  }

  applyMixState(
    stemStates,
    masterVolume = 1,
    masterMuted = false,
    immediate = false,
    separationMode = '4-stems'
  ) {
    this.stemStates = stemStates || {};
    this.separationMode = separationMode;
    this.masterVolume = masterVolume;
    this.masterMuted = masterMuted;

    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const activeKeys =
      separationMode === '2-stems'
        ? ['vocals', 'instrumental']
        : ['vocals', 'drums', 'bass', 'other'];
    const anySolo = activeKeys.some((key) => this.stemStates[key]?.solo);

    for (const [id, gainNode] of Object.entries(this.stemGainNodes)) {
      const stateKey =
        separationMode === '2-stems' && id !== 'vocals' ? 'instrumental' : id;
      const st = this.stemStates[stateKey] || {
        volume: 1,
        muted: false,
        solo: false,
      };
      const isAudible = anySolo ? st.solo && !st.muted : !st.muted;
      const target = isAudible ? st.volume : 0;

      gainNode.gain.cancelScheduledValues(now);
      if (immediate) {
        gainNode.gain.setValueAtTime(target, now);
      } else {
        gainNode.gain.setTargetAtTime(target, now, 0.012);
      }
    }

    if (this.masterGain) {
      const masterTarget = masterMuted ? 0 : masterVolume;
      this.masterGain.gain.cancelScheduledValues(now);
      if (immediate) {
        this.masterGain.gain.setValueAtTime(masterTarget, now);
      } else {
        this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.012);
      }
    }
  }

  stopActiveSources() {
    for (const source of this.activeSources) {
      try {
        source.onended = null;
        source.stop();
        source.disconnect();
      } catch {
        // Ignore nodes that have already stopped
      }
    }
    this.activeSources = [];
  }

  startSourcesFrom(offset) {
    const ctx = this.ensureContext();
    this.stopActiveSources();

    const clampedOffset = Math.max(0, Math.min(offset, Math.max(0, this.duration - 0.005)));
    // Small scheduling lead time guarantees every stem starts on the exact same sample frame
    const startAt = ctx.currentTime + 0.025;

    const sources = [];
    for (const [id, audioBuf] of Object.entries(this.buffers)) {
      const gainNode = this.stemGainNodes[id];
      if (!gainNode) continue;
      if (clampedOffset >= audioBuf.duration) continue;

      const source = ctx.createBufferSource();
      source.buffer = audioBuf;
      source.connect(gainNode);
      source.start(startAt, clampedOffset);
      sources.push(source);
    }

    this.activeSources = sources;
    this.startedAtAudioTime = startAt;
    this.startedAtOffset = clampedOffset;
    this.pauseOffset = clampedOffset;
  }

  async play() {
    if (!this.duration || Object.keys(this.buffers).length === 0) return;
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    if (this.pauseOffset >= this.duration - 0.02) {
      this.pauseOffset = 0;
    }

    this.startSourcesFrom(this.pauseOffset);
    this.isPlaying = true;
    this.onPlayStateChange?.(true);
    this.startTick();
  }

  pause() {
    if (!this.isPlaying) return;
    this.pauseOffset = this.getCurrentTime();
    this.stopActiveSources();
    this.isPlaying = false;
    this.stopTick();
    this.onPlayStateChange?.(false);
    this.onTimeUpdate?.(this.pauseOffset);
  }

  async togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      await this.play();
    }
  }

  stop() {
    this.stopActiveSources();
    this.isPlaying = false;
    this.pauseOffset = 0;
    this.stopTick();
    this.onPlayStateChange?.(false);
    this.onTimeUpdate?.(0);
  }

  seek(time) {
    if (!this.duration) return;
    const clamped = Math.max(0, Math.min(time, this.duration));
    this.pauseOffset = clamped;
    if (this.isPlaying) {
      this.startSourcesFrom(clamped);
    }
    this.onTimeUpdate?.(clamped);
  }

  getCurrentTime() {
    if (!this.isPlaying || !this.ctx) {
      return this.pauseOffset;
    }
    const elapsed = Math.max(0, this.ctx.currentTime - this.startedAtAudioTime);
    return Math.min(this.duration, this.startedAtOffset + elapsed);
  }

  getMasterLevel() {
    if (!this.masterAnalyser || !this.isPlaying) return 0;
    const data = new Uint8Array(this.masterAnalyser.frequencyBinCount);
    this.masterAnalyser.getByteTimeDomainData(data);
    let sumSq = 0;
    for (let i = 0; i < data.length; i++) {
      const normalized = (data[i] - 128) / 128;
      sumSq += normalized * normalized;
    }
    const rms = Math.sqrt(sumSq / data.length);
    return Math.min(1, rms * 2.4);
  }

  startTick() {
    this.stopTick();
    const tick = () => {
      if (!this.isPlaying) return;
      const current = this.getCurrentTime();
      this.onTimeUpdate?.(current);

      if (current >= this.duration - 0.015) {
        this.stopActiveSources();
        this.isPlaying = false;
        this.pauseOffset = 0;
        this.onPlayStateChange?.(false);
        this.onTimeUpdate?.(0);
        this.onEnded?.();
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stopTick() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  async renderStemToWavBlob(stemId) {
    if (stemId === 'instrumental') {
      const entries = ['drums', 'bass', 'other']
        .map((id) => (this.buffers[id] ? { buffer: this.buffers[id], gain: 1 } : null))
        .filter(Boolean);
      if (entries.length === 0) {
        throw new Error('Instrumental buffers are not loaded yet.');
      }
      return renderCombinedBuffersToWavBlob(entries);
    }

    const buffer = this.buffers[stemId];
    if (!buffer) {
      throw new Error(`Stem "${stemId}" is not loaded yet.`);
    }
    return audioBufferToWavBlob(buffer);
  }

  async renderMixToWavBlob() {
    const activeKeys =
      this.separationMode === '2-stems'
        ? ['vocals', 'instrumental']
        : ['vocals', 'drums', 'bass', 'other'];
    const anySolo = activeKeys.some((key) => this.stemStates[key]?.solo);

    const entries = Object.entries(this.buffers)
      .map(([id, buffer]) => {
        const stateKey =
          this.separationMode === '2-stems' && id !== 'vocals' ? 'instrumental' : id;
        const st = this.stemStates[stateKey] || { volume: 1, muted: false, solo: false };
        const isAudible = anySolo ? st.solo && !st.muted : !st.muted;
        const gain =
          isAudible && !this.masterMuted ? st.volume * this.masterVolume : 0;
        return { buffer, gain };
      })
      .filter((e) => e.gain > 0);

    if (entries.length === 0) {
      throw new Error('All stems are muted—unmute at least one stem to export the mix.');
    }
    return renderCombinedBuffersToWavBlob(entries);
  }

  destroy() {
    this.stop();
    if (this.ctx && this.ctx.state !== 'closed') {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
  }
}
