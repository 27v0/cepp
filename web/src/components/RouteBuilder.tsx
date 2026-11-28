import { useState } from 'react';
import { ArrowUpRight, Clock, Compass, Loader2, Sparkles } from 'lucide-react';
import type { FieldPack, InferenceOrigin } from '../types/cepp';
import { askHybridGuide } from '../services/hybridAI';
import { HybridThinkingIndicator } from './HybridThinkingIndicator';

interface RouteBuilderProps {
  pack: FieldPack;
  effectiveOnline: boolean;
  onDeviceReady: boolean;
  simulateOffline: boolean;
  onOpenInGuide: (prompt: string) => void;
}

const DURATIONS = ['2 hours', 'Half day', 'Full day', '2 days'];
const VIBES = ['Sunset & Views', 'History & Underground', 'Valley Hikes', 'Quiet & Hidden'];

export function RouteBuilder({
  pack,
  effectiveOnline,
  onDeviceReady,
  simulateOffline,
  onOpenInGuide,
}: RouteBuilderProps) {
  const [duration, setDuration] = useState(DURATIONS[1]);
  const [vibe, setVibe] = useState(VIBES[0]);
  const [loading, setLoading] = useState(false);
  const [routeResult, setRouteResult] = useState<{
    text: string;
    modelLabel: string;
    latencyMs: number;
    source: InferenceOrigin;
  } | null>(null);

  const handleBuildRoute = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const prompt = `A traveler in ${pack.destination} asks: "Where should we go?"
Constraints: Duration = ${duration}, Interest = ${vibe}.
Build a practical stop-by-stop route using the cached sites in ${pack.destination}. For each stop include: suggested order, time to spend, why it fits, and whether there is a cell signal dead-zone warning. Keep it crisp and scannable.`;

      const res = await askHybridGuide(pack, prompt, [], {
        forceCloud: duration === '2 days' && effectiveOnline,
        simulateOffline,
      });

      setRouteResult({
        text: res.text,
        modelLabel: res.modelLabel,
        latencyMs: res.latencyMs,
        source: res.inferenceSource,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="rounded-[24px] border border-[#EBEBEB] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6A6A6A]">
            <Compass className="h-3.5 w-3.5 text-[#222222]" />
            <span>Smart Hybrid Route Planner</span>
          </div>
          <h2 className="mt-1 text-2xl font-bold tracking-[-0.03em] text-[#222222]">
            Where should we go in {pack.destination}?
          </h2>
          <p className="mt-1 text-sm text-[#6A6A6A]">
            Pick your available time and mood — Cepp builds a stop-by-stop route with dead-zone
            warnings, even offline.
          </p>
        </div>
      </div>

      {/* Tactile Pill Pickers */}
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#222222]">
            <Clock className="h-3.5 w-3.5" />
            <span>How much time do you have?</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {DURATIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDuration(d)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  duration === d
                    ? 'bg-[#222222] text-white'
                    : 'border border-[#DDDDDD] bg-white text-[#484848] hover:border-[#222222]'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#222222]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>What’s your vibe?</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {VIBES.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVibe(v)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  vibe === v
                    ? 'bg-[#222222] text-white'
                    : 'border border-[#DDDDDD] bg-white text-[#484848] hover:border-[#222222]'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0F0F0] pt-5">
        <span className="text-xs text-[#6A6A6A]">
          {duration === '2 days' && effectiveOnline
            ? 'Routes to Cloud Gemini 3.5 Flash for multi-day planning.'
            : 'Prefers On-Device Gemini Nano with automatic cloud fallback.'}
        </span>

        <button
          type="button"
          onClick={handleBuildRoute}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-full bg-[#222222] px-6 py-2.5 text-xs font-semibold text-white transition hover:bg-[#3A3A3A] disabled:opacity-45"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          <span>Build my route</span>
        </button>
      </div>

      {loading && (
        <div className="mt-5">
          <HybridThinkingIndicator
            destination={pack.destination}
            mode={
              duration === '2 days' && effectiveOnline
                ? 'cloud'
                : !effectiveOnline
                  ? 'on_device_offline'
                  : onDeviceReady
                    ? 'on_device_online'
                    : 'cloud'
            }
          />
        </div>
      )}

      {routeResult && !loading && (
        <div className="mt-6 space-y-3 rounded-2xl bg-[#F7F7F7] p-5">
          <div className="space-y-1.5 text-sm leading-relaxed text-[#222222] whitespace-pre-wrap">
            {routeResult.text.replace(/\*\*/g, '')}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E6E6] pt-3">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#6A6A6A]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  routeResult.source === 'on_device'
                    ? 'bg-emerald-500'
                    : routeResult.source === 'in_cloud'
                      ? 'bg-blue-600'
                      : 'bg-[#6A6A6A]'
                }`}
              />
              {routeResult.modelLabel} · {routeResult.latencyMs}ms
            </span>

            <button
              type="button"
              onClick={() =>
                onOpenInGuide(
                  `Customize my ${duration} "${vibe}" route in ${pack.destination} — what should I change if I don't have a car?`
                )
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#222222] hover:opacity-70"
            >
              <span>Refine in Pocket Guide</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
