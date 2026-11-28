import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { layers, namedFlavor } from '@protomaps/basemaps';
import { ArrowUpRight, Download, LocateFixed } from 'lucide-react';
import type { FieldPack, Landmark } from '../types/cepp';
import { bearingDeg, compassShort, formatDistance, haversineKm, packCenter, useUserLocation } from '../utils/geo';
import { localPmtilesUrl, useCityMap } from '../services/offlineMap';

interface MapTabProps {
  pack: FieldPack;
  effectiveOnline: boolean;
  onAskAboutLandmark: (landmark: Landmark) => void;
  route?: { title: string; stops: Landmark[] } | null;
  onClearRoute?: () => void;
}

const GLYPHS = 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf';

/** Pre-warm the label fonts so the service worker has them for offline use. */
export function warmGlyphs() {
  const stacks = ['Noto Sans Regular', 'Noto Sans Medium', 'Noto Sans Italic'];
  const ranges = ['0-255', '256-511', '8192-8447'];
  stacks.forEach((s) =>
    ranges.forEach((r) => fetch(GLYPHS.replace('{fontstack}', encodeURIComponent(s)).replace('{range}', r)).catch(() => {}))
  );
}

function buildStyle(pmtilesUrl: string): maplibregl.StyleSpecification {
  const flavor = { ...namedFlavor('light'), background: '#edece7', earth: '#efeee9', water: '#c9d3d6' };
  return {
    version: 8,
    glyphs: GLYPHS,
    sprite: 'https://protomaps.github.io/basemaps-assets/sprites/v4/light',
    sources: {
      protomaps: {
        type: 'vector',
        url: pmtilesUrl,
        attribution: '© <a href="https://openstreetmap.org">OpenStreetMap</a> · Protomaps',
      },
    },
    layers: layers('protomaps', flavor, { lang: 'en' }),
  };
}

export function MapTab({ pack, effectiveOnline, onAskAboutLandmark, route, onClearRoute }: MapTabProps) {
  const loc = useUserLocation();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const meRef = useRef<maplibregl.Marker | null>(null);

  const [selectedId, setSelectedId] = useState<string>(pack.landmarks[0]?.id ?? '');
  const [mapReady, setMapReady] = useState(false);
  const selected = pack.landmarks.find((l) => l.id === selectedId) ?? pack.landmarks[0];

  const mapFile = pack.mapFile;
  const { state: mapState, pct, download } = useCityMap(mapFile);

  const startDownload = () => download(warmGlyphs);

  // 2. Build the map from the local file
  useEffect(() => {
    if (mapState !== 'ready' || !mapFile || !containerRef.current || mapRef.current) return;
    let disposed = false;
    void localPmtilesUrl(mapFile).then((url) => {
      if (disposed || !url || !containerRef.current) return;
      const c = packCenter(pack);
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: buildStyle(url),
        center: [c.lng, c.lat],
        zoom: 10,
        attributionControl: { compact: true },
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
      mapRef.current = map;
      map.on('load', () => {
        map.resize();
        const all = new maplibregl.LngLatBounds();
        pack.landmarks.forEach((l) => all.extend([l.coordinates.lng, l.coordinates.lat]));
        if (!all.isEmpty()) map.fitBounds(all, { padding: { top: 40, left: 40, right: 40, bottom: 150 }, duration: 0 });
        setMapReady(true); // re-render so pins, me-dot and route get placed
      });
    });
    return () => {
      disposed = true;
    };
  }, [mapState, mapFile, pack]);

  // Tear down on city change / unmount
  useEffect(
    () => () => {
      mapRef.current?.remove();
      mapRef.current = null;
      setMapReady(false);
    },
    [pack.id]
  );

  // 3. Pins
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = pack.landmarks.map((l) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `cepp-map-pill ${l.id === selectedId ? 'is-selected' : ''}`;
      el.style.transform = 'none';
      el.textContent = l.name.split('(')[0].trim().slice(0, 20);
      el.addEventListener('click', () => setSelectedId(l.id));
      return new maplibregl.Marker({ element: el }).setLngLat([l.coordinates.lng, l.coordinates.lat]).addTo(map);
    });
  });

  // 4. Me
  useEffect(() => {
    const map = mapRef.current;
    if (!map || loc.status !== 'ok') return;
    if (!meRef.current) {
      const el = document.createElement('div');
      el.className = 'cepp-user-dot';
      meRef.current = new maplibregl.Marker({ element: el }).setLngLat([loc.coords.lng, loc.coords.lat]).addTo(map);
    } else {
      meRef.current.setLngLat([loc.coords.lng, loc.coords.lat]);
    }
  });

  // 5. Route line
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      if (map.getLayer('route')) map.removeLayer('route');
      if (map.getSource('route')) map.removeSource('route');
      if (!route || route.stops.length < 2) return;
      map.addSource('route', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: route.stops.map((s) => [s.coordinates.lng, s.coordinates.lat]) },
        },
      });
      map.addLayer({
        id: 'route',
        type: 'line',
        source: 'route',
        paint: { 'line-color': '#d71921', 'line-width': 3, 'line-dasharray': [0.5, 2] },
        layout: { 'line-cap': 'round' },
      });
      const b = new maplibregl.LngLatBounds();
      route.stops.forEach((s) => b.extend([s.coordinates.lng, s.coordinates.lat]));
      map.fitBounds(b, { padding: 56, maxZoom: 13 });
    };
    if (map.isStyleLoaded()) apply();
    else map.once('load', apply);
  }, [route, mapState, mapReady]);

  const flyTo = (l: Landmark) => {
    setSelectedId(l.id);
    mapRef.current?.flyTo({ center: [l.coordinates.lng, l.coordinates.lat], zoom: 13 });
  };

  const sorted = useMemo(() => {
    const o = loc.status === 'ok' ? loc.coords : null;
    return pack.landmarks
      .map((l) => ({ l, km: o ? haversineKm(o, l.coordinates) : null, dir: o ? compassShort(bearingDeg(o, l.coordinates)) : null }))
      .sort((a, b) => (a.km ?? 0) - (b.km ?? 0));
  }, [pack.landmarks, loc]);

  return (
    <div className="space-y-6">
      {route && (
        <div className="panel-ink p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-label text-[10px] text-white/60">Route · {route.stops.length} stops</p>
              <h3 className="mt-1 text-xl font-semibold">{route.title}</h3>
            </div>
            {onClearRoute && (
              <button type="button" onClick={onClearRoute} className="font-label h-10 rounded-full border border-white/30 px-3 text-[10px]">
                Clear
              </button>
            )}
          </div>
          <ol className="mt-4 space-y-2">
            {route.stops.map((s, i) => (
              <li key={s.id}>
                <button type="button" onClick={() => flyTo(s)} className="flex w-full items-center gap-3 text-left text-sm">
                  <span className="font-dot w-6 text-lg leading-none text-white/60">{i + 1}</span>
                  <span className="flex-1">{s.name}</span>
                  <span className="font-mono text-[11px] text-white/50">{s.duration}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="relative overflow-hidden rounded-[24px] border border-[var(--rule)] bg-[var(--card)]">
        {mapState === 'ready' ? (
          <div ref={containerRef} className="h-[460px] w-full" />
        ) : (
          <div className="flex h-[300px] flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="font-label text-[10px] text-[var(--muted)]">Offline map</p>
            {mapState === 'downloading' ? (
              <>
                <div className="font-dot text-5xl leading-none">{pct}%</div>
                <div className="h-1 w-48 overflow-hidden rounded-full bg-[var(--rule)]">
                  <div className="h-full bg-[var(--ink)] transition-all" style={{ width: `${pct}%` }} />
                </div>
                <p className="text-sm text-[var(--muted)]">Saving {pack.destination} to your phone…</p>
              </>
            ) : mapState === 'missing' ? (
              <>
                <p className="max-w-xs text-sm text-[var(--ink-2)]">
                  Save the {pack.destination} map while you have internet. It keeps working when your signal drops.
                </p>
                <button
                  type="button"
                  disabled={!effectiveOnline}
                  onClick={startDownload}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--ink)] px-5 text-sm font-semibold text-white disabled:opacity-40"
                >
                  <Download className="h-4 w-4" /> {effectiveOnline ? 'Save map to phone' : 'Needs internet to save'}
                </button>
              </>
            ) : mapState === 'unavailable' ? (
              <p className="max-w-xs text-sm text-[var(--muted)]">No offline map for this city yet. Distances below still work with GPS.</p>
            ) : null}
          </div>
        )}

        {mapState === 'ready' && selected && (
          <div className="absolute inset-x-3 bottom-3 z-10 rounded-[20px] border border-[var(--rule)] bg-[var(--card)] p-4 shadow-[0_12px_32px_rgba(0,0,0,0.16)]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-label text-[9px] text-[var(--muted)]">{selected.category} · {selected.duration}</div>
                <h3 className="mt-1 truncate text-lg font-semibold">{selected.name}</h3>
                <p className="mt-1 line-clamp-2 text-xs text-[var(--ink-2)]">{selected.summary}</p>
              </div>
              <button
                type="button"
                onClick={() => onAskAboutLandmark(selected)}
                className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full bg-[var(--ink)] px-4 text-xs font-semibold text-white"
              >
                Ask <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <section>
        <p className="font-label mb-3 flex items-center gap-2 text-[10px] text-[var(--muted)]">
          <LocateFixed className="h-3.5 w-3.5" />
          {loc.status === 'ok' ? 'Live distance · GPS works without signal' : 'Turn on location for live distances'}
        </p>
        <div className="panel divide-y divide-[var(--rule)]">
          {sorted.map(({ l, km, dir }) => (
            <button key={l.id} type="button" onClick={() => flyTo(l)} className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-[#efeee9]">
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{l.name}</span>
                <span className="block truncate text-xs text-[var(--muted)]">{l.localName}</span>
              </span>
              {km !== null && <span className="font-dot shrink-0 text-lg leading-none">{formatDistance(km)} <span className="font-mono text-[11px] text-[var(--muted)]">{dir}</span></span>}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
