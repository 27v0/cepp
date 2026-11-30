import { useState } from 'react';
import { ArrowLeftRight, Loader2, Maximize2, Volume2, X } from 'lucide-react';
import type { FieldPack, PhraseCategory } from '../types/cepp';
import { translateWithHybridAI, type TranslationResult } from '../services/hybridAI';
import { FaceToFaceTranslator } from './FaceToFaceTranslator';

interface TranslateTabProps {
  pack: FieldPack;
  simulateOffline: boolean;
}

const CATEGORIES: { id: 'all' | PhraseCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'essentials', label: 'Essentials' },
  { id: 'transport', label: 'Transport' },
  { id: 'food', label: 'Food & Allergy' },
  { id: 'emergency', label: 'Emergency' },
  { id: 'etiquette', label: 'Etiquette' },
];

export function TranslateTab({ pack, simulateOffline, phrasebookOnly = false }: TranslateTabProps & { phrasebookOnly?: boolean }) {
  const [viewMode, setViewMode] = useState<'phrasebook' | 'conversation'>('phrasebook');
  const [direction, setDirection] = useState<'to-local' | 'to-english'>('to-local');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [category, setCategory] = useState<'all' | PhraseCategory>('all');
  const [fullscreenCard, setFullscreenCard] = useState<{
    primary: string;
    phonetic?: string;
    original: string;
  } | null>(null);

  const handleTranslate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;
    setLoading(true);
    try {
      const res = await translateWithHybridAI(pack, input.trim(), direction, simulateOffline);
      setResult(res);
    } finally {
      setLoading(false);
    }
  };

  const speakText = (text: string, isLocal: boolean) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    if (isLocal && pack.localLanguage.toLowerCase().includes('turkish')) {
      utterance.lang = 'tr-TR';
    } else if (!isLocal) {
      utterance.lang = 'en-US';
    }
    window.speechSynthesis.speak(utterance);
  };

  const filteredPhrases =
    category === 'all' ? pack.phrases : pack.phrases.filter((p) => p.category === category);

  return (
    <div className="space-y-8">
      {/* Mode Switcher: Phrasebook vs 180° Face-to-Face Conversation */}
      {!phrasebookOnly && <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-[#DDDDDD] bg-white p-1 text-xs shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
          <button
            type="button"
            onClick={() => setViewMode('phrasebook')}
            className={`rounded-full px-4 py-1.5 font-semibold transition ${
              viewMode === 'phrasebook'
                ? 'bg-[#222222] text-white'
                : 'text-[#6A6A6A] hover:text-[#222222]'
            }`}
          >
            Phrasebook &amp; Cards
          </button>
          <button
            type="button"
            onClick={() => setViewMode('conversation')}
            className={`rounded-full px-4 py-1.5 font-semibold transition ${
              viewMode === 'conversation'
                ? 'bg-[#222222] text-white'
                : 'text-[#6A6A6A] hover:text-[#222222]'
            }`}
          >
            Face-to-Face (180° Split)
          </button>
        </div>
      </div>}

      {viewMode === 'conversation' && !phrasebookOnly ? (
        <FaceToFaceTranslator pack={pack} simulateOffline={simulateOffline} />
      ) : (
        <>
          {/* Live Offline Translator */}
      <section className="rounded-2xl border border-[#EAEAEA] bg-white p-6 sm:p-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-[-0.03em] text-[#222222] sm:text-3xl">
              Offline Phrasebook &amp; Translator
            </h2>
            <p className="mt-1 text-xs text-[#6E6E6E]">
              On-device Gemini Nano translation with phonetic guide &amp; full-screen local card.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDirection((d) => (d === 'to-local' ? 'to-english' : 'to-local'))}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E2E2E2] bg-[#F8F8F8] px-3.5 py-2 text-xs font-medium text-[#222222] transition hover:border-[#222222]"
          >
            <span>{direction === 'to-local' ? 'English' : pack.localLanguage}</span>
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>{direction === 'to-local' ? pack.localLanguage : 'English'}</span>
          </button>
        </div>

        <form onSubmit={handleTranslate} className="space-y-3">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              direction === 'to-local'
                ? `Type a phrase to translate into ${pack.localLanguage}...`
                : `Type ${pack.localLanguage} text to translate to English...`
            }
            className="w-full resize-none rounded-xl border border-[#E2E2E2] bg-[#F8F8F8] p-4 text-sm text-[#222222] placeholder:text-[#8A8A8A] focus:border-[#222222] focus:bg-white focus:outline-none"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="inline-flex items-center gap-2 rounded-lg bg-[#222222] px-5 py-2.5 text-xs font-medium text-white transition hover:bg-[#3A3A3A] disabled:opacity-40"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>Translate</span>
            </button>
          </div>
        </form>

        {result && (
          <div className="mt-6 rounded-xl border border-[#E6E6E6] bg-[#F8F8F8] p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xl font-bold tracking-[-0.02em] text-[#222222]">
                  {result.translated}
                </div>
                {result.phonetic && (
                  <div className="font-mono text-xs text-[#6E6E6E]">[{result.phonetic}]</div>
                )}
                {result.tip && <p className="pt-1 text-xs text-[#444444]">{result.tip}</p>}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => speakText(result.translated, direction === 'to-local')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCDCDC] bg-white px-3 py-2 text-xs font-medium text-[#222222] hover:border-[#222222]"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Listen</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFullscreenCard({
                      primary: result.translated,
                      phonetic: result.phonetic,
                      original: input,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#222222] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#3A3A3A]"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Show card</span>
                </button>
              </div>
            </div>

            <div className="mt-4 font-mono text-[11px] text-[#757575]">
              {result.modelLabel} · {result.latencyMs}ms
            </div>
          </div>
        )}
      </section>

      {/* Survival Phrasebook */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h3 className="text-2xl font-bold tracking-[-0.03em] text-[#222222]">
            Cached {pack.localLanguage} Survival Cards
          </h3>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`rounded-lg px-3 py-1.5 font-medium transition ${
                  category === c.id
                    ? 'bg-[#222222] text-white'
                    : 'border border-[#E6E6E6] bg-white text-[#666666] hover:border-[#222222] hover:text-[#222222]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {filteredPhrases.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-2xl border border-[#EAEAEA] bg-white p-5"
            >
              <div className="space-y-1.5">
                <div className="text-xs text-[#757575]">{p.english}</div>
                <div className="text-lg font-bold tracking-[-0.02em] text-[#222222]">{p.local}</div>
                <div className="font-mono text-xs text-[#6E6E6E]">[{p.phonetic}]</div>
                {p.context && <div className="pt-1 text-xs text-[#555555]">{p.context}</div>}
              </div>

              <div className="mt-4 flex items-center justify-end gap-2 border-t border-[#F0F0F0] pt-3.5">
                <button
                  type="button"
                  onClick={() => speakText(p.local, true)}
                  className="rounded-lg border border-[#E2E2E2] px-3 py-1.5 text-xs font-medium text-[#444444] transition hover:border-[#222222] hover:text-[#222222]"
                >
                  Listen
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFullscreenCard({
                      primary: p.local,
                      phonetic: p.phonetic,
                      original: p.english,
                    })
                  }
                  className="rounded-lg bg-[#222222] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#3A3A3A]"
                >
                  Show card
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Minimalist Dictionary-Style Fullscreen Show Local Card */}
      {fullscreenCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#181818]/90 p-6 backdrop-blur-sm"
          onClick={() => setFullscreenCard(null)}
        >
          <div
            className="relative w-full max-w-2xl rounded-2xl bg-white p-10 sm:p-14"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setFullscreenCard(null)}
              className="absolute right-5 top-5 rounded-lg p-2 text-[#757575] hover:bg-[#F3F3F3] hover:text-[#222222]"
              aria-label="Close card"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="font-medium tracking-tight text-4xl leading-snug text-[#222222] sm:text-5xl">
              {fullscreenCard.primary}
            </div>
            {fullscreenCard.phonetic && (
              <div className="mt-4 font-mono text-sm text-[#6E6E6E]">
                [{fullscreenCard.phonetic}]
              </div>
            )}
            <hr className="my-6 border-t border-[#222222]" />
            <div className="text-sm text-[#6E6E6E]">{fullscreenCard.original}</div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
