import {
  DeckAudioSettings,
  DeckId,
  DeckSnapshot,
  DEMO_TRACKS,
  DemoTrackSpec,
  SamplerPadId,
} from './types';
import {
  detectBpmFromBuffer,
  extractWaveformPeaks,
  synthesizeDemoTrack,
  triggerSamplerSound,
} from './trackSynthesizer';

interface InternalDeck {
  id: DeckId;
  buffer: AudioBuffer | null;
  source: AudioBufferSourceNode | null;
  trackTitle: string;
  baseBpm: number;
  isPlaying: boolean;
  isLoading: boolean;
  // Playback cursor tracking
  anchorAudioTime: number;
  anchorTrackTime: number;
  mainCue: number;
  hotCues: (number | null)[];
  loopStart: number | null;
  loopEnd: number | null;
  peaks: Float32Array;
  settings: DeckAudioSettings;
  // Web Audio Nodes
  hiFilter: BiquadFilterNode | null;
  midFilter: BiquadFilterNode | null;
  lowFilter: BiquadFilterNode | null;
  channelFilter: BiquadFilterNode | null;
  channelGain: GainNode | null;
  crossfadeGain: GainNode | null;
  analyser: AnalyserNode | null;
  meterData: Uint8Array<ArrayBuffer> | null;
  tapTimestamps: number[];
}

function createInitialDeck(id: DeckId): InternalDeck {
  return {
    id,
    buffer: null,
    source: null,
    trackTitle: id === 'A' ? 'Khmer Electro Beat (Demo)' : 'Golden Bassline House (Demo)',
    baseBpm: id === 'A' ? 131.0 : 126.0,
    isPlaying: false,
    isLoading: true,
    anchorAudioTime: 0,
    anchorTrackTime: 0,
    mainCue: 0,
    hotCues: [null, null, null, null],
    loopStart: null,
    loopEnd: null,
    peaks: new Float32Array(220),
    settings: {
      volume: 0.85,
      hi: 0,
      mid: 0,
      low: 0,
      filterFreq: 18000,
      pitchPercent: 0,
      loopBeats: 0,
    },
    hiFilter: null,
    midFilter: null,
    lowFilter: null,
    channelFilter: null,
    channelGain: null,
    crossfadeGain: null,
    analyser: null,
    meterData: null,
    tapTimestamps: [],
  };
}

function createReverbImpulse(ctx: AudioContext, seconds = 1.9, decay = 2.6): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      channelData[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return impulse;
}

export class DjAudioEngine {
  private ctx: AudioContext | null = null;
  private decks: Record<DeckId, InternalDeck> = {
    A: createInitialDeck('A'),
    B: createInitialDeck('B'),
  };

  private masterBus: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoWet: GainNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbWet: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;

  private masterVolume = 0.85;
  private crossfader = 0.5;
  private echoEnabled = false;
  private reverbEnabled = false;
  private fxWetAmount = 0.35;

  private demoCache = new Map<string, AudioBuffer>();
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private listeners = new Set<() => void>();
  private initialized = false;

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.buildMasterGraph(this.ctx);
      this.buildDeckGraph(this.ctx, this.decks.A);
      this.buildDeckGraph(this.ctx, this.decks.B);
      this.applyCrossfader();
      this.applyMasterFx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private buildMasterGraph(ctx: AudioContext) {
    this.masterBus = ctx.createGain();
    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 1;

    // Echo delay network
    this.echoDelay = ctx.createDelay(1.5);
    this.echoDelay.delayTime.value = 0.34;
    this.echoFeedback = ctx.createGain();
    this.echoFeedback.gain.value = 0.42;
    this.echoWet = ctx.createGain();
    this.echoWet.gain.value = 0;

    this.echoDelay.connect(this.echoFeedback);
    this.echoFeedback.connect(this.echoDelay);
    this.echoDelay.connect(this.echoWet);

    // Space reverb network
    this.reverbConvolver = ctx.createConvolver();
    this.reverbConvolver.buffer = createReverbImpulse(ctx, 2.0, 2.5);
    this.reverbWet = ctx.createGain();
    this.reverbWet.gain.value = 0;
    this.reverbConvolver.connect(this.reverbWet);

    // Limiter + Master Gain
    this.masterLimiter = ctx.createDynamicsCompressor();
    this.masterLimiter.threshold.value = -2;
    this.masterLimiter.knee.value = 6;
    this.masterLimiter.ratio.value = 8;
    this.masterLimiter.attack.value = 0.002;
    this.masterLimiter.release.value = 0.1;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.masterVolume;

    this.recordDest = ctx.createMediaStreamDestination();

    this.masterBus.connect(this.dryGain);
    this.masterBus.connect(this.echoDelay);
    this.masterBus.connect(this.reverbConvolver);

    this.dryGain.connect(this.masterLimiter);
    this.echoWet.connect(this.masterLimiter);
    this.reverbWet.connect(this.masterLimiter);

    this.masterLimiter.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);
    this.masterGain.connect(this.recordDest);
  }

  private buildDeckGraph(ctx: AudioContext, deck: InternalDeck) {
    const low = ctx.createBiquadFilter();
    low.type = 'lowshelf';
    low.frequency.value = 320;
    low.gain.value = deck.settings.low;

    const mid = ctx.createBiquadFilter();
    mid.type = 'peaking';
    mid.frequency.value = 1000;
    mid.Q.value = 0.85;
    mid.gain.value = deck.settings.mid;

    const hi = ctx.createBiquadFilter();
    hi.type = 'highshelf';
    hi.frequency.value = 3200;
    hi.gain.value = deck.settings.hi;

    const chFilter = ctx.createBiquadFilter();
    chFilter.type = 'lowpass';
    chFilter.frequency.value = deck.settings.filterFreq;
    chFilter.Q.value = 1.4;

    const chGain = ctx.createGain();
    chGain.gain.value = deck.settings.volume;

    const xfGain = ctx.createGain();
    xfGain.gain.value = 1;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.72;

    low.connect(mid);
    mid.connect(hi);
    hi.connect(chFilter);
    chFilter.connect(chGain);
    chGain.connect(analyser);
    analyser.connect(xfGain);

    if (this.masterBus) {
      xfGain.connect(this.masterBus);
    }

    deck.lowFilter = low;
    deck.midFilter = mid;
    deck.hiFilter = hi;
    deck.channelFilter = chFilter;
    deck.channelGain = chGain;
    deck.crossfadeGain = xfGain;
    deck.analyser = analyser;
    deck.meterData = new Uint8Array(analyser.frequencyBinCount);
  }

  async initDemoDecks(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    await Promise.all([
      this.loadDemoTrack('A', DEMO_TRACKS[0]),
      this.loadDemoTrack('B', DEMO_TRACKS[1]),
    ]);
  }

  async loadDemoTrack(deckId: DeckId, spec: DemoTrackSpec): Promise<void> {
    const deck = this.decks[deckId];
    this.stopSource(deck);
    deck.isPlaying = false;
    deck.isLoading = true;
    deck.trackTitle = spec.title;
    deck.baseBpm = spec.bpm;
    deck.anchorTrackTime = 0;
    deck.mainCue = 0;
    deck.hotCues = [null, null, null, null];
    deck.loopStart = null;
    deck.loopEnd = null;
    deck.settings.loopBeats = 0;
    this.emit();

    let buffer = this.demoCache.get(spec.id);
    if (!buffer) {
      buffer = await synthesizeDemoTrack(spec);
      this.demoCache.set(spec.id, buffer);
    }

    deck.buffer = buffer;
    deck.peaks = extractWaveformPeaks(buffer, 220);
    deck.isLoading = false;
    this.emit();
  }

  async loadFileToDeck(deckId: DeckId, file: File): Promise<void> {
    const ctx = this.ensureContext();
    const deck = this.decks[deckId];
    this.stopSource(deck);
    deck.isPlaying = false;
    deck.isLoading = true;
    deck.trackTitle = file.name.replace(/\.[^/.]+$/, '');
    deck.anchorTrackTime = 0;
    deck.mainCue = 0;
    deck.hotCues = [null, null, null, null];
    deck.loopStart = null;
    deck.loopEnd = null;
    deck.settings.loopBeats = 0;
    this.emit();

    try {
      const arrayBuf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf);
      deck.buffer = decoded;
      deck.baseBpm = detectBpmFromBuffer(decoded);
      deck.peaks = extractWaveformPeaks(decoded, 220);
    } finally {
      deck.isLoading = false;
      this.emit();
    }
  }

  private getPlaybackRate(deck: InternalDeck): number {
    return Math.max(0.5, Math.min(1.5, 1 + deck.settings.pitchPercent / 100));
  }

  getDeckTime(deckId: DeckId): number {
    const deck = this.decks[deckId];
    if (!deck.buffer) return 0;
    if (!deck.isPlaying || !this.ctx) {
      return Math.max(0, Math.min(deck.buffer.duration, deck.anchorTrackTime));
    }
    const elapsed = (this.ctx.currentTime - deck.anchorAudioTime) * this.getPlaybackRate(deck);
    let pos = deck.anchorTrackTime + elapsed;

    if (
      deck.loopStart !== null &&
      deck.loopEnd !== null &&
      deck.loopEnd > deck.loopStart &&
      pos >= deck.loopStart
    ) {
      const loopLen = deck.loopEnd - deck.loopStart;
      pos = deck.loopStart + ((pos - deck.loopStart) % loopLen);
    } else if (pos >= deck.buffer.duration) {
      pos = deck.buffer.duration;
    }

    return Math.max(0, Math.min(deck.buffer.duration, pos));
  }

  private commitCurrentTime(deck: InternalDeck) {
    deck.anchorTrackTime = this.getDeckTime(deck.id);
    if (this.ctx) {
      deck.anchorAudioTime = this.ctx.currentTime;
    }
  }

  private stopSource(deck: InternalDeck) {
    if (deck.source) {
      try {
        deck.source.onended = null;
        deck.source.stop();
        deck.source.disconnect();
      } catch {
        // Ignore already-stopped node errors
      }
      deck.source = null;
    }
  }

  private startSourceAt(deck: InternalDeck, trackPos: number) {
    const ctx = this.ensureContext();
    if (!deck.buffer || !deck.lowFilter) return;

    this.stopSource(deck);

    const clampedPos = Math.max(0, Math.min(deck.buffer.duration - 0.01, trackPos));
    const src = ctx.createBufferSource();
    src.buffer = deck.buffer;
    src.playbackRate.value = this.getPlaybackRate(deck);

    if (
      deck.loopStart !== null &&
      deck.loopEnd !== null &&
      deck.loopEnd > deck.loopStart
    ) {
      src.loop = true;
      src.loopStart = deck.loopStart;
      src.loopEnd = deck.loopEnd;
    } else {
      src.loop = false;
    }

    src.connect(deck.lowFilter);

    src.onended = () => {
      if (deck.source === src && deck.isPlaying && !src.loop) {
        deck.isPlaying = false;
        deck.anchorTrackTime = 0;
        deck.source = null;
        this.emit();
      }
    };

    deck.anchorTrackTime = clampedPos;
    deck.anchorAudioTime = ctx.currentTime;
    deck.source = src;
    deck.isPlaying = true;
    src.start(0, clampedPos);
    this.emit();
  }

  togglePlay(deckId: DeckId) {
    const deck = this.decks[deckId];
    if (!deck.buffer) return;

    if (deck.isPlaying) {
      this.commitCurrentTime(deck);
      this.stopSource(deck);
      deck.isPlaying = false;
      this.emit();
    } else {
      const startPos =
        deck.anchorTrackTime >= deck.buffer.duration - 0.05 ? 0 : deck.anchorTrackTime;
      this.startSourceAt(deck, startPos);
    }
  }

  playDeck(deckId: DeckId) {
    const deck = this.decks[deckId];
    if (!deck.buffer || deck.isPlaying) return;
    this.startSourceAt(deck, deck.anchorTrackTime);
  }

  seekDeck(deckId: DeckId, targetSec: number) {
    const deck = this.decks[deckId];
    if (!deck.buffer) return;
    const clamped = Math.max(0, Math.min(deck.buffer.duration - 0.02, targetSec));
    if (deck.isPlaying) {
      this.startSourceAt(deck, clamped);
    } else {
      deck.anchorTrackTime = clamped;
      this.emit();
    }
  }

  nudgeDeck(deckId: DeckId, deltaSeconds: number) {
    const deck = this.decks[deckId];
    if (!deck.buffer) return;
    const current = this.getDeckTime(deckId);
    const next = Math.max(0, Math.min(deck.buffer.duration - 0.02, current + deltaSeconds));
    if (deck.isPlaying) {
      this.startSourceAt(deck, next);
    } else {
      deck.anchorTrackTime = next;
      this.emit();
    }
  }

  triggerMainCue(deckId: DeckId) {
    const deck = this.decks[deckId];
    if (!deck.buffer) return;
    if (deck.isPlaying) {
      this.stopSource(deck);
      deck.isPlaying = false;
      deck.anchorTrackTime = deck.mainCue;
      this.emit();
    } else {
      const current = this.getDeckTime(deckId);
      // If user already sits near cue or hasn't moved, set cue if at 0 or jump to cue
      if (Math.abs(current - deck.mainCue) > 0.15) {
        deck.mainCue = current;
      } else {
        deck.anchorTrackTime = deck.mainCue;
      }
      this.emit();
    }
  }

  triggerHotCue(deckId: DeckId, index: number, clearMode = false) {
    const deck = this.decks[deckId];
    if (!deck.buffer || index < 0 || index > 3) return;
    if (clearMode) {
      deck.hotCues[index] = null;
      this.emit();
      return;
    }

    const existing = deck.hotCues[index];
    if (existing === null) {
      deck.hotCues[index] = this.getDeckTime(deckId);
      this.emit();
    } else {
      this.seekDeck(deckId, existing);
      if (!deck.isPlaying) {
        this.playDeck(deckId);
      }
    }
  }

  setAutoLoop(deckId: DeckId, beats: number) {
    const deck = this.decks[deckId];
    if (!deck.buffer) return;

    deck.settings.loopBeats = beats;
    if (beats <= 0) {
      deck.loopStart = null;
      deck.loopEnd = null;
      if (deck.source) {
        deck.source.loop = false;
      }
      this.emit();
      return;
    }

    const current = this.getDeckTime(deckId);
    const beatSec = 60 / deck.baseBpm;
    const loopDur = Math.max(0.08, beats * beatSec);
    const start = Math.min(current, Math.max(0, deck.buffer.duration - loopDur));
    const end = Math.min(deck.buffer.duration, start + loopDur);

    deck.loopStart = start;
    deck.loopEnd = end;

    if (deck.isPlaying && deck.source) {
      deck.source.loopStart = start;
      deck.source.loopEnd = end;
      deck.source.loop = true;
    }
    this.emit();
  }

  setPitch(deckId: DeckId, pitchPercent: number) {
    const deck = this.decks[deckId];
    if (deck.isPlaying) {
      this.commitCurrentTime(deck);
    }
    deck.settings.pitchPercent = Math.max(-8, Math.min(8, pitchPercent));
    if (deck.source && this.ctx) {
      deck.source.playbackRate.setValueAtTime(this.getPlaybackRate(deck), this.ctx.currentTime);
    }
    this.emit();
  }

  tapTempo(deckId: DeckId) {
    const deck = this.decks[deckId];
    const now = performance.now();
    if (
      deck.tapTimestamps.length > 0 &&
      now - deck.tapTimestamps[deck.tapTimestamps.length - 1] > 2000
    ) {
      deck.tapTimestamps = [];
    }
    deck.tapTimestamps.push(now);
    if (deck.tapTimestamps.length > 6) {
      deck.tapTimestamps.shift();
    }
    if (deck.tapTimestamps.length >= 2) {
      let sum = 0;
      for (let i = 1; i < deck.tapTimestamps.length; i++) {
        sum += deck.tapTimestamps[i] - deck.tapTimestamps[i - 1];
      }
      const avgMs = sum / (deck.tapTimestamps.length - 1);
      const bpm = Math.max(60, Math.min(190, Math.round((60000 / avgMs) * 10) / 10));
      deck.baseBpm = bpm;
      deck.settings.pitchPercent = 0;
      if (deck.source && this.ctx) {
        deck.source.playbackRate.setValueAtTime(1, this.ctx.currentTime);
      }
      this.emit();
    }
  }

  syncDeck(deckId: DeckId) {
    const deck = this.decks[deckId];
    const other = this.decks[deckId === 'A' ? 'B' : 'A'];
    const targetBpm = other.baseBpm * (1 + other.settings.pitchPercent / 100);
    const neededPitch = ((targetBpm / deck.baseBpm) - 1) * 100;
    this.setPitch(deckId, Math.round(neededPitch * 10) / 10);
  }

  setDeckEq(deckId: DeckId, band: 'hi' | 'mid' | 'low', db: number) {
    const deck = this.decks[deckId];
    deck.settings[band] = db;
    const node =
      band === 'hi' ? deck.hiFilter : band === 'mid' ? deck.midFilter : deck.lowFilter;
    if (node && this.ctx) {
      node.gain.setTargetAtTime(db, this.ctx.currentTime, 0.015);
    }
    this.emit();
  }

  setDeckFilter(deckId: DeckId, freq: number) {
    const deck = this.decks[deckId];
    deck.settings.filterFreq = freq;
    if (deck.channelFilter && this.ctx) {
      deck.channelFilter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.015);
    }
    this.emit();
  }

  setDeckVolume(deckId: DeckId, vol: number) {
    const deck = this.decks[deckId];
    deck.settings.volume = vol;
    if (deck.channelGain && this.ctx) {
      deck.channelGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.015);
    }
    this.emit();
  }

  setCrossfader(val: number) {
    this.crossfader = Math.max(0, Math.min(1, val));
    this.applyCrossfader();
    this.emit();
  }

  private applyCrossfader() {
    // Equal-power crossfade curve
    const gainA = Math.cos(this.crossfader * 0.5 * Math.PI);
    const gainB = Math.cos((1 - this.crossfader) * 0.5 * Math.PI);
    const t = this.ctx?.currentTime ?? 0;
    if (this.decks.A.crossfadeGain && this.ctx) {
      this.decks.A.crossfadeGain.gain.setTargetAtTime(gainA, t, 0.012);
    }
    if (this.decks.B.crossfadeGain && this.ctx) {
      this.decks.B.crossfadeGain.gain.setTargetAtTime(gainB, t, 0.012);
    }
  }

  setMasterVolume(val: number) {
    this.masterVolume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.015);
    }
    this.emit();
  }

  setFx(options: { echo?: boolean; reverb?: boolean; wet?: number }) {
    if (options.echo !== undefined) this.echoEnabled = options.echo;
    if (options.reverb !== undefined) this.reverbEnabled = options.reverb;
    if (options.wet !== undefined) this.fxWetAmount = options.wet;
    this.applyMasterFx();
    this.emit();
  }

  private applyMasterFx() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.echoWet) {
      this.echoWet.gain.setTargetAtTime(this.echoEnabled ? this.fxWetAmount * 0.75 : 0, t, 0.02);
    }
    if (this.reverbWet) {
      this.reverbWet.gain.setTargetAtTime(this.reverbEnabled ? this.fxWetAmount * 0.85 : 0, t, 0.02);
    }
  }

  triggerSampler(padId: SamplerPadId) {
    const ctx = this.ensureContext();
    if (!this.masterBus) return;
    triggerSamplerSound(ctx, this.masterBus, padId);
  }

  getDeckMeterLevel(deckId: DeckId): number {
    const deck = this.decks[deckId];
    if (!deck.analyser || !deck.meterData || !deck.isPlaying) return 0;
    deck.analyser.getByteFrequencyData(deck.meterData);
    let sum = 0;
    for (let i = 0; i < deck.meterData.length; i++) {
      sum += deck.meterData[i];
    }
    const avg = sum / deck.meterData.length / 255;
    return Math.min(1, avg * 2.1);
  }

  startRecording(): boolean {
    this.ensureContext();
    if (!this.recordDest || typeof MediaRecorder === 'undefined') return false;
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') return false;

    this.recordedChunks = [];
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';

    try {
      this.mediaRecorder = new MediaRecorder(this.recordDest.stream, { mimeType });
    } catch {
      this.mediaRecorder = new MediaRecorder(this.recordDest.stream);
    }

    this.mediaRecorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) this.recordedChunks.push(ev.data);
    };
    this.mediaRecorder.start(250);
    return true;
  }

  stopRecording(): Promise<Blob | null> {
    return new Promise((resolve) => {
      const rec = this.mediaRecorder;
      if (!rec || rec.state === 'inactive') {
        resolve(null);
        return;
      }
      rec.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: rec.mimeType || 'audio/webm' });
        this.recordedChunks = [];
        this.mediaRecorder = null;
        resolve(blob);
      };
      rec.stop();
    });
  }

  getSnapshot(deckId: DeckId): DeckSnapshot {
    const d = this.decks[deckId];
    return {
      id: deckId,
      trackTitle: d.trackTitle,
      baseBpm: d.baseBpm,
      effectiveBpm: Math.round(d.baseBpm * this.getPlaybackRate(d) * 10) / 10,
      duration: d.buffer?.duration ?? 0,
      currentTime: this.getDeckTime(deckId),
      isPlaying: d.isPlaying,
      pitchPercent: d.settings.pitchPercent,
      loopBeats: d.settings.loopBeats,
      loopStart: d.loopStart,
      loopEnd: d.loopEnd,
      mainCue: d.mainCue,
      hotCues: [...d.hotCues],
      peaks: d.peaks,
      isLoading: d.isLoading,
    };
  }

  getDeckSettings(deckId: DeckId): DeckAudioSettings {
    return { ...this.decks[deckId].settings };
  }

  getMixerState() {
    return {
      crossfader: this.crossfader,
      masterVolume: this.masterVolume,
      echoEnabled: this.echoEnabled,
      reverbEnabled: this.reverbEnabled,
      fxWetAmount: this.fxWetAmount,
    };
  }
}

export const djEngine = new DjAudioEngine();
