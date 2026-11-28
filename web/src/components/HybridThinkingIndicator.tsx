import { useEffect, useState } from 'react';
import { Cloud, Cpu } from 'lucide-react';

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
          'No signal detected — switching to on-device Gemini Nano...',
          `Reading your cached ${destination} field pack locally...`,
          'Running 100% on your device (0 KB network · may take a few seconds)...',
          'Triangulating trails, landmarks & dead-zone notes...',
          'Polishing your offline answer...',
        ]
      : mode === 'on_device_online'
        ? [
            'Routing locally via Firebase AI Logic (On-Device Gemini Nano)...',
            `Scanning cached ${destination} landmarks & tips...`,
            'Generating on your device (zero cloud latency & cost · a few seconds)...',
            'Structuring practical field guidance...',
          ]
        : [
            'Verifying Firebase App Check token...',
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
    <div className="inline-flex max-w-[90%] flex-col gap-1.5 rounded-2xl border border-[#EBEBEB] bg-[#F8F8F8] px-4 py-3 text-xs">
      <div className="flex items-center gap-2 font-medium text-[#222222]">
        <span
          className={`inline-flex h-5 w-5 items-center justify-center rounded-full ${
            isLocal ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'
          }`}
        >
          {isLocal ? (
            <Cpu className="h-3 w-3 animate-pulse" />
          ) : (
            <Cloud className="h-3 w-3 animate-pulse" />
          )}
        </span>
        <span className="transition-opacity duration-300">{steps[stepIndex]}</span>
      </div>
      <div className="flex items-center gap-2 pl-7 font-mono text-[10px] text-[#6A6A6A]">
        <span>
          {mode === 'on_device_offline'
            ? 'Offline · Local AI'
            : mode === 'on_device_online'
              ? 'On-Device · Gemini Nano'
              : 'Cloud · Gemini 3.5 Flash'}
        </span>
        <span>·</span>
        <span>{elapsedSec}s</span>
      </div>
    </div>
  );
}
