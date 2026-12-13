import React, { useRef } from 'react';
import { FolderOpen, Play, Pause, RotateCcw } from 'lucide-react';
import { DeckAudioSettings, DeckId, DeckSnapshot } from '../audio/types';
import { WaveformCanvas } from './WaveformCanvas';
import { JogWheel } from './JogWheel';

interface DeckPanelProps {
  deckId: DeckId;
  snapshot: DeckSnapshot;
  settings: DeckAudioSettings;
  onLoadFile: (file: File) => void;
  onTogglePlay: () => void;
  onCue: () => void;
  onHotCue: (idx: number, clear: boolean) => void;
  onLoop: (beats: number) => void;
  onPitch: (pitch: number) => void;
  onTap: () => void;
  onSync: () => void;
  onSeek: (sec: number) => void;
  onNudge: (deltaSec: number) => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

const LOOP_OPTIONS = [
  { label: '1/4', beats: 0.25 },
  { label: '1/2', beats: 0.5 },
  { label: '1', beats: 1 },
  { label: '2', beats: 2 },
  { label: 'OFF', beats: 0 },
];

export const DeckPanel: React.FC<DeckPanelProps> = ({
  deckId,
  snapshot,
  settings,
  onLoadFile,
  onTogglePlay,
  onCue,
  onHotCue,
  onLoop,
  onPitch,
  onTap,
  onSync,
  onSeek,
  onNudge,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isA = deckId === 'A';
  const deckTagClass = isA
    ? 'bg-[#e040fb] text-white'
    : 'bg-[#f5b727] text-[#160f00]';

  return (
    <section
      aria-label={`Deck ${deckId}`}
      className="flex flex-col gap-3 rounded-xl border border-[#382463] bg-[#150e26] p-3.5"
    >
      {/* Track & Waveform Box */}
      <div className="rounded-lg border border-[#2b1b4d] bg-[#090512] p-2.5">
        <div className="mb-2 flex items-center justify-between gap-2 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`shrink-0 rounded px-2 py-0.5 font-display text-[11px] font-extrabold tracking-wide ${deckTagClass}`}
            >
              DECK {deckId}
            </span>
            <span className="truncate font-semibold text-[#e6deff]" title={snapshot.trackTitle}>
              {snapshot.trackTitle}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2 font-mono-num text-[11px]">
            <span className="font-bold text-[#f5b727]">
              {snapshot.effectiveBpm.toFixed(1)} BPM
            </span>
            <span aria-hidden="true" className="text-[#4a3776]">
              ·
            </span>
            <span className="text-[#a699c7]">
              {formatTime(snapshot.currentTime)} / {formatTime(snapshot.duration)}
            </span>
          </div>
        </div>

        <WaveformCanvas
          deckId={deckId}
          peaks={snapshot.peaks}
          duration={snapshot.duration}
          currentTime={snapshot.currentTime}
          loopStart={snapshot.loopStart}
          loopEnd={snapshot.loopEnd}
          hotCues={snapshot.hotCues}
          mainCue={snapshot.mainCue}
          isLoading={snapshot.isLoading}
          onSeek={onSeek}
        />
      </div>

      {/* Load / Tap / Sync / Pitch Row */}
      <div className="grid grid-cols-[auto_auto_auto_1fr] items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onLoadFile(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#9c27b0] bg-gradient-to-br from-[#6a1b9a] to-[#4a148c] px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5b727]"
        >
          <FolderOpen className="h-3.5 w-3.5 shrink-0" />
          <span>បញ្ចូលភ្លេង</span>
        </button>

        <button
          type="button"
          onClick={onTap}
          title="Tap repeatedly to set BPM"
          className="min-h-[38px] whitespace-nowrap rounded-lg border border-[#382463] bg-[#1e1436] px-2.5 py-1.5 text-xs font-bold text-[#f6f2ff] transition hover:border-[#9b4dff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5b727]"
        >
          TAP
        </button>

        <button
          type="button"
          onClick={onSync}
          title="Sync BPM to opposite deck"
          className="min-h-[38px] whitespace-nowrap rounded-lg border border-[#382463] bg-[#1e1436] px-2.5 py-1.5 text-xs font-bold text-[#29e6ff] transition hover:border-[#29e6ff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5b727]"
        >
          SYNC
        </button>

        <div className="flex flex-col rounded-lg border border-[#382463] bg-[#0d071a] px-2.5 py-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[#a699c7]">PITCH</span>
            <button
              type="button"
              onClick={() => onPitch(0)}
              title="Reset pitch to 0%"
              className="font-mono-num font-bold text-[#f5b727] hover:underline"
            >
              {settings.pitchPercent >= 0 ? '+' : ''}
              {settings.pitchPercent.toFixed(1)}%
            </button>
          </div>
          <input
            type="range"
            aria-label={`Deck ${deckId} Pitch`}
            min={-8}
            max={8}
            step={0.1}
            value={settings.pitchPercent}
            onDoubleClick={() => onPitch(0)}
            onChange={(e) => onPitch(parseFloat(e.target.value))}
            className="studio-slider mt-1 w-full text-[#f5b727]"
          />
        </div>
      </div>

      {/* Jog Wheel */}
      <JogWheel
        deckId={deckId}
        effectiveBpm={snapshot.effectiveBpm}
        pitchPercent={settings.pitchPercent}
        isPlaying={snapshot.isPlaying}
        onNudge={onNudge}
      />

      {/* Auto Loop Controls */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-[#a699c7]">AUTO LOOP (ចង្វាក់វិល)</span>
          <span className="font-mono-num font-bold text-[#29e6ff]">
            {snapshot.loopBeats > 0 ? `${snapshot.loopBeats} BEAT` : 'OFF'}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {LOOP_OPTIONS.map((opt) => {
            const isActive = snapshot.loopBeats === opt.beats;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => onLoop(opt.beats)}
                className={`min-h-[34px] rounded-md border text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f5b727] ${
                  isActive
                    ? 'border-[#ffe082] bg-[#f5b727] text-[#160f00]'
                    : 'border-[#35235e] bg-[#1b1130] text-[#e4dcff] hover:border-[#9b4dff]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Hot Cues */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-[#a699c7]">HOT CUES</span>
          <span className="text-[#a699c7]">Shift + Click to clear</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {snapshot.hotCues.map((cueTime, idx) => {
            const isSet = cueTime !== null;
            return (
              <button
                key={idx}
                type="button"
                onClick={(e) => onHotCue(idx, e.shiftKey)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onHotCue(idx, true);
                }}
                className={`flex min-h-[36px] flex-col items-center justify-center rounded-md border px-1 py-1 text-[11px] font-bold transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f5b727] ${
                  isSet
                    ? 'border-[#ce93d8] bg-[#7b1fa2] text-white'
                    : 'border-[#8e24aa]/60 bg-[#3b1338] text-[#e4dcff] hover:border-[#e040fb]'
                }`}
              >
                <span>CUE {idx + 1}</span>
                {isSet && (
                  <span className="font-mono-num text-[9px] text-[#ffe082]">
                    {formatTime(cueTime)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Transport Controls */}
      <div className="grid grid-cols-[1fr_1.65fr] gap-2 pt-0.5">
        <button
          type="button"
          onClick={onCue}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#6a38b8] bg-[#281542] px-3 py-2 text-sm font-extrabold text-white transition hover:border-[#9b4dff] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5b727]"
        >
          <RotateCcw className="h-4 w-4 shrink-0" />
          <span>CUE</span>
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          disabled={snapshot.isLoading}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-extrabold transition active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5b727] ${
            snapshot.isPlaying
              ? 'border-[#ffd54f] bg-gradient-to-br from-[#ff8f00] to-[#ff6d00] text-[#140b00]'
              : 'border-[#d18aff] bg-gradient-to-br from-[#9c27b0] to-[#651fff] text-white hover:brightness-110'
          }`}
        >
          {snapshot.isPlaying ? (
            <>
              <Pause className="h-4 w-4 shrink-0 fill-current" />
              <span>PAUSE</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4 shrink-0 fill-current" />
              <span>PLAY</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
};
