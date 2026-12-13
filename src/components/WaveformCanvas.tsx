import React, { useEffect, useRef } from 'react';
import { DeckId } from '../audio/types';

interface WaveformCanvasProps {
  deckId: DeckId;
  peaks: Float32Array;
  duration: number;
  currentTime: number;
  loopStart: number | null;
  loopEnd: number | null;
  hotCues: (number | null)[];
  mainCue: number;
  isLoading: boolean;
  onSeek: (timeSec: number) => void;
}

export const WaveformCanvas: React.FC<WaveformCanvasProps> = ({
  deckId,
  peaks,
  duration,
  currentTime,
  loopStart,
  loopEnd,
  hotCues,
  mainCue,
  isLoading,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  const activeColor = deckId === 'A' ? '#e040fb' : '#f5b727';
  const unplayedColor = deckId === 'A' ? '#4a2b7a' : '#4a3a22';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 420;
    const height = canvas.clientHeight || 58;
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = '#0c0618';
    ctx.fillRect(0, 0, width, height);

    // Center baseline
    ctx.strokeStyle = 'rgba(155, 77, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();

    if (isLoading) {
      ctx.fillStyle = '#a699c7';
      ctx.font = '600 11px "Noto Sans Khmer", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Generating waveform...', width / 2, height / 2);
      ctx.restore();
      return;
    }

    const progress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
    const playheadX = progress * width;

    // Loop highlight region
    if (
      duration > 0 &&
      loopStart !== null &&
      loopEnd !== null &&
      loopEnd > loopStart
    ) {
      const lx1 = (loopStart / duration) * width;
      const lx2 = (loopEnd / duration) * width;
      ctx.fillStyle = 'rgba(41, 230, 255, 0.18)';
      ctx.fillRect(lx1, 0, Math.max(2, lx2 - lx1), height);
      ctx.strokeStyle = '#29e6ff';
      ctx.lineWidth = 1;
      ctx.strokeRect(lx1, 0.5, Math.max(2, lx2 - lx1), height - 1);
    }

    // Waveform bars
    const count = peaks.length;
    if (count > 0) {
      const barStep = width / count;
      const barWidth = Math.max(1.2, barStep * 0.68);
      for (let i = 0; i < count; i++) {
        const x = i * barStep;
        const amp = Math.max(0.06, peaks[i]);
        const barH = amp * (height - 10);
        const y = (height - barH) / 2;
        ctx.fillStyle = x <= playheadX ? activeColor : unplayedColor;
        ctx.fillRect(x, y, barWidth, barH);
      }
    }

    // Main cue marker
    if (duration > 0 && mainCue > 0) {
      const cx = (mainCue / duration) * width;
      ctx.fillStyle = '#29e6ff';
      ctx.fillRect(cx - 1, 0, 2, height);
    }

    // Hot cue markers
    if (duration > 0) {
      hotCues.forEach((cue, idx) => {
        if (cue === null) return;
        const cx = (cue / duration) * width;
        ctx.fillStyle = '#f5b727';
        ctx.fillRect(cx - 1, 0, 2, height);
        ctx.fillRect(cx - 5, 0, 10, 11);
        ctx.fillStyle = '#140b00';
        ctx.font = '700 8px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(String(idx + 1), cx, 1.5);
      });
    }

    // Playhead needle
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.max(0, Math.min(width - 2, playheadX - 1)), 0, 2, height);

    ctx.restore();
  }, [peaks, duration, currentTime, loopStart, loopEnd, hotCues, mainCue, isLoading, activeColor, unplayedColor]);

  const seekFromEvent = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas || duration <= 0) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(ratio * duration);
  };

  return (
    <canvas
      ref={canvasRef}
      aria-label={`Deck ${deckId} waveform seek bar`}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        seekFromEvent(e.clientX);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) {
          seekFromEvent(e.clientX);
        }
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      className="h-[58px] w-full cursor-pointer rounded-md border border-[#2b1b4d] bg-[#0c0618] touch-none"
    />
  );
};
