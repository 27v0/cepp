import { useEffect, useRef, useState, type ReactNode } from 'react';

interface HoldButtonProps {
  onConfirm: () => void;
  holdMs?: number;
  className?: string;
  label: string;
  children: ReactNode;
}

/**
 * Press-and-hold to fire, like a physical emergency button: a ring fills while held,
 * releasing early cancels. Keyboard users confirm with Enter/Space (already deliberate).
 */
export function HoldButton({ onConfirm, holdMs = 900, className = '', label, children }: HoldButtonProps) {
  const [pct, setPct] = useState(0);
  const raf = useRef<number | null>(null);
  const start = useRef(0);

  const stop = () => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    setPct(0);
  };

  const tick = () => {
    const p = Math.min(1, (performance.now() - start.current) / holdMs);
    setPct(p);
    if (p >= 1) {
      navigator.vibrate?.([20, 40, 20]);
      stop();
      onConfirm();
      return;
    }
    raf.current = requestAnimationFrame(tick);
  };

  useEffect(() => stop, []);

  return (
    <button
      type="button"
      aria-label={`${label} (press and hold)`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = performance.now();
        raf.current = requestAnimationFrame(tick);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onConfirm();
        }
      }}
      className={`relative select-none touch-none ${className}`}
      style={{
        background:
          pct > 0
            ? `conic-gradient(#fff ${pct * 360}deg, transparent 0) border-box`
            : undefined,
      }}
    >
      {children}
    </button>
  );
}
