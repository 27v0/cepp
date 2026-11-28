import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowUpRight, CalendarDays, RotateCcw } from 'lucide-react';
import type { FieldPack, GuideMessage, InferenceOrigin } from '../types/cepp';
import { HybridThinkingIndicator } from './HybridThinkingIndicator';
import { CeppLogo } from './CeppLogo';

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
}: GuideTabProps) {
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

  const suggestions =
    pack.id === 'cappadocia-tr'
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
        ];

  const send = async (text: string) => {
    const t = text.trim();
    if (!t || isLoading) return;
    setInput('');
    await onSendMessage(t, forceCloud);
  };

  return (
    <div className="flex min-h-[calc(100dvh-11rem)] flex-col">
      {/* Friend header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <CeppLogo className="h-11 w-11 shrink-0 rounded-[12px]" variant="sky" />
          <div className="min-w-0">
            <div className="truncate text-[17px] font-semibold leading-tight">Your friend in {pack.destination}</div>
            <div className="font-label mt-0.5 inline-flex items-center gap-1.5 text-[9px] text-[var(--muted)]">
              <span className={`led ${engine.led}`} /> {engine.label}
            </div>
          </div>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            aria-label="Start a new conversation"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--rule)] text-[var(--muted)] hover:border-[var(--ink)] hover:text-[var(--ink)]"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Conversation */}
      <div className="flex-1 py-6">
        {messages.length === 0 ? (
          <div className="pt-6">
            <p className="font-editorial text-[38px] leading-[1.02]">
              Hey, I know {pack.destination} well.
              <span className="italic text-[var(--muted)]"> What are you in the mood for?</span>
            </p>
            <div className="mt-7 flex flex-col gap-2">
              {suggestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => send(q)}
                  className="panel group flex items-center justify-between gap-3 px-4 py-3.5 text-left text-sm font-medium hover:border-[var(--ink)]"
                >
                  <span>{q}</span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--muted)] group-hover:text-[var(--ink)]" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg) =>
              msg.role === 'user' ? (
                <div key={msg.id} className="ml-auto w-fit max-w-[85%] rounded-[22px] rounded-br-md bg-[var(--ink)] px-4 py-3 text-[15px] leading-snug text-white">
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                </div>
              ) : (
                <div key={msg.id} className="panel max-w-[92%] rounded-bl-md px-4 py-3.5">
                  {msg.isDeepPlan && <div className="font-label mb-2 text-[9px] text-[var(--red)]">Day plan</div>}
                  <FormattedText text={msg.text} />
                  <OriginMeta source={msg.inferenceSource} latencyMs={msg.latencyMs} />
                </div>
              )
            )}
          </div>
        )}

        {isLoading && (
          <div className="mt-4">
            <HybridThinkingIndicator
              destination={pack.destination}
              mode={forceCloud ? 'cloud' : !effectiveOnline ? 'on_device_offline' : onDeviceReady ? 'on_device_online' : 'cloud'}
            />
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer — sits just above the dock */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
        className="sticky bottom-[calc(max(env(safe-area-inset-bottom),12px)+76px)] z-20"
      >
        <div className="panel flex items-center gap-2 rounded-full p-1.5 pl-2 shadow-[0_10px_30px_rgba(0,0,0,0.12)]">
          <button
            type="button"
            onClick={() => setPlanMode((m) => !m)}
            disabled={!effectiveOnline}
            aria-pressed={planMode}
            title="Plan my day uses the cloud for a longer, detailed plan"
            className={`font-label inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-[9px] transition disabled:opacity-40 ${
              forceCloud ? 'bg-[var(--red)] text-white' : 'border border-[var(--rule)] text-[var(--muted)]'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" /> Plan
          </button>
          <label className="min-w-0 flex-1">
            <span className="sr-only">Message your friend</span>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={forceCloud ? 'Plan my day around…' : 'Ask anything…'}
              className="w-full bg-transparent px-1 text-[15px] outline-none placeholder:text-[var(--muted)]"
            />
          </label>
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            aria-label="Send"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] text-white disabled:opacity-30"
          >
            <ArrowUp className="h-5 w-5" />
          </button>
        </div>
      </form>
    </div>
  );
}
