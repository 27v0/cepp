import { useMemo, useState } from 'react';
import { Phone, RefreshCw } from 'lucide-react';
import type { FieldPack } from '../types/cepp';
import { bearingDeg, compassShort, formatDistance, haversineKm, packCenter, useUserLocation } from '../utils/geo';

interface Stand {
  id: number;
  lat: number;
  lng: number;
  name?: string;
  phone?: string;
}

/** Taxi stands come from OpenStreetMap (never from the AI) and are cached for offline use. */
function useTaxiStands(pack: FieldPack, online: boolean) {
  const key = `cepp_taxi_${pack.id}`;
  const [data, setData] = useState<{ at: number; stands: Stand[] } | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || 'null');
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    if (!online || loading) return;
    setLoading(true);
    try {
      const lats = pack.landmarks.map((l) => l.coordinates.lat);
      const lngs = pack.landmarks.map((l) => l.coordinates.lng);
      const bbox = [Math.min(...lats) - 0.05, Math.min(...lngs) - 0.05, Math.max(...lats) + 0.05, Math.max(...lngs) + 0.05].map((n) => n.toFixed(3)).join(',');
      const q = `[out:json][timeout:25];nwr["amenity"="taxi"](${bbox});out center 60;`;
      // Public Overpass servers get busy: try mirrors in turn
      let json: unknown = null;
      for (const url of ['https://overpass.kumi.systems/api/interpreter', 'https://overpass-api.de/api/interpreter']) {
        try {
          const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: q }), signal: AbortSignal.timeout(8000) });
          if (res.ok) {
            json = await res.json();
            break;
          }
        } catch {
          /* next mirror */
        }
      }
      if (!json) throw new Error('Overpass unavailable');
      const data = json as { elements: { id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] };
      const stands = data.elements
        .map((e) => ({
          id: e.id,
          lat: e.lat ?? e.center?.lat ?? 0,
          lng: e.lon ?? e.center?.lon ?? 0,
          name: e.tags?.name,
          phone: e.tags?.phone || e.tags?.['contact:phone'],
        }))
        .filter((s) => s.lat);
      const next = { at: Date.now(), stands };
      setData(next);
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* keep the saved list */
    } finally {
      setLoading(false);
    }
  };


  const baked: Stand[] = (pack.taxiStands ?? []).map((t, i) => ({ id: -i - 1, ...t }));
  return { stands: data?.stands?.length ? data.stands : baked, at: data?.at ?? null, loading, refresh };
}

export function LocalGuide({ pack, effectiveOnline }: { pack: FieldPack; effectiveOnline: boolean }) {
  const sections = pack.local ?? [];
  const [active, setActive] = useState(0);
  const loc = useUserLocation();
  const origin = loc.status === 'ok' ? loc.coords : packCenter(pack);
  const taxi = useTaxiStands(pack, effectiveOnline);

  const nearestStands = useMemo(
    () =>
      taxi.stands
        .map((s) => ({ s, km: haversineKm(origin, s), dir: compassShort(bearingDeg(origin, s)) }))
        .sort((a, b) => a.km - b.km)
        .slice(0, 3),
    [taxi.stands, origin]
  );

  if (sections.length === 0) return null;
  const section = sections[Math.min(active, sections.length - 1)];
  const isTransport = /getting around/i.test(section.title);

  return (
    <section>
      <header className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="font-label text-[10px] text-[var(--muted)]">What your friend would tell you</p>
          <h2 className="mt-1 text-[28px] font-semibold leading-none tracking-[-0.03em]">Like a local</h2>
        </div>
        {pack.checkedAt && (
          <span className="font-label inline-flex items-center gap-1.5 text-[9px] text-[var(--muted)]">
            <span className="led led-on" /> Checked {new Date(pack.checkedAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
          </span>
        )}
      </header>

      <div className="rail -mx-4 mb-3 px-4 !gap-2 sm:-mx-6 sm:px-6" role="tablist" aria-label="Local topics">
        {sections.map((s, i) => (
          <button
            key={s.title}
            type="button"
            role="tab"
            aria-selected={i === active}
            onClick={() => setActive(i)}
            className={`h-10 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold transition ${
              i === active ? 'bg-[var(--ink)] text-white' : 'border border-[var(--rule)] bg-[var(--card)]'
            }`}
          >
            {s.title}
          </button>
        ))}
      </div>

      <div className="panel divide-y divide-[var(--rule)]" role="tabpanel">
        {section.items.map((it) => (
          <div key={it.name + it.text} className="px-5 py-4">
            {it.name && <div className="text-[15px] font-semibold">{it.name}</div>}
            <p className="mt-0.5 text-sm leading-relaxed text-[var(--ink-2)]">{it.text}</p>
          </div>
        ))}

        {isTransport && (
          <div className="px-5 py-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[15px] font-semibold">Taxi stands near you</div>
                <div className="font-label mt-0.5 text-[9px] text-[var(--muted)]">From OpenStreetMap · saved for offline</div>
              </div>
              <button
                type="button"
                onClick={taxi.refresh}
                disabled={!effectiveOnline || taxi.loading}
                aria-label="Refresh taxi stands"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--rule)] disabled:opacity-40"
              >
                <RefreshCw className={`h-4 w-4 ${taxi.loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
            {nearestStands.length ? (
              <ul className="mt-3 space-y-2">
                {nearestStands.map(({ s, km, dir }) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--paper)] px-4 py-3">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{s.name ?? 'Taxi stand (taksi durağı)'}</span>
                      <span className="font-mono text-[11px] text-[var(--muted)]">{formatDistance(km)} {dir}</span>
                    </span>
                    {s.phone ? (
                      <a href={`tel:${s.phone.replace(/\s/g, '')}`} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--ink)] px-4 text-xs font-semibold text-white">
                        <Phone className="h-3.5 w-3.5" /> Call
                      </a>
                    ) : (
                      <span className="font-label text-[8px] text-[var(--muted)]">Walk up</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-[var(--muted)]">
                {taxi.loading ? 'Looking…' : effectiveOnline ? 'No stands mapped nearby. Ask your hotel to call one.' : 'Connect once to save nearby stands.'}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
