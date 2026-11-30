import { useEffect, useRef } from 'react';
import { ArrowUpRight, Map as MapIcon, X } from 'lucide-react';
import type { FieldPack, Landmark } from '../types/cepp';
import { bearingDeg, compassShort, formatDistance, haversineKm, useUserLocation } from '../utils/geo';
import { CeppLogo } from './CeppLogo';

interface DiscoverTabProps {
  pack: FieldPack;
  onClose: () => void;
  onShowOnMap: (l: Landmark) => void;
  onAsk: (l: Landmark) => void;
  /** Scrolled past the last place: hand over to the friend, with places ranked by how long they were watched */
  onFinish: (seen: Landmark[]) => void;
}

/** Reels-style feed: one place per screen, swipe up for the next. Bundled photos, so it works offline. */
export function DiscoverTab({ pack, onClose, onShowOnMap, onAsk, onFinish }: DiscoverTabProps) {
  const loc = useUserLocation();
  const places = pack.landmarks.filter((l) => l.image);
  // Pulling down on the first reel returns home, mirroring the swipe up that opened it
  const scroller = useRef<HTMLDivElement>(null);
  const startY = useRef<number | null>(null);
  const endRef = useRef<HTMLElement>(null);
  // dwell time per place: the one they stare at is the one they want to ask about
  const dwell = useRef<Record<string, number>>({});
  const since = useRef<{ id: string; t: number } | null>(null);
  const stopClock = () => {
    const s = since.current;
    if (s) dwell.current[s.id] = (dwell.current[s.id] ?? 0) + performance.now() - s.t;
    since.current = null;
  };
  const ranked = () => {
    stopClock();
    return places.filter((l) => (dwell.current[l.id] ?? 0) > 400).sort((a, b) => (dwell.current[b.id] ?? 0) - (dwell.current[a.id] ?? 0));
  };
  const finish = () => onFinish(ranked());
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          const id = (e.target as HTMLElement).dataset.place!;
          if (e.intersectionRatio > 0.6) {
            stopClock();
            since.current = { id, t: performance.now() };
          } else if (since.current?.id === id) stopClock();
        }),
      { threshold: [0.6] }
    );
    document.querySelectorAll('[data-place]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [places.length]);
  useEffect(() => {
    const el = endRef.current;
    if (!el) return;
    let t: ReturnType<typeof setTimeout>;
    const io = new IntersectionObserver(([e]) => {
      clearTimeout(t);
      if (e.intersectionRatio > 0.9) t = setTimeout(finish, 700); // let the card land, then hand over
    }, { threshold: [0, 0.9] });
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(t);
    };
  }, [onFinish]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="fixed inset-0 z-50 bg-black text-white">
      <div
        ref={scroller}
        onTouchStart={(e) => (startY.current = scroller.current?.scrollTop === 0 ? e.touches[0].clientY : null)}
        onTouchEnd={(e) => {
          if (startY.current !== null && e.changedTouches[0].clientY - startY.current > 90) onClose();
          startY.current = null;
        }}
        onWheel={(e) => {
          if (e.deltaY < -40 && scroller.current?.scrollTop === 0) onClose();
        }}
        className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]">
        {places.map((l, i) => {
          const km = loc.status === 'ok' ? haversineKm(loc.coords, l.coordinates) : null;
          return (
            <section key={l.id} data-place={l.id} className="relative h-[100dvh] snap-start snap-always overflow-hidden">
              <img
                src={l.image}
                alt={l.name}
                loading={i < 2 ? 'eager' : 'lazy'}
                className="reel-pan absolute inset-0 h-full w-full object-cover"
                style={{ animationDelay: `${-(i * 3)}s` }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/40" />

              <div className="absolute inset-x-0 bottom-0 px-5 pb-[max(env(safe-area-inset-bottom),20px)]">
                <p className="font-label text-[9px] text-white/70">
                  {l.category} · {l.duration}
                  {km !== null && loc.status === 'ok' && ` · ${formatDistance(km)} ${compassShort(bearingDeg(loc.coords, l.coordinates))}`}
                </p>
                <h2 className="mt-1 text-[30px] font-semibold leading-[1.05] tracking-[-0.02em]">{l.name}</h2>
                <p className="mt-0.5 text-sm text-white/70">{l.localName}</p>
                <p className="mt-3 line-clamp-3 max-w-md text-[15px] leading-snug text-white/90">{l.summary}</p>
                {l.tips && <p className="mt-2 line-clamp-2 max-w-md text-[13px] text-white/65">{l.tips}</p>}

                <div className="mt-4 flex gap-2">
                  <button type="button" onClick={() => onShowOnMap(l)} className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-[var(--ink)]">
                    <MapIcon className="h-4 w-4" /> Take me there
                  </button>
                  <button type="button" onClick={() => onAsk(l)} className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full border border-white/40 bg-white/10 text-sm font-semibold backdrop-blur">
                    <CeppLogo variant="monochrome" className="h-4 w-4" /> Ask Cepp <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="font-dot text-[13px] text-white/60">
                    {String(i + 1).padStart(2, '0')}/{String(places.length).padStart(2, '0')}
                  </span>
                  {l.imageCredit && <span className="truncate pl-4 text-[9px] text-white/45">{l.imageCredit}</span>}
                </div>
              </div>
            </section>
          );
        })}
        <section ref={endRef} className="relative flex h-[100dvh] snap-start snap-always flex-col items-center justify-center gap-5 bg-[var(--paper)] px-8 text-center text-[var(--ink)]">
          <CeppLogo className="h-16 w-16" />
          <p className="font-medium tracking-tight text-[34px] leading-[1.05]">
            That's {places.length} places.
            <span className="italic text-[var(--muted)]"> Tell me what you liked.</span>
          </p>
          <button type="button" onClick={finish} className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--ink)] px-6 text-sm font-semibold text-white">
            Talk to Cepp <ArrowUpRight className="h-4 w-4" />
          </button>
        </section>
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),14px)]">
        <span className="font-label rounded-full bg-black/40 px-3 py-2 text-[9px] backdrop-blur">Discover {pack.destination}</span>
        <button type="button" onClick={onClose} aria-label="Close" className="pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/40 backdrop-blur">
          <X className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
