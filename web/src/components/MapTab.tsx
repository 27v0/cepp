import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { layers, namedFlavor } from '@protomaps/basemaps';
import { ArrowUpRight, Download, List, LocateFixed, X } from 'lucide-react';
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
  const [listOpen, setListOpen] = useState(false);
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
      map.addControl(new maplibregl.NavigationControl({ showCompass: true, showZoom: false }), 'top-right');
      mapRef.current = map;
      map.on('load', () => {
        map.resize();
        const all = new maplibregl.LngLatBounds();
        pack.landmarks.forEach((l) => all.extend([l.coordinates.lng, l.coordinates.lat]));
        if (!all.isEmpty()) map.fitBounds(all, { padding: { top: 90, left: 40, right: 40, bottom: 230 }, duration: 0 });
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
      map.fitBounds(b, { padding: { top: 170, left: 50, right: 50, bottom: 230 }, maxZoom: 13 });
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
    <div className="fixed inset-0 z-0 bg-[var(--paper)]">
      {/* The map is the screen */}
      {mapState === 'ready' ? (
        <div ref={containerRef} className="absolute inset-0" />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-8 text-center">
          <p className="font-label text-[10px] text-[var(--muted)]">Offline map</p>
          {mapState === 'downloading' ? (
            <>
              <div className="font-dot text-6xl leading-none">{pct}%</div>
              <div className="h-1 w-48 overflow-hidden rounded-full bg-[var(--rule)]">
                <div className="h-full bg-[var(--ink)] transition-all" style={{ width: `${pct}%` }} />
              </div>
              <p className="text-sm text-[var(--muted)]">Saving {pack.destination} to your phone…</p>
            </>
          ) : mapState === 'missing' ? (
            <>
              <p className="max-w-xs text-[15px] text-[var(--ink-2)]">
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
            <p className="max-w-xs text-sm text-[var(--muted)]">No offline map for this city yet.</p>
          ) : null}
        </div>
      )}

      {/* Top overlay: route or city chip */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 px-4 pt-[max(env(safe-area-inset-top),14px)]">
        {route ? (
          <div className="panel-ink pointer-events-auto mx-auto max-w-md p-4 shadow-[0_12px_30px_rgba(0,0,0,0.25)]">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-label text-[9px] text-white/60">Route · {route.stops.length} stops</p>
                <h3 className="truncate text-lg font-semibold">{route.title}</h3>
              </div>
              {onClearRoute && (
                <button type="button" onClick={onClearRoute} aria-label="Close route" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/30">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="rail mt-3 !gap-1.5 !pb-0">
              {route.stops.map((st, i) => (
                <button key={st.id} type="button" onClick={() => flyTo(st)} className={`flex h-9 items-center gap-2 rounded-full px-3 text-xs font-semibold ${st.id === selectedId ? 'bg-white text-[var(--ink)]' : 'bg-white/10'}`}>
                  <span className="font-dot text-[13px]">{i + 1}</span>
                  <span className="whitespace-nowrap">{st.name.split('(')[0].trim()}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-[var(--card)]/95 px-4 py-2.5 shadow-[0_6px_18px_rgba(0,0,0,0.12)] backdrop-blur">
            <span className={`led ${mapState === 'ready' ? 'led-on' : 'led-off'}`} />
            <span className="text-sm font-semibold">{pack.destination}</span>
            <span className="font-label text-[8px] text-[var(--muted)]">{mapState === 'ready' ? 'Offline map' : 'Not saved'}</span>
          </div>
        )}
      </div>

      {/* Bottom overlay: selected place + places sheet, above the dock */}
      <div className="absolute inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom),12px)+76px)] z-10 px-4">
        <div className="mx-auto max-w-md">
          {listOpen ? (
            <div className="panel max-h-[46dvh] overflow-y-auto shadow-[0_12px_32px_rgba(0,0,0,0.18)]">
              <div className="sticky top-0 flex items-center justify-between border-b hairline bg-[var(--card)] px-5 py-3">
                <span className="font-label inline-flex items-center gap-1.5 text-[9px] text-[var(--muted)]">
                  <LocateFixed className="h-3.5 w-3.5" /> {loc.status === 'ok' ? 'Closest first · GPS' : 'All places'}
                </span>
                <button type="button" onClick={() => setListOpen(false)} aria-label="Close list" className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--rule)]">
                  <X className="h-4 w-4" />
                </button>
              </div>
              {sorted.map(({ l, km, dir }) => (
                <button key={l.id} type="button" onClick={() => { flyTo(l); setListOpen(false); }} className="flex w-full items-center gap-3 border-b hairline px-4 py-3 text-left last:border-0 hover:bg-[#efeee9]">
                  {l.image && <img src={l.image} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{l.name}</span>
                    <span className="block truncate text-xs text-[var(--muted)]">{l.localName}</span>
                  </span>
                  {km !== null && <span className="font-dot shrink-0 text-base leading-none">{formatDistance(km)} <span className="font-mono text-[10px] text-[var(--muted)]">{dir}</span></span>}
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {selected && mapState === 'ready' && (
                <div className="panel flex items-center gap-3 p-3 shadow-[0_12px_32px_rgba(0,0,0,0.16)]">
                  {selected.image && <img src={selected.image} alt="" className="h-16 w-16 shrink-0 rounded-2xl object-cover" />}
                  <div className="min-w-0 flex-1">
                    <div className="font-label text-[8px] text-[var(--muted)]">{selected.category} · {selected.duration}</div>
                    <h3 className="truncate text-[15px] font-semibold">{selected.name}</h3>
                    <p className="line-clamp-1 text-xs text-[var(--ink-2)]">{selected.summary}</p>
                  </div>
                  <button type="button" onClick={() => onAskAboutLandmark(selected)} className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full bg-[var(--ink)] px-3.5 text-xs font-semibold text-white">
                    Ask <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <button type="button" onClick={() => setListOpen(true)} className="font-label mx-auto flex h-10 items-center gap-2 rounded-full bg-[var(--ink)] px-4 text-[9px] text-white shadow-[0_6px_18px_rgba(0,0,0,0.2)]">
                <List className="h-3.5 w-3.5" /> All {pack.landmarks.length} places
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
