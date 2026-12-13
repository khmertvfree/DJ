import React from 'react';
import { DeckAudioSettings, DeckId } from '../audio/types';

interface CenterMixerProps {
  settingsA: DeckAudioSettings;
  settingsB: DeckAudioSettings;
  crossfader: number;
  meterA: number;
  meterB: number;
  onEqChange: (deck: DeckId, band: 'hi' | 'mid' | 'low', db: number) => void;
  onFilterChange: (deck: DeckId, freq: number) => void;
  onVolumeChange: (deck: DeckId, vol: number) => void;
  onCrossfaderChange: (val: number) => void;
}

const EQ_BANDS: { key: 'hi' | 'mid' | 'low'; label: string }[] = [
  { key: 'hi', label: 'HI' },
  { key: 'mid', label: 'MID' },
  { key: 'low', label: 'LOW' },
];

export const CenterMixer: React.FC<CenterMixerProps> = ({
  settingsA,
  settingsB,
  crossfader,
  meterA,
  meterB,
  onEqChange,
  onFilterChange,
  onVolumeChange,
  onCrossfaderChange,
}) => {
  const formatFilter = (freq: number) =>
    freq >= 1000 ? `${(freq / 1000).toFixed(1)}k` : `${Math.round(freq)}Hz`;

  return (
    <section
      aria-label="2-Channel Studio Mixer"
      className="flex flex-col justify-between gap-3 rounded-xl border border-[#382463] bg-[#150e26] p-3.5"
    >
      <h2 className="text-center font-display text-xs font-extrabold tracking-wider text-[#f5b727]">
        2-CHANNEL STUDIO MIXER
      </h2>

      {/* EQ + Level Meters */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2.5">
        {/* Channel A EQ */}
        <div className="flex flex-col gap-2">
          {EQ_BANDS.map((b) => (
            <div
              key={`A-${b.key}`}
              className="rounded-lg border border-[#2b1b4d] bg-[#100920] px-2 py-1.5 text-center"
            >
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold">
                <span className="text-[#a699c7]">A {b.label}</span>
                <button
                  type="button"
                  onClick={() => onEqChange('A', b.key, 0)}
                  className="font-mono-num text-[#e040fb] hover:underline"
                  title="Reset EQ to 0 dB"
                >
                  {settingsA[b.key] > 0 ? '+' : ''}
                  {settingsA[b.key].toFixed(0)}dB
                </button>
              </div>
              <input
                type="range"
                aria-label={`Deck A ${b.label} EQ`}
                min={-12}
                max={12}
                step={0.5}
                value={settingsA[b.key]}
                onDoubleClick={() => onEqChange('A', b.key, 0)}
                onChange={(e) => onEqChange('A', b.key, parseFloat(e.target.value))}
                className="studio-slider w-full text-[#9b4dff]"
              />
            </div>
          ))}

          <div className="rounded-lg border border-[#2b1b4d] bg-[#100920] px-2 py-1.5 text-center">
            <div className="mb-1 flex items-center justify-between text-[10px] font-bold">
              <span className="text-[#a699c7]">FILTER A</span>
              <button
                type="button"
                onClick={() => onFilterChange('A', 18000)}
                className="font-mono-num text-[#29e6ff] hover:underline"
                title="Reset Filter A"
              >
                {formatFilter(settingsA.filterFreq)}
              </button>
            </div>
            <input
              type="range"
              aria-label="Deck A Filter"
              min={200}
              max={18000}
              step={50}
              value={settingsA.filterFreq}
              onDoubleClick={() => onFilterChange('A', 18000)}
              onChange={(e) => onFilterChange('A', parseFloat(e.target.value))}
              className="studio-slider w-full text-[#29e6ff]"
            />
          </div>
        </div>

        {/* Center Live VU Meters */}
        <div className="flex flex-col items-center justify-between rounded-lg border border-[#2b1b4d] bg-[#090512] px-2.5 py-2.5">
          <div className="flex h-44 items-end gap-2">
            <div className="flex h-full w-3 items-end overflow-hidden rounded-full bg-[#1b1130]">
              <div
                style={{ height: `${Math.max(4, Math.round(meterA * 100))}%` }}
                className="w-full rounded-full bg-gradient-to-t from-[#00e676] via-[#ffea00] to-[#ff1744] transition-[height] duration-75"
              />
            </div>
            <div className="flex h-full w-3 items-end overflow-hidden rounded-full bg-[#1b1130]">
              <div
                style={{ height: `${Math.max(4, Math.round(meterB * 100))}%` }}
                className="w-full rounded-full bg-gradient-to-t from-[#00e676] via-[#ffea00] to-[#ff1744] transition-[height] duration-75"
              />
            </div>
          </div>
          <div className="mt-1.5 flex gap-2.5 font-mono-num text-[10px] font-bold">
            <span className="text-[#e040fb]">A</span>
            <span className="text-[#f5b727]">B</span>
          </div>
        </div>

        {/* Channel B EQ */}
        <div className="flex flex-col gap-2">
          {EQ_BANDS.map((b) => (
            <div
              key={`B-${b.key}`}
              className="rounded-lg border border-[#2b1b4d] bg-[#100920] px-2 py-1.5 text-center"
            >
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold">
                <span className="text-[#a699c7]">B {b.label}</span>
                <button
                  type="button"
                  onClick={() => onEqChange('B', b.key, 0)}
                  className="font-mono-num text-[#f5b727] hover:underline"
                  title="Reset EQ to 0 dB"
                >
                  {settingsB[b.key] > 0 ? '+' : ''}
                  {settingsB[b.key].toFixed(0)}dB
                </button>
              </div>
              <input
                type="range"
                aria-label={`Deck B ${b.label} EQ`}
                min={-12}
                max={12}
                step={0.5}
                value={settingsB[b.key]}
                onDoubleClick={() => onEqChange('B', b.key, 0)}
                onChange={(e) => onEqChange('B', b.key, parseFloat(e.target.value))}
                className="studio-slider w-full text-[#f5b727]"
              />
            </div>
          ))}

          <div className="rounded-lg border border-[#2b1b4d] bg-[#100920] px-2 py-1.5 text-center">
            <div className="mb-1 flex items-center justify-between text-[10px] font-bold">
              <span className="text-[#a699c7]">FILTER B</span>
              <button
                type="button"
                onClick={() => onFilterChange('B', 18000)}
                className="font-mono-num text-[#29e6ff] hover:underline"
                title="Reset Filter B"
              >
                {formatFilter(settingsB.filterFreq)}
              </button>
            </div>
            <input
              type="range"
              aria-label="Deck B Filter"
              min={200}
              max={18000}
              step={50}
              value={settingsB.filterFreq}
              onDoubleClick={() => onFilterChange('B', 18000)}
              onChange={(e) => onFilterChange('B', parseFloat(e.target.value))}
              className="studio-slider w-full text-[#29e6ff]"
            />
          </div>
        </div>
      </div>

      {/* Channel Volume Faders */}
      <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#2b1b4d] bg-[#100920] p-2.5">
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] font-bold">
            <span className="text-[#e040fb]">VOL A</span>
            <span className="font-mono-num text-[#a699c7]">
              {Math.round(settingsA.volume * 100)}%
            </span>
          </div>
          <input
            type="range"
            aria-label="Deck A Volume"
            min={0}
            max={1}
            step={0.01}
            value={settingsA.volume}
            onChange={(e) => onVolumeChange('A', parseFloat(e.target.value))}
            className="studio-slider w-full text-[#29e6ff]"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] font-bold">
            <span className="text-[#f5b727]">VOL B</span>
            <span className="font-mono-num text-[#a699c7]">
              {Math.round(settingsB.volume * 100)}%
            </span>
          </div>
          <input
            type="range"
            aria-label="Deck B Volume"
            min={0}
            max={1}
            step={0.01}
            value={settingsB.volume}
            onChange={(e) => onVolumeChange('B', parseFloat(e.target.value))}
            className="studio-slider w-full text-[#29e6ff]"
          />
        </div>
      </div>

      {/* Crossfader */}
      <div className="rounded-lg border border-[#382463] bg-[#0d071a] p-2.5">
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-extrabold">
          <span className="text-[#e040fb]">DECK A</span>
          <button
            type="button"
            onClick={() => onCrossfaderChange(0.5)}
            className="text-[#a699c7] hover:text-white"
            title="Center Crossfader"
          >
            CROSSFADER
          </button>
          <span className="text-[#f5b727]">DECK B</span>
        </div>
        <input
          type="range"
          aria-label="Crossfader"
          min={0}
          max={1}
          step={0.01}
          value={crossfader}
          onDoubleClick={() => onCrossfaderChange(0.5)}
          onChange={(e) => onCrossfaderChange(parseFloat(e.target.value))}
          className="studio-slider w-full text-[#f5b727]"
        />
      </div>
    </section>
  );
};
