import { DemoTrackSpec, SamplerPadId } from './types';

function createNoiseBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function scheduleKick(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  time: number,
  punchFreq = 145,
  endFreq = 42,
  decay = 0.28,
  gainAmount = 0.9
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(punchFreq, time);
  osc.frequency.exponentialRampToValueAtTime(endFreq, time + 0.065);
  osc.frequency.exponentialRampToValueAtTime(34, time + decay);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainAmount, time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + decay + 0.02);
}

function scheduleSnareOrClap(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  time: number,
  isClap = false
) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = isClap ? 'bandpass' : 'highpass';
  filter.frequency.setValueAtTime(isClap ? 1350 : 900, time);
  filter.Q.value = isClap ? 1.4 : 0.7;

  const gain = ctx.createGain();
  const dur = isClap ? 0.16 : 0.18;
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(isClap ? 0.42 : 0.36, time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  src.start(time);
  src.stop(time + dur + 0.02);

  if (!isClap) {
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(190, time);
    body.frequency.exponentialRampToValueAtTime(95, time + 0.08);
    bodyGain.gain.setValueAtTime(0.32, time);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
    body.connect(bodyGain);
    bodyGain.connect(dest);
    body.start(time);
    body.stop(time + 0.12);
  }
}

function scheduleHiHat(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  time: number,
  open = false,
  gainAmount = 0.16
) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(7500, time);

  const gain = ctx.createGain();
  const dur = open ? 0.19 : 0.045;
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainAmount, time + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  src.connect(hp);
  hp.connect(gain);
  gain.connect(dest);
  src.start(time);
  src.stop(time + dur + 0.02);
}

function scheduleBassNote(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  time: number,
  freq: number,
  dur: number,
  cutoff = 620,
  gainAmount = 0.34
) {
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, time);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff * 1.4, time);
  filter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.45), time + dur);
  filter.Q.value = 3.2;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainAmount, time + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + dur + 0.02);
}

function scheduleLeadNote(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  time: number,
  freq: number,
  dur: number,
  type: OscillatorType = 'triangle',
  gainAmount = 0.22
) {
  const osc = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc.type = type;
  osc2.type = 'sine';
  osc.frequency.setValueAtTime(freq, time);
  osc2.frequency.setValueAtTime(freq * 1.004, time);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(3400, time);
  filter.frequency.exponentialRampToValueAtTime(900, time + dur);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainAmount, time + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  osc.connect(filter);
  osc2.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  osc.start(time);
  osc2.start(time);
  osc.stop(time + dur + 0.02);
  osc2.stop(time + dur + 0.02);
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export async function synthesizeDemoTrack(spec: DemoTrackSpec): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const beatDur = 60 / spec.bpm;
  const totalBeats = Math.floor(spec.durationSec / beatDur);
  const actualDuration = totalBeats * beatDur;
  const ctx = new OfflineAudioContext(2, Math.floor(sampleRate * actualDuration), sampleRate);

  const masterComp = ctx.createDynamicsCompressor();
  masterComp.threshold.value = -10;
  masterComp.knee.value = 12;
  masterComp.ratio.value = 4;
  masterComp.attack.value = 0.003;
  masterComp.release.value = 0.16;

  const masterGain = ctx.createGain();
  masterGain.gain.value = 0.85;
  masterComp.connect(masterGain);
  masterGain.connect(ctx.destination);

  const noiseBuf = createNoiseBuffer(ctx, 0.35);

  // Pentatonic & club scales
  const khmerScale = [62, 64, 67, 69, 72, 74, 76, 79]; // D minor pentatonic bright
  const houseBassProg = [36, 36, 39, 41, 36, 36, 43, 41];
  const trapBassProg = [33, 33, 33, 36, 38, 38, 36, 33];
  const clubLeadProg = [69, 72, 74, 76, 72, 74, 79, 76];

  const totalSteps = totalBeats * 4; // 16th-note grid

  for (let step = 0; step < totalSteps; step++) {
    const t = step * (beatDur / 4);
    const barStep = step % 16;
    const barIndex = Math.floor(step / 16);
    const isDrop = barIndex % 4 !== 0;

    if (spec.genre === 'khmer-electro') {
      // 4-on-the-floor driving kick
      if (barStep % 4 === 0) {
        scheduleKick(ctx, masterComp, t, 155, 44, 0.25, 0.92);
      }
      // Snappy clap on 2 & 4
      if (barStep === 4 || barStep === 12) {
        scheduleSnareOrClap(ctx, masterComp, noiseBuf, t, true);
      }
      // Offbeat open hats + 16th groove
      if (barStep % 4 === 2) {
        scheduleHiHat(ctx, masterComp, noiseBuf, t, true, 0.2);
      } else if (barStep % 2 === 1) {
        scheduleHiHat(ctx, masterComp, noiseBuf, t, false, 0.11);
      }
      // Rolling off-beat bass
      if (barStep % 4 === 2 || (isDrop && barStep % 4 === 3)) {
        const root = barIndex % 2 === 0 ? 38 : 41;
        scheduleBassNote(ctx, masterComp, t, midiToFreq(root), beatDur * 0.22, 780, 0.38);
      }
      // Khmer pentatonic electro lead riff
      const riffPattern = [0, -1, 2, 3, -1, 4, 2, -1, 5, -1, 4, 3, 2, -1, 1, 0];
      const noteIdx = riffPattern[barStep];
      if (noteIdx >= 0 && (isDrop || barStep % 2 === 0)) {
        const midi = khmerScale[(noteIdx + (barIndex % 2)) % khmerScale.length];
        scheduleLeadNote(ctx, masterComp, t, midiToFreq(midi), beatDur * 0.34, 'sawtooth', 0.16);
      }
    } else if (spec.genre === 'golden-house') {
      if (barStep % 4 === 0) {
        scheduleKick(ctx, masterComp, t, 138, 45, 0.28, 0.88);
      }
      if (barStep === 4 || barStep === 12) {
        scheduleSnareOrClap(ctx, masterComp, noiseBuf, t, true);
      }
      if (barStep % 4 === 2) {
        scheduleHiHat(ctx, masterComp, noiseBuf, t, true, 0.19);
      } else if (barStep % 2 === 0) {
        scheduleHiHat(ctx, masterComp, noiseBuf, t, false, 0.08);
      }
      // Syncopated deep house bass
      const bassHits = [0, 3, 6, 8, 11, 14];
      if (bassHits.includes(barStep)) {
        const note = houseBassProg[barIndex % houseBassProg.length];
        scheduleBassNote(ctx, masterComp, t, midiToFreq(note), beatDur * 0.36, 520, 0.42);
      }
      // Warm chord stabs on offbeats
      if (barStep === 2 || barStep === 10 || (isDrop && barStep === 14)) {
        const root = houseBassProg[barIndex % houseBassProg.length] + 24;
        [0, 3, 7].forEach((interval) => {
          scheduleLeadNote(ctx, masterComp, t, midiToFreq(root + interval), beatDur * 0.42, 'triangle', 0.11);
        });
      }
    } else if (spec.genre === 'phnom-penh-trap') {
      // Half-time trap kick
      if (barStep === 0 || barStep === 6 || barStep === 10 || (barIndex % 2 === 1 && barStep === 14)) {
        scheduleKick(ctx, masterComp, t, 125, 36, 0.42, 0.95);
        const subNote = trapBassProg[barIndex % trapBassProg.length];
        scheduleBassNote(ctx, masterComp, t, midiToFreq(subNote), beatDur * 0.7, 260, 0.48);
      }
      // Snare on beat 3 (barStep 8)
      if (barStep === 8) {
        scheduleSnareOrClap(ctx, masterComp, noiseBuf, t, false);
      }
      // Fast trap hats + rolls
      if (barStep % 2 === 0 || (barStep >= 12 && isDrop)) {
        scheduleHiHat(ctx, masterComp, noiseBuf, t, false, barStep >= 12 ? 0.16 : 0.11);
      }
      // Pluck melody
      if (barStep === 0 || barStep === 3 || barStep === 6 || barStep === 12) {
        const note = khmerScale[(barStep + barIndex) % khmerScale.length];
        scheduleLeadNote(ctx, masterComp, t, midiToFreq(note), beatDur * 0.28, 'square', 0.1);
      }
    } else {
      // royal-club
      if (barStep % 4 === 0) {
        scheduleKick(ctx, masterComp, t, 150, 46, 0.24, 0.9);
      }
      if (barStep === 4 || barStep === 12) {
        scheduleSnareOrClap(ctx, masterComp, noiseBuf, t, true);
      }
      if (barStep % 2 === 1) {
        scheduleHiHat(ctx, masterComp, noiseBuf, t, barStep % 4 === 2, 0.14);
      }
      if (barStep % 2 === 0) {
        const bass = 33 + ((barIndex % 4 === 2) ? 5 : barIndex % 4 === 3 ? 7 : 0);
        scheduleBassNote(ctx, masterComp, t, midiToFreq(bass), beatDur * 0.25, 700, 0.34);
      }
      if (barStep % 2 === 0 && isDrop) {
        const note = clubLeadProg[(barStep / 2 + barIndex) % clubLeadProg.length];
        scheduleLeadNote(ctx, masterComp, t, midiToFreq(note), beatDur * 0.24, 'sawtooth', 0.14);
      }
    }
  }

  return ctx.startRendering();
}

export function extractWaveformPeaks(buffer: AudioBuffer, bucketCount = 220): Float32Array {
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
  const peaks = new Float32Array(bucketCount);
  const step = Math.max(1, Math.floor(ch0.length / bucketCount));

  for (let i = 0; i < bucketCount; i++) {
    const start = i * step;
    const end = Math.min(ch0.length, start + step);
    let maxVal = 0;
    // Stride inside large buckets for instant UI responsiveness
    const stride = Math.max(1, Math.floor((end - start) / 64));
    for (let j = start; j < end; j += stride) {
      const val = Math.max(Math.abs(ch0[j]), Math.abs(ch1[j]));
      if (val > maxVal) maxVal = val;
    }
    peaks[i] = Math.min(1, maxVal);
  }
  return peaks;
}

export function detectBpmFromBuffer(buffer: AudioBuffer): number {
  const data = buffer.getChannelData(0);
  const sr = buffer.sampleRate;
  // Analyze up to 30 seconds from start/middle
  const maxSamples = Math.min(data.length, sr * 30);
  const windowSize = Math.floor(sr * 0.02); // 20ms energy frames
  const frameCount = Math.floor(maxSamples / windowSize);
  if (frameCount < 50) return 128;

  const energies = new Float32Array(frameCount);
  for (let i = 0; i < frameCount; i++) {
    let sum = 0;
    const offset = i * windowSize;
    for (let j = 0; j < windowSize; j += 4) {
      const s = data[offset + j];
      sum += s * s;
    }
    energies[i] = sum;
  }

  // Onset flux
  const onsets = new Float32Array(frameCount);
  for (let i = 1; i < frameCount; i++) {
    onsets[i] = Math.max(0, energies[i] - energies[i - 1]);
  }

  // Autocorrelation over BPM range 80..165
  const fps = sr / windowSize;
  let bestBpm = 128;
  let bestScore = -1;

  for (let bpm = 80; bpm <= 165; bpm += 0.5) {
    const lag = Math.round((60 / bpm) * fps);
    let score = 0;
    for (let i = 0; i < frameCount - lag; i++) {
      score += onsets[i] * onsets[i + lag];
    }
    if (score > bestScore) {
      bestScore = score;
      bestBpm = bpm;
    }
  }

  return Math.round(bestBpm * 10) / 10;
}

export function triggerSamplerSound(
  ctx: AudioContext,
  dest: AudioNode,
  padId: SamplerPadId
): void {
  const now = ctx.currentTime;
  const noiseBuf = createNoiseBuffer(ctx, 0.9);

  switch (padId) {
    case 'airhorn': {
      [392, 493.88, 587.33].forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq * 0.96, now);
        osc.frequency.linearRampToValueAtTime(freq, now + 0.04);
        osc.frequency.setValueAtTime(freq, now + 0.42);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 0.62);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
        gain.gain.setValueAtTime(0.18, now + 0.42);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.68);
      });
      break;
    }
    case 'kick808': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.55);
      gain.gain.setValueAtTime(0.95, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.6);
      break;
    }
    case 'clap': {
      [0, 0.014, 0.028].forEach((offset, idx) => {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1400;
        bp.Q.value = 1.2;
        const gain = ctx.createGain();
        const dur = idx === 2 ? 0.24 : 0.03;
        gain.gain.setValueAtTime(0.45, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
        src.connect(bp);
        bp.connect(gain);
        gain.connect(dest);
        src.start(now + offset);
        src.stop(now + offset + dur + 0.02);
      });
      break;
    }
    case 'laser': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1900, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.26);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.3);
      break;
    }
    case 'riser': {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 3.5;
      bp.frequency.setValueAtTime(250, now);
      bp.frequency.exponentialRampToValueAtTime(4800, now + 0.85);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.linearRampToValueAtTime(0.42, now + 0.78);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(dest);
      src.start(now);
      src.stop(now + 0.92);
      break;
    }
    case 'subdrop': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.85);
      gain.gain.setValueAtTime(0.85, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.92);
      break;
    }
    case 'hihat': {
      [0, 0.06, 0.12, 0.18, 0.24].forEach((offset, idx) => {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 8200;
        const gain = ctx.createGain();
        const peak = 0.14 + idx * 0.04;
        gain.gain.setValueAtTime(peak, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
        src.connect(hp);
        hp.connect(gain);
        gain.connect(dest);
        src.start(now + offset);
        src.stop(now + offset + 0.065);
      });
      break;
    }
    case 'stab': {
      [261.63, 311.13, 392.0, 466.16].forEach((freq) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(3200, now);
        filter.frequency.exponentialRampToValueAtTime(520, now + 0.35);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.4);
      });
      break;
    }
  }
}
