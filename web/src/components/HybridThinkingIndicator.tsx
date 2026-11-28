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
          'No signal — waking on-device Gemini Nano...',
          `Reading cached ${destination} field pack locally...`,
          'Running 100% on your device (0 KB network · a few seconds)...',
          'Triangulating trails, landmarks & dead-zone notes...',
          'Polishing your offline answer...',
        ]
      : mode === 'on_device_online'
        ? [
            'Routing locally to on-device Gemini Nano...',
            `Scanning cached ${destination} landmarks & tips...`,
            'Generating on your device (0 KB cloud · a few seconds)...',
            'Structuring practical field guidance...',
          ]
        : [
            'Verifying Firebase App Check...',
            'Routing to Cloud Gemini 3.5 Flash...',
            `Synthesizing ${destination} itinerary & context...`,
            'Formatting your guide response...',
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
    <div className="inline-flex items-center gap-2.5 py-1 text-sm">
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full animate-pulse ${
          isLocal ? 'bg-emerald-500' : 'bg-blue-600'
        }`}
      />
      <span className="cepp-shimmer-text font-medium">{steps[stepIndex]}</span>
      <span className="font-mono text-[11px] text-[#9A9A9A]">{elapsedSec}s</span>
    </div>
  );
}
