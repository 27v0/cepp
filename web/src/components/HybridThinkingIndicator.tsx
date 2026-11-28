import { useEffect, useState } from 'react';

interface HybridThinkingIndicatorProps {
  mode: 'on_device_offline' | 'on_device_online' | 'cloud';
  destination: string;
}

export function HybridThinkingIndicator({
  mode,
  destination,
}: HybridThinkingIndicatorProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);

  const steps =
    mode === 'on_device_offline'
      ? [
          'No signal. Thinking on your phone…',
          `Checking my ${destination} notes…`,
          'Almost there…',
        ]
      : mode === 'on_device_online'
        ? [
            'Thinking on your device…',
            `Checking my ${destination} notes…`,
            'Almost there…',
          ]
        : [
            'Asking the cloud…',
            `Looking into ${destination}…`,
            'Putting it together…',
          ];

  useEffect(() => {
    const stepTimer = window.setInterval(() => {
      setStepIndex((i) => (i + 1) % steps.length);
    }, 2400);
    const secTimer = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => {
      window.clearInterval(stepTimer);
      window.clearInterval(secTimer);
    };
  }, [steps.length]);

  const isLocal = mode !== 'cloud';

  return (
    <div className="panel inline-flex items-center gap-2.5 rounded-bl-md px-4 py-3 text-sm">
      <span className={`led led-blink ${isLocal ? 'led-on' : 'led-amber'}`} />
      <span className="cepp-shimmer-text font-medium">{steps[stepIndex]}</span>
      <span className="font-mono text-[11px] text-[var(--muted)]">{elapsedSec}s</span>
    </div>
  );
}
