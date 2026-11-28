import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Send } from 'lucide-react';
import type { FieldPack, GuideMessage, InferenceOrigin } from '../types/cepp';
import { HybridThinkingIndicator } from './HybridThinkingIndicator';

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
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-[#222222]">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        const isBullet = /^[-*•]\s+/.test(trimmed);
        const content = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : trimmed;
        const parts = content.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
        const rendered = parts.map((part, j) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={j} className="font-semibold text-[#121212]">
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
            <span className="text-[#757575]">•</span>
            <p className="flex-1">{rendered}</p>
          </div>
        ) : (
          <p key={i}>{rendered}</p>
        );
      })}
    </div>
  );
}

function OriginMeta({
  source,
  modelLabel,
  latencyMs,
}: {
  source?: InferenceOrigin;
  modelLabel?: string;
  latencyMs?: number;
}) {
  if (!source) return null;

  const dotColor =
    source === 'on_device'
      ? 'bg-emerald-500'
      : source === 'in_cloud'
        ? 'bg-blue-600'
        : 'bg-[#757575]';

  return (
    <div className="inline-flex items-center gap-2 font-mono text-[11px] text-[#6E6E6E]">
      <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
      <span>{modelLabel || source}</span>
      {latencyMs ? <span>· {latencyMs}ms</span> : null}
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
  const [forceCloud, setForceCloud] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (pendingPrompt) {
      setInput(pendingPrompt);
      onConsumePendingPrompt();
    }
  }, [pendingPrompt, onConsumePendingPrompt]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const quickPrompts =
    pack.id === 'cappadocia-tr'
      ? [
          'Why did Derinkuyu have rolling stone doors?',
          'Best sunset route in Rose & Red Valley?',
          'No signal in Ihlara Valley — how far to Belisırma?',
          'Build a 2-day backup itinerary if balloons cancel',
        ]
      : [
          `What are the essential sites in ${pack.destination}?`,
          `Any offline safety or dead-zone notes for ${pack.destination}?`,
          `Plan a balanced 1-day walking route in ${pack.destination}`,
        ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput('');
    await onSendMessage(trimmed, forceCloud && effectiveOnline);
  };

  return (
    <div className="flex h-[calc(100vh-14.5rem)] min-h-[500px] flex-col overflow-hidden rounded-2xl border border-[#E6E6E6] bg-white">
      {/* Routing Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEFEF] px-6 py-3.5">
        <div className="inline-flex rounded-lg bg-[#F3F3F3] p-1 text-xs">
          <button
            type="button"
            onClick={() => setForceCloud(false)}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              !forceCloud ? 'bg-[#222222] text-white' : 'text-[#666666] hover:text-[#222222]'
            }`}
          >
            Auto Hybrid (Prefer On-Device)
          </button>

          <button
            type="button"
            disabled={!effectiveOnline}
            onClick={() => setForceCloud(true)}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              forceCloud && effectiveOnline
                ? 'bg-[#222222] text-white'
                : 'text-[#666666] hover:text-[#222222] disabled:cursor-not-allowed disabled:opacity-40'
            }`}
          >
            Deep Cloud Plan
          </button>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="text-xs font-medium text-[#757575] transition hover:text-[#222222]"
          >
            Clear chat
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-6 overflow-y-auto px-6 py-7 sm:px-10">
        {messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col justify-center">
            <h2 className="text-3xl font-bold tracking-[-0.035em] text-[#222222] sm:text-4xl">
              Ask about {pack.destination}
            </h2>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-[#6E6E6E]">
              Runs locally on Gemini Nano using your cached offline pack, and automatically falls
              back to Cloud Gemini when needed.
            </p>

            <div className="mt-7 grid gap-2.5 sm:grid-cols-2">
              {quickPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onSendMessage(q, forceCloud && effectiveOnline)}
                  className="group flex items-start justify-between gap-3 rounded-xl border border-[#EAEAEA] bg-[#F8F8F8] p-4 text-left text-xs font-medium leading-relaxed text-[#222222] transition hover:border-[#222222] hover:bg-white"
                >
                  <span>{q}</span>
                  <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#888888] transition group-hover:text-[#222222]" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={
                  msg.role === 'user'
                    ? 'ml-auto max-w-[82%] rounded-2xl bg-[#222222] px-5 py-3.5 text-sm leading-relaxed text-white'
                    : 'max-w-[90%] space-y-2 rounded-2xl bg-[#F8F8F8] px-5 py-4'
                }
              >
                {msg.role === 'user' ? (
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                ) : (
                  <FormattedText text={msg.text} />
                )}
                {msg.role === 'assistant' && (
                  <OriginMeta
                    source={msg.inferenceSource}
                    modelLabel={msg.modelLabel}
                    latencyMs={msg.latencyMs}
                  />
                )}
              </div>
            ))}
          </div>
        )}

        {isLoading && (
          <div className="mx-auto max-w-3xl">
            <HybridThinkingIndicator
              destination={pack.destination}
              mode={
                forceCloud && effectiveOnline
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
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2.5 border-t border-[#EFEFEF] bg-[#FAFAFA] px-4 py-3.5 sm:px-6"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            effectiveOnline
              ? `Ask about ${pack.destination} trails, history, or routes...`
              : `Offline mode — ask Cepp about ${pack.destination}...`
          }
          className="flex-1 rounded-xl border border-[#E2E2E2] bg-white px-4 py-2.5 text-sm text-[#222222] placeholder:text-[#8A8A8A] focus:border-[#222222] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || isLoading}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#222222] px-4 text-xs font-medium text-white transition hover:bg-[#3A3A3A] disabled:opacity-40"
        >
          <span>Send</span>
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
