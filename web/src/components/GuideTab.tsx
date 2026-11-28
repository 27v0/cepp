import { useEffect, useRef, useState } from 'react';
import { ArrowUp, CalendarDays, Map as MapIcon, SquarePen, X } from 'lucide-react';
import type { FieldPack, GuideMessage, InferenceOrigin, Landmark } from '../types/cepp';
import { HybridThinkingIndicator } from './HybridThinkingIndicator';
import { starterTemplates, startersHybrid } from '../services/hybridAI';

interface GuideTabProps {
  pack: FieldPack;
  messages: GuideMessage[];
  isLoading: boolean;
  effectiveOnline: boolean;
  onDeviceReady: boolean;
  pendingPrompt?: string | null;
  onConsumePendingPrompt: () => void;
  onSendMessage: (question: string, forceCloud: boolean) => Promise<void>;
  onClearHistory: () => Promise<void>;
  onClose: () => void;
  onShowOnMap?: (title: string, stops: Landmark[]) => void;
  /** Arriving from the Discover feed: open on the starter questions even if there is history */
  freshStart?: boolean;
  /** Places watched in Discover, longest first: starters are written about these */
  seenPlaces?: Landmark[];
  simulateOffline?: boolean;
}

/** Full name, local name, first two words ("Love Valley"), or a long first word ("Derinkuyu"); short generic words never match alone. */
function keysFor(l: Landmark): string[] {
  const w = l.name.split('(')[0].trim().split(/\s+/);
  return [l.name.split('(')[0].trim(), l.localName, w.slice(0, 2).join(' '), ...(w[0].length >= 7 ? [w[0]] : [])];
}

/** Places from the city file that an answer names, in the order it names them. */
function placesIn(text: string, pack: FieldPack): Landmark[] {
  const t = text.toLowerCase();
  return pack.landmarks
    .map((l) => ({ l, i: Math.min(...keysFor(l).map((n) => { const k = t.indexOf(n.toLowerCase()); return k < 0 ? Infinity : k; })) }))
    .filter((x) => x.i !== Infinity)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.l);
}

function FormattedText({ text }: { text: string }) {
  // Models sometimes emit a lone bullet marker followed by the text on the next line(s)
  const normalized = text.replace(/^\s*[-*•]\s*\n+\s*/gm, '- ');
  const lines = normalized.split('\n');
  return (
    <div className="space-y-1.5 text-[15px] leading-relaxed text-[var(--ink)]">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        const isBullet = /^[-*•]\s+/.test(trimmed);
        const content = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : trimmed;
        const parts = content.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
        const rendered = parts.map((part, j) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={j} className="font-semibold">
                {part.slice(2, -2)}
              </strong>
            );
          }
          if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
            return (
              <em key={j} className="italic">
                {part.slice(1, -1)}
              </em>
            );
          }
          return <span key={j}>{part}</span>;
        });

        return isBullet ? (
          <div key={i} className="flex gap-2 pl-1">
            <span className="text-[var(--red)]">•</span>
            <p className="flex-1">{rendered}</p>
          </div>
        ) : (
          <p key={i}>{rendered}</p>
        );
      })}
    </div>
  );
}

const ORIGIN = {
  on_device: { label: 'On-device', led: 'led-on' },
  in_cloud: { label: 'Cloud', led: 'led-amber' },
  local_cache: { label: 'Saved city pack', led: 'led-off' },
} as const;

function OriginMeta({ source, latencyMs }: { source?: InferenceOrigin; latencyMs?: number }) {
  if (!source) return null;
  const o = ORIGIN[source];
  return (
    <div className="font-label mt-3 inline-flex items-center gap-1.5 text-[9px] text-[var(--muted)]">
      <span className={`led ${o.led}`} />
      {o.label}
      {latencyMs ? <span className="font-mono normal-case tracking-normal">· {(latencyMs / 1000).toFixed(1)}s</span> : null}
    </div>
  );
}

export function GuideTab({
  pack,
  messages,
  isLoading,
  effectiveOnline,
  onDeviceReady,
  pendingPrompt,
  onConsumePendingPrompt,
  onSendMessage,
  onClearHistory,
  onClose,
  onShowOnMap,
  freshStart,
  seenPlaces = [],
  simulateOffline,
}: GuideTabProps) {
  const [aiStarters, setAiStarters] = useState<string[] | null>(null);
  const seenKey = seenPlaces.map((l) => l.id).join(',');
  useEffect(() => {
    setAiStarters(null);
    if (!seenKey) return;
    let live = true;
    startersHybrid(pack, seenPlaces, simulateOffline).then((q) => live && setAiStarters(q)).catch(() => {});
    return () => {
      live = false;
    };
  }, [seenKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [fresh, setFresh] = useState(!!freshStart);
  const [input, setInput] = useState('');
  const [planMode, setPlanMode] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (pendingPrompt) {
      setInput(pendingPrompt);
      onConsumePendingPrompt();
    }
  }, [pendingPrompt, onConsumePendingPrompt]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isLoading]);

  const forceCloud = planMode && effectiveOnline;
  const engine = !effectiveOnline
    ? onDeviceReady
      ? ORIGIN.on_device
      : ORIGIN.local_cache
    : onDeviceReady
      ? ORIGIN.on_device
      : ORIGIN.in_cloud;

  const suggestions = aiStarters ?? (seenPlaces.length ? starterTemplates(seenPlaces) : null) ??
    (pack.id === 'cappadocia-tr'
      ? [
          'Where do locals eat testi kebab?',
          'Best spot for sunrise balloons tomorrow?',
          'I have 3 hours, what should I see?',
          'Is Derinkuyu worth it with kids?',
        ]
      : [
          `What should I see first in ${pack.destination}?`,
          `Where do locals eat in ${pack.destination}?`,
          `I have half a day, plan it for me`,
        ]);

  const send = async (text: string) => {
    const t = text.trim();
    if (!t || isLoading) return;
    setFresh(false);
    setInput('');
    await onSendMessage(t, forceCloud);
  };

  return (
    <div className="flex min-h-[100dvh] flex-col">
      {/* Minimal top bar: close, who you're talking to, new chat */}
      <div className="sticky top-0 z-20 -mx-4 flex items-center justify-between gap-3 bg-[var(--paper)]/90 px-4 pb-2 pt-[max(env(safe-area-inset-top),12px)] backdrop-blur sm:-mx-6 sm:px-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--rule)] hover:border-[var(--ink)]"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="min-w-0 text-center">
          <div className="truncate text-[15px] font-semibold leading-tight">Your friend in {pack.destination}</div>
          <div className="font-label mt-0.5 inline-flex items-center gap-1.5 text-[8px] text-[var(--muted)]">
            <span className={`led ${engine.led}`} /> {engine.label}
          </div>
        </div>
        <button
          type="button"
          onClick={onClearHistory}
          disabled={messages.length === 0}
          aria-label="New conversation"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--rule)] hover:border-[var(--ink)] disabled:opacity-0"
        >
          <SquarePen className="h-[18px] w-[18px]" />
        </button>
      </div>

      {/* Conversation */}
      <div className="flex-1 pb-6 pt-4">
        {messages.length === 0 || fresh ? (
          <div className="flex min-h-[55dvh] flex-col justify-end">
            <div className="grid grid-cols-2 gap-2">
              {suggestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => send(q)}
                  className="panel rounded-[18px] px-3.5 py-3 text-left text-[13px] font-medium leading-snug hover:border-[var(--ink)]"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {messages.map((msg) =>
              msg.role === 'user' ? (
                <div key={msg.id} className="ml-auto w-fit max-w-[85%] rounded-[22px] bg-[var(--ink)] px-4 py-2.5 text-[15px] leading-snug text-white">
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                </div>
              ) : (
                <div key={msg.id}>
                  {msg.isDeepPlan && <div className="font-label mb-2 text-[9px] text-[var(--red)]">Day plan</div>}
                  <FormattedText text={msg.text} />
                  {(() => {
                    const stops = onShowOnMap ? placesIn(msg.text, pack) : [];
                    return stops.length > 0 ? (
                      <button type="button" onClick={() => onShowOnMap!(stops.length > 1 ? 'From our chat' : stops[0].name, stops)} className="mt-3 inline-flex h-9 items-center gap-2 rounded-full border border-[var(--rule)] px-3.5 text-xs font-semibold">
                        <MapIcon className="h-3.5 w-3.5" /> Show {stops.length > 1 ? `${stops.length} places` : 'it'} on the map
                      </button>
                    ) : null;
                  })()}
                  <OriginMeta source={msg.inferenceSource} latencyMs={msg.latencyMs} />
                </div>
              )
            )}
          </div>
        )}

        {isLoading && (
          <div className="mt-5">
            <HybridThinkingIndicator
              destination={pack.destination}
              mode={forceCloud ? 'cloud' : !effectiveOnline ? 'on_device_offline' : onDeviceReady ? 'on_device_online' : 'cloud'}
            />
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer — the only thing at the bottom */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
        className="sticky bottom-0 z-20 -mx-4 bg-gradient-to-t from-[var(--paper)] via-[var(--paper)] to-transparent px-4 pb-[max(env(safe-area-inset-bottom),14px)] pt-4 sm:-mx-6 sm:px-6"
      >
        <div className="rounded-[26px] border border-[var(--rule)] bg-[var(--card)] p-2 shadow-[0_10px_30px_rgba(0,0,0,0.10)] focus-within:border-[var(--ink)]">
          <label className="block">
            <span className="sr-only">Message your friend</span>
            <textarea
              rows={1}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              placeholder={forceCloud ? 'Plan my day around…' : `Ask about ${pack.destination}…`}
              className="block max-h-[140px] w-full resize-none bg-transparent px-2.5 pt-1.5 text-[16px] leading-snug outline-none placeholder:text-[var(--muted)]"
            />
          </label>
          <div className="mt-1 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPlanMode((m) => !m)}
              disabled={!effectiveOnline}
              aria-pressed={planMode}
              title="Plan my day uses the cloud for a longer, detailed plan"
              className={`font-label inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[9px] transition disabled:opacity-40 ${
                forceCloud ? 'bg-[var(--red)] text-white' : 'border border-[var(--rule)] text-[var(--muted)]'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" /> Plan my day
            </button>
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              aria-label="Send"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--ink)] text-white disabled:opacity-25"
            >
              <ArrowUp className="h-5 w-5" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
