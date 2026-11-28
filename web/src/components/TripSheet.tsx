import { useEffect, useMemo, useState } from 'react';
import { Check, Share2, Sparkles, X } from 'lucide-react';
import type { FieldPack } from '../types/cepp';
import { useTrip, type TripItem } from '../services/trip';
import { haversineKm } from '../utils/geo';

interface TripSheetProps {
  pack: FieldPack;
  open: boolean;
  onClose: () => void;
}

// ---------- Wrap stats ----------
const PERSONA: Record<string, { name: string; line: string }> = {
  underground: { name: 'The Explorer', line: 'You went where the signal could never follow.' },
  food: { name: 'The Taster', line: 'You ate the city, one clay pot at a time.' },
  heritage: { name: 'The Historian', line: 'A thousand years of frescoes, and you saw them.' },
  valley: { name: 'The Wanderer', line: 'Valleys, ridges, and long golden walks.' },
  viewpoint: { name: 'The Wanderer', line: 'Valleys, ridges, and long golden walks.' },
  trail: { name: 'The Wanderer', line: 'Valleys, ridges, and long golden walks.' },
};

function computeWrap(pack: FieldPack, items: TripItem[], done: Record<string, number>) {
  const checked = items.filter((i) => done[i.id]).sort((a, b) => done[a.id] - done[b.id]);
  const places = checked.filter((i) => i.kind === 'place');
  const acts = checked.filter((i) => i.kind === 'activity');
  const coords = places
    .map((p) => pack.landmarks.find((l) => l.id === p.landmarkId)?.coordinates)
    .filter(Boolean) as { lat: number; lng: number }[];
  let km = 0;
  for (let i = 1; i < coords.length; i++) km += haversineKm(coords[i - 1], coords[i]);
  const cats: Record<string, number> = {};
  checked.forEach((c) => {
    const l = pack.landmarks.find((x) => x.id === c.landmarkId);
    if (l) cats[l.category] = (cats[l.category] ?? 0) + 1;
  });
  const top = Object.entries(cats).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'valley';
  const first = checked[0] ? done[checked[0].id] : Date.now();
  const last = checked.length ? done[checked[checked.length - 1].id] : Date.now();
  const days = Math.max(1, Math.round((last - first) / 86400000) + 1);
  const deepest = places.some((p) => p.landmarkId === 'derinkuyu') ? 85 : places.some((p) => p.landmarkId === 'kaymakli') ? 40 : 0;
  return { checked, places, acts, km, days, deepest, persona: PERSONA[top] ?? PERSONA.valley, cover: places[0]?.image ?? '/images/cappadocia-cover.jpg' };
}

type Wrap = ReturnType<typeof computeWrap>;

// ---------- Share card (canvas, 1080×1920 story) ----------
function loadImg(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

async function renderCard(pack: FieldPack, w: Wrap): Promise<Blob> {
  await document.fonts.ready;
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1920;
  const g = c.getContext('2d')!;
  g.fillStyle = '#111111';
  g.fillRect(0, 0, 1080, 1920);

  // painted cover, top 55%
  try {
    const img = await loadImg('/images/cappadocia-cover.jpg');
    const h = 1060;
    const scale = Math.max(1080 / img.width, h / img.height);
    g.drawImage(img, (1080 - img.width * scale) / 2, (h - img.height * scale) / 2, img.width * scale, img.height * scale);
    const grad = g.createLinearGradient(0, 600, 0, h);
    grad.addColorStop(0, 'rgba(17,17,17,0)');
    grad.addColorStop(1, 'rgba(17,17,17,1)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 1080, h);
  } catch {
    /* cover is optional */
  }

  g.fillStyle = '#f2f1ec';
  g.font = '700 30px "Space Mono", monospace';
  g.fillText(`${pack.destination.toUpperCase()} · WRAPPED ${new Date().getFullYear()}`, 80, 120);

  g.font = '600 120px "Inter Tight", sans-serif';
  g.fillText(w.persona.name, 80, 900);
  g.font = '400 italic 48px "Instrument Serif", serif';
  g.fillStyle = 'rgba(242,241,236,0.75)';
  g.fillText(w.persona.line, 80, 975);

  // stat grid
  const stats: [string, string][] = [
    [String(w.places.length), 'places'],
    [String(w.acts.length), 'experiences'],
    [`${Math.round(w.km)}`, 'km between them'],
    [w.deepest ? `${w.deepest} m` : `${w.days}`, w.deepest ? 'underground' : w.days === 1 ? 'day' : 'days'],
  ];
  stats.forEach(([v, k], i) => {
    const x = 80 + (i % 2) * 470;
    const y = 1170 + Math.floor(i / 2) * 260;
    g.fillStyle = i === 0 ? '#d71921' : '#f2f1ec';
    g.font = '900 150px "Doto", monospace';
    g.fillText(v, x, y);
    g.fillStyle = 'rgba(242,241,236,0.6)';
    g.font = '700 30px "Space Mono", monospace';
    g.fillText(k.toUpperCase(), x, y + 56);
  });

  // highlights
  g.fillStyle = '#f2f1ec';
  g.font = '500 36px "Inter Tight", sans-serif';
  w.acts.slice(0, 3).forEach((a, i) => g.fillText(`●  ${a.title}`, 80, 1620 + i * 58));

  g.fillStyle = 'rgba(242,241,236,0.55)';
  g.font = '700 28px "Space Mono", monospace';
  g.fillText('CEPP — A FRIEND WHO KNOWS THE CITY', 80, 1850);
  g.fillStyle = '#d71921';
  g.beginPath();
  g.arc(1000, 1840, 14, 0, Math.PI * 2);
  g.fill();

  return new Promise((res) => c.toBlob((b) => res(b!), 'image/png'));
}

// ---------- Wrapped story ----------
function WrappedStory({ pack, wrap, onClose }: { pack: FieldPack; wrap: Wrap; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    let url: string | null = null;
    void renderCard(pack, wrap).then((b) => {
      url = URL.createObjectURL(b);
      setPreview(url);
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [pack, wrap]);
  const slides = [
    <div key="0" className="flex h-full flex-col justify-end">
      <p className="font-label text-[11px] text-white/60">{pack.destination} · {new Date().getFullYear()}</p>
      <h2 className="font-editorial mt-2 text-[64px] leading-[0.95]">Your trip,<br /><span className="italic">wrapped.</span></h2>
    </div>,
    <div key="1" className="flex h-full flex-col justify-center">
      <div className="font-dot text-[140px] leading-none text-[var(--red)]">{wrap.places.length}</div>
      <p className="mt-3 text-2xl font-semibold">places seen with your own eyes.</p>
      <p className="mt-2 text-white/60">{wrap.places.map((p) => p.title.split('(')[0].trim()).join(' · ')}</p>
    </div>,
    <div key="2" className="flex h-full flex-col justify-center">
      <div className="font-dot text-[120px] leading-none">{Math.round(wrap.km)}<span className="text-5xl"> km</span></div>
      <p className="mt-3 text-2xl font-semibold">between the places you checked off.</p>
      {wrap.deepest > 0 && <p className="mt-6 text-white/70">And you went <span className="font-dot text-3xl text-white">{wrap.deepest} m</span> underground.</p>}
    </div>,
    <div key="3" className="flex h-full flex-col justify-center">
      <p className="font-label text-[11px] text-white/60">Experiences</p>
      <ul className="mt-4 space-y-3">
        {wrap.acts.map((a) => (
          <li key={a.id} className="flex gap-3 text-xl font-semibold"><span className="led led-red mt-2.5" />{a.title}</li>
        ))}
        {wrap.acts.length === 0 && <li className="text-white/60">Nothing ticked yet. Plenty for next time.</li>}
      </ul>
    </div>,
    <div key="4" className="flex h-full flex-col justify-center">
      <p className="font-label text-[11px] text-white/60">Your travel type</p>
      <h3 className="mt-3 text-[52px] font-semibold leading-none tracking-[-0.03em]">{wrap.persona.name}</h3>
      <p className="font-editorial mt-4 text-3xl italic text-white/80">{wrap.persona.line}</p>
    </div>,
    <div key="5" className="flex h-full items-center justify-center py-4">
      {preview ? (
        <img src={preview} alt={`Your ${pack.destination} wrap card`} className="max-h-full rounded-[18px] shadow-[0_20px_50px_rgba(0,0,0,0.5)]" />
      ) : (
        <span className="text-white/60">Making your card…</span>
      )}
    </div>,
  ];

  const share = async () => {
    setSharing(true);
    try {
      const blob = await renderCard(pack, wrap);
      const file = new File([blob], `cepp-${pack.id}-wrapped.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `My ${pack.destination}, wrapped` });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
      }
    } catch {
      /* user cancelled */
    } finally {
      setSharing(false);
    }
  };

  const last = i === slides.length - 1;
  return (
    <div className="fixed inset-0 z-[70] bg-[var(--ink)] text-white" role="dialog" aria-label="Your trip wrapped">
      <div className="mx-auto flex h-full max-w-md flex-col px-6 pb-8 pt-[max(env(safe-area-inset-top),16px)]">
        <div className="flex gap-1.5">
          {slides.map((_, k) => (
            <span key={k} className={`h-1 flex-1 rounded-full ${k <= i ? 'bg-white' : 'bg-white/20'}`} />
          ))}
        </div>
        <div className="mt-3 flex justify-end">
          <button type="button" onClick={onClose} aria-label="Close" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25">
            <X className="h-5 w-5" />
          </button>
        </div>
        <button type="button" className="min-h-0 flex-1 text-left" onClick={() => !last && setI(i + 1)} aria-label={last ? 'Wrap summary' : 'Next'}>
          {slides[i]}
        </button>
        {last ? (
          <button type="button" onClick={share} disabled={sharing} className="inline-flex h-14 items-center justify-center gap-2 rounded-full bg-white text-base font-semibold text-[var(--ink)]">
            <Share2 className="h-5 w-5" /> {sharing ? 'Making your card…' : 'Share to stories'}
          </button>
        ) : (
          <p className="font-label text-center text-[10px] text-white/50">Tap to continue</p>
        )}
      </div>
    </div>
  );
}

// ---------- Checklist sheet ----------
export function TripSheet({ pack, open, onClose }: TripSheetProps) {
  const { items, done, toggle, count, total } = useTrip(pack);
  const [wrapOpen, setWrapOpen] = useState(false);
  const wrap = useMemo(() => computeWrap(pack, items, done), [pack, items, done]);
  if (!open) return null;

  const acts = items.filter((i) => i.kind === 'activity');
  const places = items.filter((i) => i.kind === 'place');
  const allDone = count === total;

  const row = (it: TripItem) => {
    const on = Boolean(done[it.id]);
    return (
      <li key={it.id}>
        <button type="button" onClick={() => toggle(it.id)} aria-pressed={on} className="flex w-full items-center gap-3 py-3 text-left">
          <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-[var(--red)] bg-[var(--red)] text-white' : 'border-[var(--ink)]'}`}>
            {on && <Check className="h-4 w-4" strokeWidth={3} />}
          </span>
          {it.image && <img src={it.image} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />}
          <span className="min-w-0 flex-1">
            <span className={`block text-[15px] font-semibold leading-tight ${on ? 'text-[var(--muted)] line-through decoration-[var(--red)]' : ''}`}>{it.title}</span>
            <span className="mt-0.5 block truncate text-xs text-[var(--muted)]">{it.detail}</span>
          </span>
        </button>
      </li>
    );
  };

  return (
    <>
      <div className="fixed inset-0 z-[60] overflow-y-auto bg-[var(--paper)]" role="dialog" aria-label={`${pack.destination} list`}>
        <div className="mx-auto max-w-md px-5 pb-32 pt-[max(env(safe-area-inset-top),16px)]">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-label text-[10px] text-[var(--muted)]">Your {pack.destination} list</p>
              <div className="font-dot mt-1 text-[56px] leading-none">{count}<span className="text-[28px] text-[var(--muted)]">/{total}</span></div>
            </div>
            <button type="button" onClick={onClose} aria-label="Close list" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--rule)]">
              <X className="h-5 w-5" />
            </button>
          </div>
          {/* dot progress, like a device meter */}
          <div className="mt-4 flex flex-wrap gap-1.5" aria-hidden="true">
            {items.map((it) => (
              <span key={it.id} className={`h-2.5 w-2.5 rounded-full ${done[it.id] ? 'bg-[var(--red)]' : 'bg-[var(--rule)]'}`} />
            ))}
          </div>

          <h3 className="font-label mt-8 text-[10px] text-[var(--muted)]">Things to do</h3>
          <ul className="divide-y divide-[var(--rule)]">{acts.map(row)}</ul>
          <h3 className="font-label mt-8 text-[10px] text-[var(--muted)]">Places to see</h3>
          <ul className="divide-y divide-[var(--rule)]">{places.map(row)}</ul>
        </div>

        <div className="fixed inset-x-0 bottom-0 px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
          <button
            type="button"
            onClick={() => setWrapOpen(true)}
            disabled={count === 0}
            className={`mx-auto flex h-14 w-full max-w-md items-center justify-center gap-2 rounded-full text-base font-semibold shadow-[0_10px_30px_rgba(0,0,0,0.2)] disabled:opacity-40 ${
              allDone ? 'bg-[var(--red)] text-white' : 'bg-[var(--ink)] text-white'
            }`}
          >
            <Sparkles className="h-5 w-5" /> {allDone ? 'Your trip is wrapped. Open it' : 'Preview my wrap'}
          </button>
        </div>
      </div>
      {wrapOpen && <WrappedStory pack={pack} wrap={wrap} onClose={() => setWrapOpen(false)} />}
    </>
  );
}
