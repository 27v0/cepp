import { useState } from 'react';
import { Loader2, Mic, MicOff, Send, Volume2 } from 'lucide-react';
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
  const [travelerOutput, setTravelerOutput] = useState<{ text: string; phonetic?: string } | null>(
    null
  );
  const [localOutput, setLocalOutput] = useState<{ text: string; phonetic?: string } | null>(null);
  const [loadingSide, setLoadingSide] = useState<'traveler' | 'local' | null>(null);
  const [listeningSide, setListeningSide] = useState<'traveler' | 'local' | null>(null);
  const [lastEngine, setLastEngine] = useState<string | null>(null);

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
      setLastEngine(`${res.modelLabel} · ${res.latencyMs}ms`);
      if (side === 'traveler') {
        setLocalOutput({ text: res.translated, phonetic: res.phonetic });
        speak(res.translated, getSpeechLang(pack.localLanguage));
      } else {
        setTravelerOutput({ text: res.translated, phonetic: res.phonetic });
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

  return (
    <div className="overflow-hidden rounded-[24px] border border-[#EBEBEB] bg-white shadow-[0_6px_24px_rgba(0,0,0,0.05)]">
      {/* Top Half — Rotated 180° for the Local Person across the table */}
      <div className="rotate-180 border-t border-[#EBEBEB] bg-[#F7F7F7] p-6">
        <div className="flex items-center justify-between text-xs font-semibold text-[#6A6A6A]">
          <span>{pack.localLanguage} (Local side — rotated 180°)</span>
          {localOutput && (
            <button
              type="button"
              onClick={() => speak(localOutput.text, getSpeechLang(pack.localLanguage))}
              className="inline-flex items-center gap-1 text-[#222222]"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Play</span>
            </button>
          )}
        </div>

        <div className="my-5 min-h-[72px] rounded-2xl bg-white p-4">
          {loadingSide === 'traveler' ? (
            <div className="flex items-center gap-2 text-xs text-[#6A6A6A]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Translating...</span>
            </div>
          ) : localOutput ? (
            <div>
              <div className="text-xl font-bold text-[#222222]">{localOutput.text}</div>
              {localOutput.phonetic && (
                <div className="mt-1 font-mono text-xs text-[#6A6A6A]">
                  [{localOutput.phonetic}]
                </div>
              )}
            </div>
          ) : (
            <div className="text-sm text-[#888888]">
              Place the device on the table — translations for the local speaker appear here.
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runTranslate('local', localInput);
          }}
          className="flex items-center gap-2"
        >
          <button
            type="button"
            onClick={() => startVoice('local')}
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition ${
              listeningSide === 'local'
                ? 'border-[#B91C1C] bg-[#B91C1C] text-white'
                : 'border-[#DDDDDD] bg-white text-[#222222] hover:border-[#222222]'
            }`}
            title={`Speak ${pack.localLanguage}`}
          >
            {listeningSide === 'local' ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>
          <input
            type="text"
            value={localInput}
            onChange={(e) => setLocalInput(e.target.value)}
            placeholder={`Type or speak in ${pack.localLanguage}...`}
            className="flex-1 rounded-full border border-[#DDDDDD] bg-white px-4 py-2 text-sm text-[#222222] focus:border-[#222222] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!localInput.trim() || loadingSide !== null}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#222222] text-white disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Center Hybrid Divider */}
      <div className="flex items-center justify-between bg-[#222222] px-6 py-2 text-[11px] font-medium text-white">
        <span>Face-to-Face Hybrid Conversation</span>
        <span className="font-mono text-white/75">{lastEngine || 'Ready · On-Device First'}</span>
      </div>

      {/* Bottom Half — Upright for the Traveler */}
      <div className="bg-white p-6">
        <div className="flex items-center justify-between text-xs font-semibold text-[#6A6A6A]">
          <span>English (Traveler side)</span>
          {travelerOutput && (
            <button
              type="button"
              onClick={() => speak(travelerOutput.text, 'en-US')}
              className="inline-flex items-center gap-1 text-[#222222]"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Play</span>
            </button>
          )}
        </div>

        <div className="my-5 min-h-[72px] rounded-2xl bg-[#F7F7F7] p-4">
          {loadingSide === 'local' ? (
            <div className="flex items-center gap-2 text-xs text-[#6A6A6A]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Translating...</span>
            </div>
          ) : travelerOutput ? (
            <div className="text-xl font-bold text-[#222222]">{travelerOutput.text}</div>
          ) : (
            <div className="text-sm text-[#888888]">
              Replies translated back into English will appear here.
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runTranslate('traveler', travelerInput);
          }}
          className="flex items-center gap-2"
        >
          <button
            type="button"
            onClick={() => startVoice('traveler')}
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition ${
              listeningSide === 'traveler'
                ? 'border-[#B91C1C] bg-[#B91C1C] text-white'
                : 'border-[#DDDDDD] bg-white text-[#222222] hover:border-[#222222]'
            }`}
            title="Speak English"
          >
            {listeningSide === 'traveler' ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>
          <input
            type="text"
            value={travelerInput}
            onChange={(e) => setTravelerInput(e.target.value)}
            placeholder="Type or speak in English..."
            className="flex-1 rounded-full border border-[#DDDDDD] bg-[#FAFAFA] px-4 py-2 text-sm text-[#222222] focus:border-[#222222] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={!travelerInput.trim() || loadingSide !== null}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#222222] text-white disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
