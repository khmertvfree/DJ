export type DeckId = 'A' | 'B';

export interface DemoTrackSpec {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  durationSec: number;
  genre: 'khmer-electro' | 'golden-house' | 'phnom-penh-trap' | 'royal-club';
}

export interface DeckAudioSettings {
  volume: number;
  hi: number;
  mid: number;
  low: number;
  filterFreq: number;
  pitchPercent: number;
  loopBeats: number; // 0 = off, 0.25, 0.5, 1, 2
}

export interface DeckSnapshot {
  id: DeckId;
  trackTitle: string;
  baseBpm: number;
  effectiveBpm: number;
  duration: number;
  currentTime: number;
  isPlaying: boolean;
  pitchPercent: number;
  loopBeats: number;
  loopStart: number | null;
  loopEnd: number | null;
  mainCue: number;
  hotCues: (number | null)[];
  peaks: Float32Array;
  isLoading: boolean;
}

export type SamplerPadId =
  | 'airhorn'
  | 'kick808'
  | 'clap'
  | 'laser'
  | 'riser'
  | 'subdrop'
  | 'hihat'
  | 'stab';

export interface SamplerPadInfo {
  id: SamplerPadId;
  label: string;
  khmerSub: string;
  keyHint: string;
}

export const DEMO_TRACKS: DemoTrackSpec[] = [
  {
    id: 'khmer-electro',
    title: 'Khmer Electro Beat (Demo)',
    artist: 'Studio Synth Engine',
    bpm: 131.0,
    durationSec: 44,
    genre: 'khmer-electro',
  },
  {
    id: 'golden-house',
    title: 'Golden Bassline House (Demo)',
    artist: 'Studio Synth Engine',
    bpm: 126.0,
    durationSec: 46,
    genre: 'golden-house',
  },
  {
    id: 'phnom-penh-trap',
    title: 'Phnom Penh Bass 140 (Demo)',
    artist: 'Studio Synth Engine',
    bpm: 140.0,
    durationSec: 42,
    genre: 'phnom-penh-trap',
  },
  {
    id: 'royal-club',
    title: 'Royal Club Groove (Demo)',
    artist: 'Studio Synth Engine',
    bpm: 128.0,
    durationSec: 45,
    genre: 'royal-club',
  },
];

export const SAMPLER_PADS: SamplerPadInfo[] = [
  { id: 'airhorn', label: 'AIRHORN', khmerSub: 'ស៊ីផ្លេ DJ', keyHint: '1' },
  { id: 'kick808', label: '808 KICK', khmerSub: 'ស្គរធំ', keyHint: '2' },
  { id: 'clap', label: 'CLUB CLAP', khmerSub: 'ទះដៃ', keyHint: '3' },
  { id: 'laser', label: 'LASER ZAP', khmerSub: 'ឡាស៊ែរ', keyHint: '4' },
  { id: 'riser', label: 'FX RISER', khmerSub: 'សំឡេងឡើង', keyHint: '5' },
  { id: 'subdrop', label: 'SUB DROP', khmerSub: 'បាសធ្លាក់', keyHint: '6' },
  { id: 'hihat', label: 'HAT ROLL', khmerSub: 'ស៊ីងរហ័ស', keyHint: '7' },
  { id: 'stab', label: 'SYNTH STAB', khmerSub: 'ភ្លេងចាក់', keyHint: '8' },
];
