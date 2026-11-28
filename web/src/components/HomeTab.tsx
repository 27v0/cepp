import { useMemo } from 'react';
import { ArrowUp, ArrowUpRight, Download, Languages, Loader2 } from 'lucide-react';
import type { FieldPack, Landmark } from '../types/cepp';
import type { TabId } from './StatusHeader';
import { routesForPack } from '../data/routes';
import { bearingDeg, compassShort, formatDistance, haversineKm, orderStops, packCenter, useUserLocation } from '../utils/geo';
import { useCityMap } from '../services/offlineMap';
import { useTrip } from '../services/trip';
import { useFriendSuggestion } from '../services/suggest';
import { warmGlyphs } from './MapTab';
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
  onToggleSimulateOffline: () => void;
  onAskAboutLandmark: (l: Landmark) => void;
  onOpenRoute: (themeId: string) => void;
  detectedCity: { name: string; country: string } | null;
  isGeneratingCity: boolean;
  onDownloadDetectedCity: () => void;
}

function readCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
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
  onToggleSimulateOffline,
  onAskAboutLandmark,
  onOpenRoute,
  detectedCity,
  isGeneratingCity,
  onDownloadDetectedCity,
}: HomeTabProps) {
  const loc = useUserLocation();
  const center = useMemo(() => packCenter(pack), [pack]);
  const origin = loc.status === 'ok' ? loc.coords : center;
  const cityMap = useCityMap(pack.mapFile);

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

  const wx = readCache<{ now: { t: number } }>(`cepp_wx_${pack.id}`);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const engine = onDeviceReady ? 'On-device' : effectiveOnline ? 'Cloud' : 'City pack';

  return (
    <div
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
        <section className={`${tile} col-span-4 row-span-2 -mx-4 !rounded-none !rounded-b-[28px] bg-[#2b2a27] text-white sm:-mx-6`}>
          <img src="/images/cappadocia-cover.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/35" />
          <div className="relative flex h-full flex-col justify-between px-5 pb-4 pt-[max(env(safe-area-inset-top),16px)] sm:px-7">
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={onToggleSimulateOffline}
                aria-pressed={!effectiveOnline}
                title="Simulate a dead zone"
                className="font-label inline-flex h-8 items-center gap-1.5 rounded-full bg-black/45 px-3 text-[8px] backdrop-blur"
              >
                <span className={`led ${effectiveOnline ? 'led-on' : 'led-red led-blink'}`} />
                {effectiveOnline ? 'Online' : simulateOffline ? 'Dead zone' : 'Offline'}
                {wx ? ` · ${Math.round(wx.now.t)}°` : ''}
              </button>
              <button
                type="button"
                onClick={() => (cityMap.state === 'ready' ? onOpenTab('map') : cityMap.download(warmGlyphs))}
                disabled={cityMap.state === 'downloading' || (cityMap.state === 'missing' && !effectiveOnline)}
                className="font-label inline-flex h-8 items-center gap-1.5 rounded-full bg-black/45 px-3 text-[8px] backdrop-blur"
              >
                {cityMap.state === 'ready' ? (
                  <><span className="led led-on" /> Offline ready</>
                ) : cityMap.state === 'downloading' ? (
                  <><Loader2 className="h-3 w-3 animate-spin" /> Saving {cityMap.pct}%</>
                ) : (
                  <><Download className="h-3 w-3" /> Save offline</>
                )}
              </button>
            </div>
            <button type="button" onClick={() => onOpenTab('map')} className="text-left">
              <div className="text-[34px] font-semibold leading-none tracking-[-0.03em]">{pack.destination}</div>
              <div className="font-label mt-1.5 text-[9px] text-white/75">{greeting} · {pack.country}</div>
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
          <span className="font-label text-[9px] text-white/60">Nearest</span>
          <div className="relative mx-auto aspect-square h-[44%]">
            <div className="absolute inset-0 rounded-full border border-white/25" />
            {['N', 'E', 'S', 'W'].map((d, i) => (
              <span
                key={d}
                className="font-mono absolute text-[8px] text-white/50"
                style={{ left: `${50 + 60 * Math.sin((i * Math.PI) / 2)}%`, top: `${50 - 60 * Math.cos((i * Math.PI) / 2)}%`, transform: 'translate(-50%,-50%)' }}
              >
                {d}
              </span>
            ))}
            <ArrowUp className="absolute inset-0 m-auto h-[55%] w-[55%] text-[var(--red)]" style={{ transform: `rotate(${nearest.deg}deg)` }} strokeWidth={2.5} />
          </div>
          <div>
            <div className="font-dot text-[22px] leading-none">
              {formatDistance(nearest.km)} <span className="text-[13px] text-white/60">{compassShort(nearest.deg)}</span>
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
      <button type="button" onClick={onOpenTrip} className={`${tile} panel col-span-2 flex flex-col justify-center gap-1.5 px-4`}>
        <div className="flex items-baseline justify-between">
          <span className="font-label text-[8px] text-[var(--muted)]">Your list</span>
          <span className="font-dot text-[18px] leading-none">{trip.count}<span className="text-[11px] text-[var(--muted)]">/{trip.total}</span></span>
        </div>
        <div className="flex flex-wrap gap-[3px]" aria-hidden="true">
          {trip.items.map((it) => (
            <span key={it.id} className={`h-1.5 w-1.5 rounded-full ${trip.done[it.id] ? 'bg-[var(--red)]' : 'bg-[var(--rule)]'}`} />
          ))}
        </div>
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
    </div>
  );
}
