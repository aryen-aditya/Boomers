import { useRef, useState } from 'react';

interface TouchJoystickProps {
  onMove: (vec: { x: number; y: number }) => void;
}

const MAX_R = 36;

export default function TouchJoystick({ onMove }: TouchJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  function updateFrom(clientX: number, clientY: number) {
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MAX_R);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 0 ? Math.cos(angle) * clamped : 0;
    const ky = dist > 0 ? Math.sin(angle) * clamped : 0;
    setKnob({ x: kx, y: ky });
    onMove({ x: kx / MAX_R, y: ky / MAX_R });
  }

  return (
    <div
      ref={baseRef}
      onPointerDown={(e) => {
        e.preventDefault();
        pointerRef.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFrom(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerRef.current !== e.pointerId) return;
        e.preventDefault();
        updateFrom(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerRef.current !== e.pointerId) return;
        pointerRef.current = null;
        setKnob({ x: 0, y: 0 });
        onMove({ x: 0, y: 0 });
      }}
      onPointerCancel={(e) => {
        if (pointerRef.current !== e.pointerId) return;
        pointerRef.current = null;
        setKnob({ x: 0, y: 0 });
        onMove({ x: 0, y: 0 });
      }}
      aria-label="Virtual movement joystick"
      className="touch-game-surface relative w-24 h-24 rounded-full bg-slate-900/75 border-2 border-slate-600/70 backdrop-blur-sm flex items-center justify-center shadow-lg"
    >
      <div className="w-14 h-14 rounded-full border border-slate-700/60 pointer-events-none" />
      <div
        className="w-10 h-10 rounded-full bg-amber-400/95 border-2 border-white shadow-md pointer-events-none"
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
      />
    </div>
  );
}
