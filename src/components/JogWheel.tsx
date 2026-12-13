import React, { useRef, useState } from 'react';
import { DeckId } from '../audio/types';

interface JogWheelProps {
  deckId: DeckId;
  effectiveBpm: number;
  pitchPercent: number;
  isPlaying: boolean;
  onNudge: (deltaSec: number) => void;
}

export const JogWheel: React.FC<JogWheelProps> = ({
  deckId,
  effectiveBpm,
  pitchPercent,
  isPlaying,
  onNudge,
}) => {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const lastAngleRef = useRef<number | null>(null);
  const [manualAngle, setManualAngle] = useState(0);
  const [isScratching, setIsScratching] = useState(false);

  const getPointerAngle = (clientX: number, clientY: number): number => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(clientY - cy, clientX - cx) * (180 / Math.PI);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsScratching(true);
    lastAngleRef.current = getPointerAngle(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScratching || lastAngleRef.current === null) return;
    const angle = getPointerAngle(e.clientX, e.clientY);
    let delta = angle - lastAngleRef.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    lastAngleRef.current = angle;

    setManualAngle((prev) => prev + delta);
    // 360 degrees = ~1.8s scrub sensitivity
    if (Math.abs(delta) > 0.4) {
      onNudge((delta / 360) * 1.8);
    }
  };

  const handlePointerUp = () => {
    setIsScratching(false);
    lastAngleRef.current = null;
  };

  const ringClass =
    deckId === 'A'
      ? 'border-[#9b4dff] shadow-[0_0_24px_rgba(155,77,255,0.32),inset_0_0_18px_#000]'
      : 'border-[#f5b727] shadow-[0_0_24px_rgba(245,183,39,0.24),inset_0_0_18px_#000]';

  const markerBg = deckId === 'A' ? 'bg-[#e040fb]' : 'bg-[#f5b727]';

  return (
    <div className="flex flex-col items-center gap-2 py-1">
      <div
        ref={wheelRef}
        role="slider"
        aria-label={`Deck ${deckId} Jog Wheel`}
        aria-valuenow={Math.round(effectiveBpm)}
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') onNudge(0.25);
          if (e.key === 'ArrowLeft') onNudge(-0.25);
        }}
        className={`relative flex h-36 w-36 cursor-grab items-center justify-center rounded-full border-4 bg-[radial-gradient(circle_at_35%_35%,#2b1b4e,#0c0618_72%)] transition-shadow active:cursor-grabbing touch-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5b727] ${ringClass}`}
      >
        {/* Rotating platter grooves & needle marker */}
        <div
          style={{ transform: `rotate(${manualAngle}deg)` }}
          className={`pointer-events-none absolute inset-1.5 rounded-full border border-white/10 ${
            isPlaying && !isScratching ? 'animate-vinyl' : ''
          }`}
        >
          <div className="absolute inset-3 rounded-full border border-white/5" />
          <div className="absolute inset-6 rounded-full border border-white/5" />
          <div
            className={`absolute left-1/2 top-1.5 h-4 w-1.5 -translate-x-1/2 rounded-full ${markerBg}`}
          />
        </div>

        {/* Center stationary readout */}
        <div className="pointer-events-none relative z-10 flex h-20 w-20 flex-col items-center justify-center rounded-full border border-[#382463] bg-[#100821]/95 shadow-inner">
          <span className="text-[10px] font-bold tracking-wider text-[#a699c7]">
            DECK {deckId}
          </span>
          <span className="font-mono-num text-base font-bold text-[#f5b727]">
            {effectiveBpm.toFixed(1)}
          </span>
          <span className="font-mono-num text-[10px] text-[#a699c7]">
            {pitchPercent >= 0 ? '+' : ''}
            {pitchPercent.toFixed(1)}%
          </span>
        </div>
      </div>
    </div>
  );
};
