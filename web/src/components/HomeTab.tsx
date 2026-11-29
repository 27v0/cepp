import { useMemo, useRef, useState } from 'react';
import { ArrowUp, ArrowUpRight, ChevronDown, Download, Languages, Loader2, Play } from 'lucide-react';
import type { FieldPack, Landmark } from '../types/cepp';
import type { TabId } from './StatusHeader';
import { routesForPack } from '../data/routes';
import { bearingDeg, compassShort, formatDistance, haversineKm, orderStops, packCenter, useUserLocation } from '../utils/geo';
import { useTrip } from '../services/trip';
import { useFriendSuggestion } from '../services/suggest';
import { HoldButton } from './HoldButton';

interface HomeTabProps {
  pack: FieldPack;
  effectiveOnline: boolean;
  onDeviceReady: boolean;
  onOpenTab: (tab: TabId) => void;
  onOpenSos: () => void;
  onOpenTrip: () => void;
  onAsk: (prompt: string) => void;
  simulateOffline: boolean;
  onToggleSimulateOffline?: () => void;
  onAskAboutLandmark: (l: Landmark) => void;
  onOpenRoute: (themeId: string) => void;
  detectedCity: { name: string; country: string } | null;
  isGeneratingCity: boolean;
  onDownloadDetectedCity: () => void;
  packs: FieldPack[];
  onSelectPack: (id: string) => void;
}

/** Dot-matrix "voice" glyph, like the Nothing back light. */
function DotWave({ live }: { live: boolean }) {
  const heights = [2, 4, 6, 3, 7, 5, 2, 6, 4, 3];
  return (
    <svg viewBox="0 0 100 70" className="h-full w-full" aria-hidden="true">
      {heights.map((h, x) =>
        Array.from({ length: 7 }).map((_, y) => {
          const on = Math.abs(y - 3) < h / 2 + 0.01;
          return (
            <circle
              key={`${x}-${y}`}
              cx={5 + x * 10}
              cy={5 + y * 10}
              r={3.4}
              fill={on ? 'currentColor' : 'currentColor'}
              opacity={on ? 1 : 0.12}
              className={on && live ? 'led-blink' : undefined}
              style={on && live ? { animationDelay: `${(x % 4) * 0.15}s` } : undefined}
            />
          );
        })
      )}
    </svg>
  );
}

const tile = 'relative overflow-hidden rounded-[26px] text-left transition active:scale-[0.98]';

export function HomeTab({
  pack,
  effectiveOnline,
  onDeviceReady,
  onOpenTab,
  onOpenSos,
  onOpenTrip,
  onAsk,
  simulateOffline,
  onAskAboutLandmark,
  onOpenRoute,
  detectedCity,
  isGeneratingCity,
  onDownloadDetectedCity,
  packs,
  onSelectPack,
}: HomeTabProps) {
  const loc = useUserLocation();
  const center = useMemo(() => packCenter(pack), [pack]);
  const origin = loc.status === 'ok' ? loc.coords : center;

  const nearest = useMemo(() => {
    const list = pack.landmarks
      .map((l) => ({ l, km: haversineKm(origin, l.coordinates), deg: bearingDeg(origin, l.coordinates) }))
      .sort((a, b) => a.km - b.km);
    return list[0];
  }, [pack, origin]);

  const routes = useMemo(
    () => routesForPack(pack).map((r) => ({ ...r, ordered: orderStops(origin, r.stops) })),
    [pack, origin]
  );

  const trip = useTrip(pack);
  const suggestion = useFriendSuggestion(pack, origin, trip.done, simulateOffline);


  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const engine = onDeviceReady ? 'On-device' : effectiveOnline ? 'Cloud' : 'City pack';

  // The home never scrolls, so the first instinctive swipe up pulls the Discover feed in from below
  const touchY = useRef<{ x: number; y: number; vertical: boolean | null } | null>(null);
  const [pull, setPull] = useState<{ px: number; settling: boolean } | null>(null);
  const firstReel = pack.landmarks.find((l) => l.image);
  const finish = (open: boolean) => {
    setPull({ px: open ? window.innerHeight : 0, settling: true });
    setTimeout(() => {
      setPull(null);
      if (open) onOpenTab('discover');
    }, 280);
  };

  return (
    <div
      onTouchStart={(e) => (touchY.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, vertical: null })}
      onTouchMove={(e) => {
        const s = touchY.current;
        if (!s) return;
        const dx = e.touches[0].clientX - s.x, dy = s.y - e.touches[0].clientY;
        if (s.vertical === null && Math.hypot(dx, dy) > 10) s.vertical = Math.abs(dy) > Math.abs(dx) * 1.5;
        if (s.vertical) setPull({ px: Math.max(0, dy), settling: false });
      }}
      onTouchEnd={() => {
        const was = touchY.current?.vertical;
        touchY.current = null;
        if (was && pull) finish(pull.px > 110);
      }}
      onWheel={(e) => {
        if (!pull && e.deltaY > 40 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          setPull({ px: 0, settling: true });
          requestAnimationFrame(() => requestAnimationFrame(() => finish(true)));
        }
      }}
      className="grid h-[calc(100dvh-7rem)] min-h-[560px] grid-cols-4 gap-2.5"
      style={{ gridTemplateRows: 'repeat(6, minmax(0, 1fr))' }}
    >
      {/* CITY — full width painting, no filter */}
      {detectedCity ? (
        <section className={`${tile} panel-ink col-span-4 row-span-2 flex flex-col justify-between p-4`}>
          <p className="font-label text-[9px] text-white/60">You're in {detectedCity.name}</p>
          <div>
            <p className="text-[17px] font-semibold leading-tight">Download {detectedCity.name} while you have internet</p>
            <button
              type="button"
              onClick={onDownloadDetectedCity}
              disabled={!effectiveOnline || isGeneratingCity}
              className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-xs font-semibold text-[var(--ink)] disabled:opacity-50"
            >
              {isGeneratingCity ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {isGeneratingCity ? 'Preparing…' : 'Download'}
            </button>
          </div>
        </section>
      ) : (
        <section className={`${tile} col-span-4 row-span-2 -mx-4 !rounded-none hero-wrap bg-[#2b2a27] text-white sm:-mx-6`}>
          <img src={pack.cover ?? '/images/cappadocia-cover.jpg'} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/35" />
          <div className="relative flex h-full flex-col justify-between px-5 pb-[42px] pt-[max(env(safe-area-inset-top),16px)] sm:px-7">
            {/* GPS picks the city you're in; this lets you look at another one */}
            {packs.length > 1 ? (
              <label className="font-label relative inline-flex h-8 w-fit items-center gap-1.5 rounded-full bg-black/35 px-3 text-[9px] text-white backdrop-blur-sm">
                City · {pack.destination}
                <ChevronDown className="h-3 w-3" />
                <select
                  aria-label="Choose city"
                  value={pack.id}
                  onChange={(e) => onSelectPack(e.target.value)}
                  className="absolute inset-0 cursor-pointer opacity-0"
                >
                  {packs.map((p) => (
                    <option key={p.id} value={p.id}>{p.destination}</option>
                  ))}
                </select>
              </label>
            ) : (
              <div />
            )}
            <button type="button" onClick={() => onOpenTab('map')} className="text-left">
              <div className="text-[34px] font-semibold leading-none tracking-[-0.03em]">{pack.destination}</div>
              <div className="font-label mt-1.5 text-[9px] text-white/75">{greeting} · {pack.country}</div>
            </button>
            <button type="button" onClick={() => onOpenTab('discover')} className="font-label absolute bottom-[42px] right-5 inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[9px] text-[var(--ink)] sm:right-7">
              <Play className="h-3 w-3 fill-current" /> Discover
            </button>
          </div>
        </section>
      )}

      {/* FRIEND — speaks first: a suggestion for right now */}
      <button
        type="button"
        onClick={() => onAsk(`${suggestion.text} Tell me more: how do I get there and what should I know?`)}
        className={`${tile} panel col-span-2 row-span-2 flex flex-col justify-between p-4`}
      >
        <div className="flex items-center justify-between">
          <span className="font-label text-[9px] text-[var(--muted)]">{suggestion.label}</span>
          <span className="h-4 w-7 text-[var(--ink)]"><DotWave live={onDeviceReady || effectiveOnline} /></span>
        </div>
        <p className="font-editorial line-clamp-5 text-[19px] leading-[1.15]">{suggestion.text}</p>
        <div className="flex items-center justify-between">
          <span className="font-label inline-flex items-center gap-1.5 text-[8px] text-[var(--muted)]">
            <span className={`led ${suggestion.source === 'on_device' ? 'led-on' : suggestion.source === 'in_cloud' ? 'led-amber' : 'led-off'}`} />
            {suggestion.source === 'local_cache' ? 'Friend' : engine}
          </span>
          <ArrowUpRight className="h-4 w-4" />
        </div>
      </button>

      {/* NEAREST — analog compass */}
      {nearest && (
        <button
          type="button"
          onClick={() => onAskAboutLandmark(nearest.l)}
          className={`${tile} panel-ink col-span-2 row-span-2 flex flex-col justify-between p-4`}
        >
          {nearest.l.image && <img src={nearest.l.image} alt="" className="absolute inset-0 h-full w-full object-cover" />}
          <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/45 to-black/90" />
          <span className="font-label relative text-[9px] text-white/80">Nearest</span>
          <div className="relative mx-auto aspect-square h-[44%]">
            <div className="absolute inset-0 rounded-full border border-white/40 bg-black/20 backdrop-blur-[2px]" />
            {['N', 'E', 'S', 'W'].map((d, i) => (
              <span
                key={d}
                className="font-mono absolute text-[8px] text-white/75"
                style={{ left: `${50 + 60 * Math.sin((i * Math.PI) / 2)}%`, top: `${50 - 60 * Math.cos((i * Math.PI) / 2)}%`, transform: 'translate(-50%,-50%)' }}
              >
                {d}
              </span>
            ))}
            <ArrowUp className="absolute inset-0 m-auto h-[55%] w-[55%] text-[var(--red)]" style={{ transform: `rotate(${nearest.deg}deg)` }} strokeWidth={2.5} />
          </div>
          <div className="relative">
            <div className="font-dot text-[22px] leading-none">
              {formatDistance(nearest.km)} <span className="text-[13px] text-white/70">{compassShort(nearest.deg)}</span>
            </div>
            <div className="mt-1 truncate text-[13px] font-semibold">{nearest.l.name}</div>
          </div>
        </button>
      )}

      {/* POPULAR ROUTES */}
      <section className={`${tile} panel col-span-4 flex flex-col justify-center gap-1.5 px-3`}>
        <span className="font-label px-1 text-[8px] text-[var(--muted)]">Popular routes</span>
        <div className="rail !gap-2 !pb-0">
          {routes.map(({ theme, ordered }) => (
            <button
              key={theme.id}
              type="button"
              onClick={() => onOpenRoute(theme.id)}
              className="flex h-11 items-center gap-2 rounded-full bg-[var(--paper)] py-1 pl-1 pr-4 hover:bg-[#e4e3dd]"
            >
              <span className="flex -space-x-3">
                {ordered.stops.slice(0, 3).map((s) => (
                  <img key={s.id} src={s.image ?? '/images/cappadocia-cover.jpg'} alt="" className="h-8 w-8 rounded-full border-2 border-[var(--paper)] object-cover" />
                ))}
              </span>
              <span className="whitespace-nowrap text-[13px] font-semibold">{theme.title}</span>
            </button>
          ))}
        </div>
      </section>

      {/* TALK — round */}
      <button
        type="button"
        onClick={() => onOpenTab('talk')}
        aria-label="Talk to locals"
        className={`${tile} panel flex aspect-square w-full max-h-full flex-col items-center justify-center gap-0.5 self-center justify-self-center !rounded-full`}
      >
        <Languages className="h-5 w-5" />
        <span className="font-label text-[7px] text-[var(--muted)]">Talk</span>
      </button>

      {/* TRIP LIST — progress meter */}
      <button type="button" onClick={onOpenTrip} className={`${tile} panel col-span-2 flex flex-col justify-center gap-2.5 px-4`}>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[14px] font-semibold leading-none tracking-[-0.01em]">{trip.list.title}</span>
          <span className="font-dot shrink-0 text-[15px] leading-none">{trip.count}<span className="text-[var(--muted)]">/{trip.total}</span></span>
        </div>
        {/* one segment per item, filling left to right as you tick them off */}
        <div className="flex h-1.5 gap-[2px] overflow-hidden rounded-full" role="progressbar" aria-valuenow={trip.count} aria-valuemax={trip.total} aria-label={`${trip.list.title} progress`}>
          {trip.items.map((it, i) => (
            <span key={it.id} className={`flex-1 transition-colors ${i < trip.count ? 'bg-[var(--red)]' : 'bg-[var(--rule)]'}`} />
          ))}
        </div>
        <span className="truncate text-[11px] leading-none text-[var(--muted)]">
          {trip.count === trip.total && trip.total > 0 ? 'All done. Open your wrap' : `Next · ${trip.items.find((it) => !trip.done[it.id])?.title ?? ''}`}
        </span>
      </button>

      {/* SOS — press and hold, so it can't fire from a stray tap */}
      <div className="relative flex items-center justify-center">
        <HoldButton
          label="Emergency SOS card"
          onConfirm={onOpenSos}
          className="flex aspect-square w-full max-h-full items-center justify-center rounded-full border-[3px] border-transparent bg-[var(--red)] text-white shadow-[0_8px_20px_rgba(215,25,33,0.35)]"
        >
          <span className="flex h-full w-full flex-col items-center justify-center rounded-full bg-[var(--red)]">
            <span className="font-dot text-[16px] leading-none">SOS</span>
            <span className="font-label mt-1 text-[6px] text-white/75">Hold</span>
          </span>
        </HoldButton>
      </div>
      {pull && firstReel && (
        <div
          aria-hidden="true"
          className="fixed inset-x-0 bottom-0 z-50 h-[100dvh] overflow-hidden bg-black"
          style={{
            transform: `translateY(${Math.max(0, window.innerHeight - pull.px)}px)`,
            borderRadius: `${Math.max(0, 28 * (1 - pull.px / window.innerHeight))}px ${Math.max(0, 28 * (1 - pull.px / window.innerHeight))}px 0 0`,
            transition: pull.settling ? 'transform 0.28s cubic-bezier(.2,.8,.2,1), border-radius 0.28s' : 'none',
          }}
        >
          <img src={firstReel.image} alt="" className="absolute inset-0 h-full w-full scale-[1.08] object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/40" />
        </div>
      )}
    </div>
  );
}
