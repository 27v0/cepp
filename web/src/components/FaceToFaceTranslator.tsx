import { useState } from 'react';
import { Loader2, Mic, MicOff, RefreshCcw, Send, Volume2 } from 'lucide-react';
import type { FieldPack } from '../types/cepp';
import { translateWithHybridAI } from '../services/hybridAI';

interface FaceToFaceTranslatorProps {
  pack: FieldPack;
  simulateOffline: boolean;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type Output = { text: string; phonetic?: string; replies?: { en: string; local: string }[] };

function getSpeechLang(languageName: string): string {
  const lower = languageName.toLowerCase();
  if (lower.includes('turkish')) return 'tr-TR';
  if (lower.includes('japanese')) return 'ja-JP';
  if (lower.includes('spanish')) return 'es-ES';
  if (lower.includes('french')) return 'fr-FR';
  if (lower.includes('arabic')) return 'ar-SA';
  if (lower.includes('german')) return 'de-DE';
  if (lower.includes('italian')) return 'it-IT';
  return 'en-US';
}

export function FaceToFaceTranslator({ pack, simulateOffline }: FaceToFaceTranslatorProps) {
  const [travelerInput, setTravelerInput] = useState('');
  const [localInput, setLocalInput] = useState('');
  const [travelerOutput, setTravelerOutput] = useState<Output | null>(null);
  const [localOutput, setLocalOutput] = useState<Output | null>(null);
  const [loadingSide, setLoadingSide] = useState<'traveler' | 'local' | null>(null);
  const [listeningSide, setListeningSide] = useState<'traveler' | 'local' | null>(null);
  const [lastEngine, setLastEngine] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(true);

  const speak = (text: string, langCode: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = langCode;
    window.speechSynthesis.speak(u);
  };

  const runTranslate = async (side: 'traveler' | 'local', raw: string) => {
    const text = raw.trim();
    if (!text) return;
    setLoadingSide(side);
    try {
      const direction = side === 'traveler' ? 'to-local' : 'to-english';
      const res = await translateWithHybridAI(pack, text, direction, simulateOffline);
      setLastEngine(`${res.modelLabel} · ${(res.latencyMs / 1000).toFixed(1)}s`);
      if (side === 'traveler') {
        setLocalOutput({ text: res.translated, phonetic: res.phonetic });
        speak(res.translated, getSpeechLang(pack.localLanguage));
      } else {
        setTravelerOutput({ text: res.translated, phonetic: res.phonetic, replies: res.replies });
        speak(res.translated, 'en-US');
      }
    } finally {
      setLoadingSide(null);
    }
  };

  const startVoice = (side: 'traveler' | 'local') => {
    const Ctor = (
      window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      }
    ).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .webkitSpeechRecognition;

    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = side === 'traveler' ? 'en-US' : getSpeechLang(pack.localLanguage);
    rec.interimResults = false;
    setListeningSide(side);

    rec.onresult = (e) => {
      const spoken = e.results?.[0]?.[0]?.transcript || '';
      if (side === 'traveler') {
        setTravelerInput(spoken);
      } else {
        setLocalInput(spoken);
      }
      if (spoken) void runTranslate(side, spoken);
    };
    rec.onend = () => setListeningSide(null);
    rec.onerror = () => setListeningSide(null);
    rec.start();
  };

  const half = (side: 'local' | 'traveler') => {
    const isLocal = side === 'local';
    const output = isLocal ? localOutput : travelerOutput;
    const value = isLocal ? localInput : travelerInput;
    const setValue = isLocal ? setLocalInput : setTravelerInput;
    const lang = isLocal ? pack.localLanguage : 'English';
    const speechLang = isLocal ? getSpeechLang(pack.localLanguage) : 'en-US';
    // Loading text appears on the side that will RECEIVE the translation
    const receiving = loadingSide === (isLocal ? 'traveler' : 'local');
    return (
      <div
        className={`flex min-h-0 flex-1 flex-col justify-between px-5 py-4 transition-transform duration-300 ${
          isLocal ? (flipped ? 'rotate-180 bg-[var(--card)]' : 'bg-[var(--card)]') : ''
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="font-label text-[10px] text-[var(--muted)]">{lang}</span>
          {output && (
            <button
              type="button"
              onClick={() => speak(output.text, speechLang)}
              aria-label={`Play ${lang}`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--rule)]"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex min-h-0 flex-1 items-center overflow-y-auto py-3">
          {receiving ? (
            <span className="inline-flex items-center gap-2 text-sm text-[var(--muted)]">
              <Loader2 className="h-4 w-4 animate-spin" /> Translating…
            </span>
          ) : output ? (
            <div>
              <div className={`${output.replies?.length ? 'text-[20px]' : 'text-[28px]'} font-semibold leading-tight tracking-[-0.02em]`}>{output.text}</div>
              {output.phonetic && <div className="font-mono mt-1 text-xs text-[var(--muted)]">[{output.phonetic}]</div>}
              {output.replies?.map((r) => (
                <button
                  key={r.en}
                  type="button"
                  // shown to the local as if the traveler had said it; no second model call
                  onClick={() => {
                    setLocalOutput({ text: r.local });
                    setTravelerOutput({ ...output, replies: [] });
                    speak(r.local, getSpeechLang(pack.localLanguage));
                  }}
                  className="mr-1.5 mt-1.5 rounded-[18px] bg-[var(--ink)] px-3.5 py-2 text-left text-[13px] text-white"
                >
                  {r.en}
                </button>
              ))}
            </div>
          ) : (
            <p className="font-medium tracking-tight text-[26px] leading-tight text-[var(--muted)]">
              {isLocal && pack.localLanguage === 'Turkish' ? 'Merhaba! Konuşmak için mikrofona dokunun.' : 'Tap the mic and say something.'}
            </p>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runTranslate(side, value);
          }}
          className="flex items-center gap-2"
        >
          <button
            type="button"
            onClick={() => startVoice(side)}
            aria-label={`Speak ${lang}`}
            className={`inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full transition ${
              listeningSide === side ? 'bg-[var(--red)] text-white led-blink' : 'bg-[var(--ink)] text-white'
            }`}
          >
            {listeningSide === side ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>
          <label className="min-w-0 flex-1">
            <span className="sr-only">Type in {lang}</span>
            <input
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={`or type in ${lang}`}
              className="h-12 w-full rounded-full bg-[var(--paper)] px-4 text-sm outline-none placeholder:text-[var(--muted)]"
            />
          </label>
          <button
            type="submit"
            disabled={!value.trim() || loadingSide !== null}
            aria-label="Translate"
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[var(--ink)] disabled:opacity-30"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    );
  };

  return (
    <div className="-mx-4 flex h-[calc(100dvh-6.5rem)] flex-col sm:-mx-6">
      {half('local')}
      <div className="flex items-center justify-between gap-3 bg-[var(--ink)] px-4 py-2 text-white">
        <span className="font-mono truncate text-[10px] text-white/60">{lastEngine || 'Ready'}</span>
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          aria-pressed={flipped}
          className="font-label inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/30 px-3 text-[9px]"
        >
          <RefreshCcw className="h-3.5 w-3.5" /> {flipped ? 'Facing them' : 'Flip 180°'}
        </button>
      </div>
      {half('traveler')}
    </div>
  );
}
