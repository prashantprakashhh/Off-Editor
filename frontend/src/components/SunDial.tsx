// Draggable sun and moon dial along the left edge of the stage
import React, { useRef } from 'react';
import { MoonIcon, SunIcon } from './Icons';

interface SunDialProps {
  timeOfDay: number; // 0 = midnight, 0.5 = noon, 1 = midnight
  onChangeLive: (t: number) => void;
  onCommit: (t: number) => void;
}

export const SunDial: React.FC<SunDialProps> = ({ timeOfDay, onChangeLive, onCommit }) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const computeTimeFromClientY = (clientY: number): number => {
    const el = trackRef.current;
    if (!el) return timeOfDay;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    // Top = bright noon (0.5), middle = golden (0.75), bottom = night (0.08)
    return Number((0.5 - ratio * 0.44 + (ratio > 0.5 ? 0 : 0)).toFixed(3));
  };

  // Map timeOfDay (0.06..0.5..0.94) to knob vertical position 0..100%
  const daylight = Math.sin(Math.max(0, Math.min(1, timeOfDay)) * Math.PI);
  const knobPercent = Math.round((1 - daylight) * 100);
  const isDay = daylight > 0.35;

  const handlePointerDown = (e: React.PointerEvent) => {
    draggingRef.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const t = computeTimeFromClientY(e.clientY);
    onChangeLive(t);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    onChangeLive(computeTimeFromClientY(e.clientY));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    onCommit(computeTimeFromClientY(e.clientY));
  };

  return (
    <div className="sun-dial-wrap" aria-label="Time of day dial">
      <div
        ref={trackRef}
        className="sun-dial-track"
        role="slider"
        tabIndex={0}
        aria-label="Time of day"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(daylight * 100)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            onCommit(Math.min(0.5, timeOfDay + 0.08));
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            onCommit(Math.max(0.06, timeOfDay - 0.08));
          }
        }}
      >
        <div
          className={`sun-dial-knob ${isDay ? 'day' : 'night'}`}
          style={{ top: `${knobPercent}%` }}
          title={isDay ? 'Daytime — drag down for night' : 'Nighttime — drag up for day'}
        >
          {isDay ? <SunIcon size={20} /> : <MoonIcon size={20} />}
        </div>
      </div>
    </div>
  );
};
