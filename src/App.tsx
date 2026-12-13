import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Disc3,
  Download,
  Headphones,
  Radio,
  Sliders,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import { djEngine } from './audio/djEngine';
import {
  DeckId,
  DEMO_TRACKS,
  DemoTrackSpec,
  SAMPLER_PADS,
  SamplerPadId,
} from './audio/types';
import { DeckPanel } from './components/DeckPanel';
import { CenterMixer } from './components/CenterMixer';

interface UploadedTrackItem {
  id: string;
  title: string;
  file: File;
}

export default function App() {
  const [, setTick] = useState(0);
  const [meterA, setMeterA] = useState(0);
  const [meterB, setMeterB] = useState(0);
  const [activePad, setActivePad] = useState<SamplerPadId | null>(null);
  const [automixActive, setAutomixActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [uploadedTracks, setUploadedTracks] = useState<UploadedTrackItem[]>([]);

  const automixTimerRef = useRef<number | null>(null);
  const padTimeoutRef = useRef<number | null>(null);

  const forceUpdate = useCallback(() => {
    setTick((t) => (t + 1) % 100000);
  }, []);

  // Initialize built-in demo decks and subscribe to engine updates
  useEffect(() => {
    const unsub = djEngine.subscribe(forceUpdate);
    void djEngine.initDemoDecks();
    return () => {
      unsub();
    };
  }, [forceUpdate]);

  // Real-time animation frame for playheads, waveforms, and VU meters
  useEffect(() => {
    let rafId = 0;
    const loop = () => {
      const snapA = djEngine.getSnapshot('A');
      const snapB = djEngine.getSnapshot('B');
      if (snapA.isPlaying || snapB.isPlaying) {
        setTick((t) => (t + 1) % 100000);
        setMeterA(djEngine.getDeckMeterLevel('A'));
        setMeterB(djEngine.getDeckMeterLevel('B'));
      } else {
        setMeterA((prev) => (prev > 0.01 ? prev * 0.78 : 0));
        setMeterB((prev) => (prev > 0.01 ? prev * 0.78 : 0));
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Recording elapsed timer
  useEffect(() => {
    if (!isRecording) return;
    const interval = window.setInterval(() => {
      setRecSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRecording]);

  // Clean up automix timer & blob URL on unmount
  useEffect(() => {
    return () => {
      if (automixTimerRef.current) window.clearInterval(automixTimerRef.current);
      if (padTimeoutRef.current) window.clearTimeout(padTimeoutRef.current);
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const handleTriggerSampler = useCallback((padId: SamplerPadId) => {
    djEngine.triggerSampler(padId);
    setActivePad(padId);
    if (padTimeoutRef.current) window.clearTimeout(padTimeoutRef.current);
    padTimeoutRef.current = window.setTimeout(() => setActivePad(null), 150);
  }, []);

  // Keyboard shortcuts 1-8 for sampler pads
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const idx = parseInt(e.key, 10) - 1;
      if (idx >= 0 && idx < SAMPLER_PADS.length) {
        handleTriggerSampler(SAMPLER_PADS[idx].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTriggerSampler]);

  const handleLoadFile = async (deckId: DeckId, file: File) => {
    await djEngine.loadFileToDeck(deckId, file);
    setUploadedTracks((prev) => {
      const exists = prev.some((item) => item.title === file.name);
      if (exists) return prev;
      return [{ id: `${Date.now()}-${file.name}`, title: file.name, file }, ...prev].slice(0, 6);
    });
  };

  const handleAutomix = () => {
    if (automixActive && automixTimerRef.current) {
      window.clearInterval(automixTimerRef.current);
      automixTimerRef.current = null;
      setAutomixActive(false);
      return;
    }

    const snapA = djEngine.getSnapshot('A');
    const snapB = djEngine.getSnapshot('B');
    const { crossfader } = djEngine.getMixerState();

    // Determine target deck
    let targetDeck: DeckId = 'B';
    if (snapB.isPlaying && !snapA.isPlaying) {
      targetDeck = 'A';
    } else if (snapA.isPlaying && !snapB.isPlaying) {
      targetDeck = 'B';
    } else {
      targetDeck = crossfader < 0.5 ? 'B' : 'A';
    }

    const startXf = crossfader;
    const endXf = targetDeck === 'B' ? 1 : 0;

    // Sync BPM & start target deck before crossfading
    djEngine.syncDeck(targetDeck);
    djEngine.playDeck(targetDeck);

    setAutomixActive(true);
    const durationMs = 3400;
    const startTime = performance.now();

    automixTimerRef.current = window.setInterval(() => {
      const elapsed = performance.now() - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Smooth S-curve transition
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const nextXf = startXf + (endXf - startXf) * eased;
      djEngine.setCrossfader(nextXf);

      if (t >= 1) {
        if (automixTimerRef.current) {
          window.clearInterval(automixTimerRef.current);
          automixTimerRef.current = null;
        }
        setAutomixActive(false);
      }
    }, 30);
  };

  const handleToggleRecord = async () => {
    if (!isRecording) {
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(null);
      }
      const started = djEngine.startRecording();
      if (started) {
        setRecSeconds(0);
        setIsRecording(true);
      }
    } else {
      const blob = await djEngine.stopRecording();
      setIsRecording(false);
      if (blob && blob.size > 0) {
        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
      }
    }
  };

  const snapA = djEngine.getSnapshot('A');
  const snapB = djEngine.getSnapshot('B');
  const settingsA = djEngine.getDeckSettings('A');
  const settingsB = djEngine.getDeckSettings('B');
  const mixer = djEngine.getMixerState();

  const formatRecTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const loadLibraryDemo = (deck: DeckId, spec: DemoTrackSpec) => {
    void djEngine.loadDemoTrack(deck, spec);
  };

  return (
    <div className="min-h-screen px-3 py-3 md:px-5 md:py-4">
      <div className="mx-auto max-w-[1360px] rounded-2xl border border-[#382463] bg-[#120b21]/95 p-3.5 shadow-[0_16px_48px_rgba(0,0,0,0.72)] md:p-4">
        {/* Top Studio Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#382463] pb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#9b4dff]/60 bg-[#1e1436] text-[#f5b727]">
              <Headphones className="h-5 w-5" />
            </div>
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h1 className="font-display text-lg font-extrabold tracking-wide text-white whitespace-nowrap">
                DJ STUDIO PRO
              </h1>
              <span className="text-xs font-semibold text-[#f5b727] whitespace-nowrap">
                Royal Edition
              </span>
              <span aria-hidden="true" className="hidden text-xs text-[#4a3776] sm:inline">
                ·
              </span>
              <span className="hidden text-xs text-[#a699c7] sm:inline whitespace-nowrap">
                Dual Deck Audio Engine
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAutomix}
              className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5b727] ${
                automixActive
                  ? 'border-[#c79bff] bg-[#9b4dff] text-white'
                  : 'border-[#382463] bg-[#1e1436] text-[#f6f2ff] hover:border-[#9b4dff]'
              }`}
            >
              <Zap className="h-3.5 w-3.5 shrink-0 text-[#f5b727]" />
              <span>{automixActive ? 'MIXING...' : 'AUTOMIX'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleRecord}
              className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5b727] ${
                isRecording
                  ? 'border-[#ff758f] bg-[#d91e36] text-white'
                  : 'border-[#382463] bg-[#1e1436] text-[#f6f2ff] hover:border-[#ff758f]'
              }`}
            >
              <Radio className="h-3.5 w-3.5 shrink-0" />
              <span className="font-mono-num">
                {isRecording ? `REC ${formatRecTime(recSeconds)}` : 'REC'}
              </span>
            </button>

            {recordedUrl && !isRecording && (
              <a
                href={recordedUrl}
                download={`dj-studio-mix-${Date.now()}.webm`}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#f5b727] bg-[#f5b727]/15 px-3 py-1.5 text-xs font-bold text-[#f5b727] transition hover:bg-[#f5b727] hover:text-[#140b00]"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>SAVE MIX</span>
              </a>
            )}

            <div className="flex min-h-[38px] items-center gap-2 rounded-lg border border-[#382463] bg-[#150e26] px-3 py-1.5">
              <Volume2 className="h-4 w-4 shrink-0 text-[#f5b727]" />
              <span className="text-xs font-bold text-[#f5b727] whitespace-nowrap">
                MASTER
              </span>
              <input
                type="range"
                aria-label="Master Volume"
                min={0}
                max={1}
                step={0.01}
                value={mixer.masterVolume}
                onChange={(e) => djEngine.setMasterVolume(parseFloat(e.target.value))}
                className="studio-slider w-20 text-[#f5b727] sm:w-24"
              />
              <span className="font-mono-num w-8 text-right text-[11px] text-[#a699c7]">
                {Math.round(mixer.masterVolume * 100)}%
              </span>
            </div>
          </div>
        </header>

        {/* Main Dual-Deck + Center Mixer Grid */}
        <main className="mt-3.5 grid grid-cols-1 gap-3.5 lg:grid-cols-[1.25fr_0.9fr_1.25fr]">
          <DeckPanel
            deckId="A"
            snapshot={snapA}
            settings={settingsA}
            onLoadFile={(file) => void handleLoadFile('A', file)}
            onTogglePlay={() => djEngine.togglePlay('A')}
            onCue={() => djEngine.triggerMainCue('A')}
            onHotCue={(idx, clear) => djEngine.triggerHotCue('A', idx, clear)}
            onLoop={(beats) => djEngine.setAutoLoop('A', beats)}
            onPitch={(p) => djEngine.setPitch('A', p)}
            onTap={() => djEngine.tapTempo('A')}
            onSync={() => djEngine.syncDeck('A')}
            onSeek={(sec) => djEngine.seekDeck('A', sec)}
            onNudge={(delta) => djEngine.nudgeDeck('A', delta)}
          />

          <CenterMixer
            settingsA={settingsA}
            settingsB={settingsB}
            crossfader={mixer.crossfader}
            meterA={meterA}
            meterB={meterB}
            onEqChange={(deck, band, db) => djEngine.setDeckEq(deck, band, db)}
            onFilterChange={(deck, freq) => djEngine.setDeckFilter(deck, freq)}
            onVolumeChange={(deck, vol) => djEngine.setDeckVolume(deck, vol)}
            onCrossfaderChange={(val) => djEngine.setCrossfader(val)}
          />

          <DeckPanel
            deckId="B"
            snapshot={snapB}
            settings={settingsB}
            onLoadFile={(file) => void handleLoadFile('B', file)}
            onTogglePlay={() => djEngine.togglePlay('B')}
            onCue={() => djEngine.triggerMainCue('B')}
            onHotCue={(idx, clear) => djEngine.triggerHotCue('B', idx, clear)}
            onLoop={(beats) => djEngine.setAutoLoop('B', beats)}
            onPitch={(p) => djEngine.setPitch('B', p)}
            onTap={() => djEngine.tapTempo('B')}
            onSync={() => djEngine.syncDeck('B')}
            onSeek={(sec) => djEngine.seekDeck('B', sec)}
            onNudge={(delta) => djEngine.nudgeDeck('B', delta)}
          />
        </main>

        {/* Bottom Studio Rack: Master FX | Sampler Pads | Track Library */}
        <section
          aria-label="FX, Sampler, and Track Library"
          className="mt-3.5 grid grid-cols-1 gap-3.5 lg:grid-cols-[1fr_1.45fr_1.15fr]"
        >
          {/* Master Audio FX */}
          <div className="flex flex-col justify-between rounded-xl border border-[#382463] bg-[#150e26] p-3.5">
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="inline-flex items-center gap-1.5 font-display text-xs font-extrabold tracking-wide text-[#f5b727]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>MASTER AUDIO FX</span>
                </h2>
                <span className="text-[11px] text-[#a699c7]">Bus Insert</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => djEngine.setFx({ echo: !mixer.echoEnabled })}
                  className={`min-h-[42px] rounded-lg border px-2 py-2 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f5b727] ${
                    mixer.echoEnabled
                      ? 'border-[#c79bff] bg-[#9b4dff] text-white'
                      : 'border-[#382463] bg-[#1e1436] text-[#f6f2ff] hover:border-[#9b4dff]'
                  }`}
                >
                  ECHO DELAY
                </button>
                <button
                  type="button"
                  onClick={() => djEngine.setFx({ reverb: !mixer.reverbEnabled })}
                  className={`min-h-[42px] rounded-lg border px-2 py-2 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f5b727] ${
                    mixer.reverbEnabled
                      ? 'border-[#c79bff] bg-[#9b4dff] text-white'
                      : 'border-[#382463] bg-[#1e1436] text-[#f6f2ff] hover:border-[#9b4dff]'
                  }`}
                >
                  SPACE REVERB
                </button>
              </div>
            </div>

            <div className="mt-3 rounded-lg border border-[#2b1b4d] bg-[#100920] p-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold">
                <span className="text-[#a699c7]">WET / DRY MIX</span>
                <span className="font-mono-num font-bold text-[#9b4dff]">
                  {Math.round(mixer.fxWetAmount * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Master FX Wet Dry Mix"
                min={0}
                max={1}
                step={0.01}
                value={mixer.fxWetAmount}
                onChange={(e) => djEngine.setFx({ wet: parseFloat(e.target.value) })}
                className="studio-slider w-full text-[#9b4dff]"
              />
            </div>
          </div>

          {/* 8-Pad DJ Sampler */}
          <div className="rounded-xl border border-[#382463] bg-[#150e26] p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 font-display text-xs font-extrabold tracking-wide text-[#f5b727]">
                <Sliders className="h-3.5 w-3.5" />
                <span>DJ SAMPLER PADS</span>
              </h2>
              <span className="text-[11px] text-[#a699c7]">
                សំឡេងរំពង · Keys 1–8
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SAMPLER_PADS.map((pad) => {
                const isHit = activePad === pad.id;
                return (
                  <button
                    key={pad.id}
                    type="button"
                    onPointerDown={() => handleTriggerSampler(pad.id)}
                    className={`flex min-h-[54px] flex-col items-center justify-center rounded-lg border px-2 py-2 text-center transition duration-75 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f5b727] ${
                      isHit
                        ? 'scale-95 border-[#fff176] bg-[#f5b727] text-[#140b00]'
                        : 'border-[#6a2fb8] bg-gradient-to-br from-[#271447] to-[#170b2b] text-white hover:border-[#9b4dff]'
                    }`}
                  >
                    <span className="text-[11px] font-extrabold tracking-wide">
                      {pad.label}
                    </span>
                    <span
                      className={`text-[10px] ${
                        isHit ? 'text-[#140b00]/80' : 'text-[#a699c7]'
                      }`}
                    >
                      {pad.khmerSub}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Track Library */}
          <div className="rounded-xl border border-[#382463] bg-[#150e26] p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 font-display text-xs font-extrabold tracking-wide text-[#f5b727]">
                <Disc3 className="h-3.5 w-3.5" />
                <span>STUDIO TRACKS</span>
              </h2>
              <span className="text-[11px] text-[#a699c7]">Load to A or B</span>
            </div>

            <div className="flex max-h-[146px] flex-col gap-1.5 overflow-y-auto pr-0.5">
              {uploadedTracks.map((ut) => (
                <div
                  key={ut.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#382463] bg-[#100920] px-2.5 py-1.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-[#29e6ff]">
                      {ut.title}
                    </div>
                    <div className="text-[10px] text-[#a699c7]">Local Audio</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void djEngine.loadFileToDeck('A', ut.file)}
                      className="min-h-[28px] rounded bg-[#e040fb] px-2 py-0.5 text-[11px] font-extrabold text-white transition hover:brightness-110"
                    >
                      A
                    </button>
                    <button
                      type="button"
                      onClick={() => void djEngine.loadFileToDeck('B', ut.file)}
                      className="min-h-[28px] rounded bg-[#f5b727] px-2 py-0.5 text-[11px] font-extrabold text-[#140b00] transition hover:brightness-110"
                    >
                      B
                    </button>
                  </div>
                </div>
              ))}

              {DEMO_TRACKS.map((track) => (
                <div
                  key={track.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#2b1b4d] bg-[#100920] px-2.5 py-1.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-[#e6deff]">
                      {track.title}
                    </div>
                    <div className="font-mono-num text-[10px] text-[#a699c7]">
                      {track.bpm.toFixed(1)} BPM · {track.durationSec}s
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => loadLibraryDemo('A', track)}
                      className="min-h-[28px] rounded bg-[#e040fb] px-2 py-0.5 text-[11px] font-extrabold text-white transition hover:brightness-110"
                    >
                      A
                    </button>
                    <button
                      type="button"
                      onClick={() => loadLibraryDemo('B', track)}
                      className="min-h-[28px] rounded bg-[#f5b727] px-2 py-0.5 text-[11px] font-extrabold text-[#140b00] transition hover:brightness-110"
                    >
                      B
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
