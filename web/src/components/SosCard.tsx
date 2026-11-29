import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Phone, Sparkles, Volume2, X } from 'lucide-react';
import type { FieldPack } from '../types/cepp';
import { bearingDeg, compassWord, formatDistance, haversineKm, packCenter, useUserLocation } from '../utils/geo';
import { nearestHelp } from './HelpNearby';
import { describeLocationHybrid, sosFacts, TR_DIRS } from '../services/sosDescribe';
import { mapFacts } from '../services/mapLocate';
import type { InferenceOrigin } from '../types/cepp';

interface SosCardProps {
  pack: FieldPack;
  open: boolean;
  onClose: () => void;
}

// Template line: always shown, and the fallback whenever the AI description fails its fact check.
const LOCAL_DIRECTIONS: Record<string, { dirs: string[]; template: (place: string, dist: string, dir: string) => string; lang: string }> = {
  Turkish: {
    lang: 'tr-TR',
    dirs: TR_DIRS,
    template: (place, dist, dir) => `Acil durum. Bulunduğum yer: ${place}, yaklaşık ${dist} ${dir}.`,
  },
  Arabic: {
    lang: 'ar-JO',
    dirs: ['شمال', 'شمال شرق', 'شرق', 'جنوب شرق', 'جنوب', 'جنوب غرب', 'غرب', 'شمال غرب'],
    template: (place, dist, dir) => `حالة طارئة. أنا على بعد حوالي ${dist.replace(' km', ' كم').replace(' m', ' م')} ${dir} ${place}.`,
  },
};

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

  const fix = useMemo(() => {
    if (loc.status !== 'ok' || pack.landmarks.length === 0) return null;
    let best = pack.landmarks[0];
    let bestKm = Infinity;
    for (const l of pack.landmarks) {
      const d = haversineKm(loc.coords, l.coordinates);
      if (d < bestKm) {
        bestKm = d;
        best = l;
      }
    }
    // Direction FROM the landmark TO the user — that's how a rescuer reads it
    const deg = bearingDeg(best.coordinates, loc.coords);
    return { landmark: best, km: bestKm, deg };
  }, [loc, pack.landmarks]);

  // One AI description per opening, from the first GPS fix; the template stays as the fallback.
  const [ai, setAi] = useState<{ text: string; src: InferenceOrigin } | 'working' | null>(null);
  const [mapLine, setMapLine] = useState<string | null>(null);
  const hasFix = loc.status === 'ok';
  useEffect(() => {
    if (!open) {
      setMapLine(null);
      return setAi(null);
    }
    if (!hasFix || loc.status !== 'ok') return;
    let live = true;
    setAi('working');
    const { coords, accuracy } = loc;
    mapFacts(pack.mapFile, coords)
      .then((m) => {
        const facts = sosFacts(pack, coords, accuracy, m);
        if (live) setMapLine(facts.template);
        return describeLocationHybrid(pack, facts);
      })
      .then((r) => live && setAi({ text: r.text, src: r.inferenceSource }))
      .catch((e) => {
        console.warn('[Cepp] SOS description fell back to template:', e);
        if (live) setAi(null);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run on first fix only, not on every GPS tick
  }, [open, hasFix, pack]);

  const hospital = useMemo(
    () => nearestHelp(pack, loc.status === 'ok' ? loc.coords : packCenter(pack), ['hospital']),
    [pack, loc]
  );

  if (!open) return null;

  const coordsText =
    loc.status === 'ok' ? `${loc.coords.lat.toFixed(5)}, ${loc.coords.lng.toFixed(5)}` : null;

  const englishLine = fix
    ? `I need help. I am about ${formatDistance(fix.km)} ${compassWord(fix.deg)} of ${fix.landmark.name}.`
    : null;

  const local = LOCAL_DIRECTIONS[pack.localLanguage];
  const localLine =
    mapLine ??
    (fix && local
      ? local.template(fix.landmark.localName, formatDistance(fix.km).replace('.', ','), local.dirs[Math.round(fix.deg / 45) % 8])
      : null);

  const smsText = [
    'SOS — I need help.',
    englishLine,
    coordsText ? `GPS: ${coordsText}` : null,
    coordsText ? `https://maps.google.com/?q=${coordsText.replace(' ', '')}` : null,
    ai && ai !== 'working' ? ai.text : localLine,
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
          Stay where you are if you can. Call first, then read the lines below to the operator.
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
            <p className="font-label mt-3 text-[10px] text-white/75">Writing directions from the map…</p>
          )}
          {ai && ai !== 'working' && local && (
            <div className="mt-3 rounded-[18px] bg-white p-4 text-[var(--ink)]">
              <div className="font-label flex items-center gap-1.5 text-[10px] text-[var(--red-deep)]">
                <Sparkles className="h-3 w-3" />
                {ai.src === 'on_device' ? 'Gemini Nano · on this phone · location never sent' : 'Gemini · cloud'} · checked against map data
              </div>
              <div className="mt-2 flex items-start justify-between gap-3">
                <p className="text-lg font-semibold leading-snug">“{ai.text}”</p>
                <button
                  type="button"
                  onClick={() => speak(ai.text, local.lang)}
                  aria-label={`Read ${pack.localLanguage} directions aloud`}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--red)] text-white"
                >
                  <Volume2 className="h-5 w-5" />
                </button>
              </div>
            </div>
          )}
          {englishLine ? (
            <div className="mt-3 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <p className="text-lg font-semibold leading-snug">“{englishLine}”</p>
                <button
                  type="button"
                  onClick={() => speak(englishLine, 'en-US')}
                  aria-label="Read English sentence aloud"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15"
                >
                  <Volume2 className="h-5 w-5" />
                </button>
              </div>
              {localLine && local && (
                <div className="flex items-start justify-between gap-3 border-t border-white/25 pt-3">
                  <p className="text-lg font-semibold leading-snug">“{localLine}”</p>
                  <button
                    type="button"
                    onClick={() => speak(localLine, local.lang)}
                    aria-label={`Read ${pack.localLanguage} sentence aloud`}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15"
                  >
                    <Volume2 className="h-5 w-5" />
                  </button>
                </div>
              )}
            </div>
          ) : null}
          <ol className="mt-4 space-y-2 text-sm text-white/90">
            <li><span className="font-mono mr-2">01</span>Say the nearest landmark and your distance from it.</li>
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
