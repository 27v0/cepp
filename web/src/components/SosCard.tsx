import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Phone, Sparkles, Volume2, X } from 'lucide-react';
import type { FieldPack } from '../types/cepp';
import { formatDistance, packCenter, useUserLocation } from '../utils/geo';
import { nearestHelp } from './HelpNearby';
import { describeLocationHybrid, pronounce, sosAddress } from '../services/sosDescribe';
import type { InferenceOrigin } from '../types/cepp';

interface SosCardProps {
  pack: FieldPack;
  open: boolean;
  onClose: () => void;
}

function toDms(v: number, pos: string, neg: string) {
  const a = Math.abs(v);
  const d = Math.floor(a);
  const m = Math.floor((a - d) * 60);
  const s = ((a - d - m / 60) * 3600).toFixed(1);
  return `${d}°${m}'${s}"${v >= 0 ? pos : neg}`;
}

export function SosCard({ pack, open, onClose }: SosCardProps) {
  const loc = useUserLocation();
  const [copied, setCopied] = useState(false);

  const dialNumber = (pack.emergencyNumber.match(/\d{3,}/) || ['112'])[0];

  // One AI sentence per opening, from the first GPS fix. No model or rejected: GPS above is the answer.
  const [ai, setAi] = useState<{ text: string; src: InferenceOrigin; english: string } | 'working' | null>(null);
  const hasFix = loc.status === 'ok';
  useEffect(() => {
    setAi(null);
    if (!open || loc.status !== 'ok') return;
    let live = true;
    setAi('working');
    sosAddress(loc.coords, loc.accuracy)
      .then(async (address) => {
        if (!address) return null;
        const r = await describeLocationHybrid(address);
        return { text: r.text, src: r.inferenceSource, english: address.english };
      })
      .then((r) => live && setAi(r))
      .catch((e) => {
        console.warn('[Cepp] no SOS sentence:', e);
        if (live) setAi(null);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run on first fix only, not on every GPS tick
  }, [open, hasFix]);

  const hospital = useMemo(
    () => nearestHelp(pack, loc.status === 'ok' ? loc.coords : packCenter(pack), ['hospital']),
    [pack, loc]
  );

  if (!open) return null;

  const coordsText =
    loc.status === 'ok' ? `${loc.coords.lat.toFixed(5)}, ${loc.coords.lng.toFixed(5)}` : null;

  const written = ai && ai !== 'working' ? ai : null;

  const smsText = [
    'SOS — I need help.',
    written?.english,
    coordsText ? `GPS: ${coordsText}` : null,
    coordsText ? `https://maps.google.com/?q=${coordsText.replace(' ', '')}` : null,
    written?.text,
  ]
    .filter(Boolean)
    .join('\n');

  const speak = (text: string, lang: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.85;
    window.speechSynthesis.speak(u);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(smsText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Emergency card"
      className="fixed inset-0 z-[60] overflow-y-auto bg-[var(--red)] text-white"
    >
      <div className="mx-auto flex min-h-full max-w-md flex-col px-5 pb-10 pt-[max(env(safe-area-inset-top),20px)]">
        <div className="flex items-center justify-between">
          <span className="font-label inline-flex items-center gap-2 text-[11px]">
            <span className="led bg-white led-blink" /> Emergency card · works offline
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close emergency card"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/40 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <h2 className="font-dot mt-8 text-[64px] leading-none">SOS</h2>
        <p className="mt-2 text-sm text-white/85">
          Stay where you are if you can. Call first, then give the operator your position below.
        </p>

        <a
          href={`tel:${dialNumber}`}
          className="mt-6 flex items-center justify-between rounded-[22px] bg-white px-5 py-4 text-[var(--red)] shadow-[0_10px_30px_rgba(0,0,0,0.25)]"
        >
          <span>
            <span className="font-label block text-[10px] text-[var(--red-deep)]">Tap to call</span>
            <span className="font-dot text-5xl leading-none">{dialNumber}</span>
          </span>
          <Phone className="h-8 w-8" />
        </a>
        <p className="mt-2 text-xs text-white/80">{pack.emergencyNumber}. Calls to {dialNumber} work on any network, even without your own SIM coverage.</p>

        {hospital && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-[22px] bg-white/10 px-5 py-4">
            <div className="min-w-0">
              <div className="font-label text-[10px] text-white/75">Nearest hospital{hospital.h.er ? ' · emergency dept.' : ''}</div>
              <div className="mt-0.5 truncate font-semibold">{hospital.h.name}</div>
              <div className="font-mono text-xs text-white/80">{formatDistance(hospital.km)} {hospital.dir}</div>
            </div>
            {hospital.h.phone && (
              <a href={`tel:${hospital.h.phone.replace(/[^\d+]/g, '')}`} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-[var(--red)]">
                <Phone className="h-3.5 w-3.5" /> Call
              </a>
            )}
          </div>
        )}

        <section className="mt-6 rounded-[22px] border border-white/35 p-5">
          <div className="font-label text-[10px] text-white/75">Your position · GPS (no signal needed)</div>
          {loc.status === 'ok' ? (
            <>
              <div className="font-dot mt-2 text-2xl leading-tight">
                {loc.coords.lat.toFixed(5)}
                <br />
                {loc.coords.lng.toFixed(5)}
              </div>
              <div className="font-mono mt-2 text-xs text-white/80">
                {toDms(loc.coords.lat, 'N', 'S')} · {toDms(loc.coords.lng, 'E', 'W')} · ±{Math.round(loc.accuracy)} m
              </div>
            </>
          ) : (
            <div className="mt-2 text-sm">
              {loc.status === 'locating'
                ? 'Getting a satellite fix… step into open sky if you can.'
                : 'Location is off. Turn on location in settings, or describe the last place you passed.'}
            </div>
          )}
        </section>

        <section className="mt-4 rounded-[22px] bg-white/10 p-5">
          <div className="font-label text-[10px] text-white/75">How to describe where you are</div>
          {ai === 'working' && (
            <p className="font-label mt-3 text-[10px] text-white/75">Writing your sentence from the map…</p>
          )}
          {written && (
            <>
              <div className="mt-3 rounded-[18px] bg-white p-4 text-[var(--ink)]">
                <div className="font-label flex items-center gap-1.5 text-[10px] text-[var(--red-deep)]">
                  <Sparkles className="h-3 w-3" />
                  {written.src === 'on_device' ? 'Say this · written on this phone' : 'Say this · Gemini cloud'}
                </div>
                <div className="mt-2 flex items-start justify-between gap-3">
                  <p lang="tr" className="text-lg font-semibold leading-snug">{written.text}</p>
                  <button
                    type="button"
                    onClick={() => speak(written.text, 'tr-TR')}
                    aria-label="Read Turkish sentence aloud"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--red)] text-white"
                  >
                    <Volume2 className="h-5 w-5" />
                  </button>
                </div>
                <p className="mt-2 text-[13px] leading-snug text-[var(--muted)]">{pronounce(written.text)}</p>
              </div>
              <div className="mt-3 flex items-start justify-between gap-3">
                <p className="text-base font-semibold leading-snug">“{written.english}”</p>
                <button
                  type="button"
                  onClick={() => speak(written.english, 'en-US')}
                  aria-label="Read English sentence aloud"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15"
                >
                  <Volume2 className="h-5 w-5" />
                </button>
              </div>
            </>
          )}
          <ol className="mt-4 space-y-2 text-sm text-white/90">
            <li><span className="font-mono mr-2">01</span>Say your district, village and street if you know them.</li>
            <li><span className="font-mono mr-2">02</span>Read your GPS numbers slowly, two digits at a time.</li>
            <li><span className="font-mono mr-2">03</span>Describe what you see: valley floor or ridge, rock colour, trail sign, river.</li>
            <li><span className="font-mono mr-2">04</span>Say how many people, and if anyone is injured.</li>
          </ol>
        </section>

        <button
          type="button"
          onClick={copy}
          className="mt-5 inline-flex items-center justify-center gap-2 rounded-full border border-white px-5 py-3.5 text-sm font-semibold hover:bg-white/10"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Copied. Paste into SMS or satellite messaging' : 'Copy SOS text message'}
        </button>
      </div>
    </div>
  );
}
