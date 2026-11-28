import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { layers, namedFlavor } from '@protomaps/basemaps';
import { ArrowUpRight, Download, Eye, Footprints, Landmark as Columns, Layers, List, LocateFixed, Mountain, Navigation, Sparkles, Utensils, X } from 'lucide-react';
import type { FieldPack, InferenceOrigin, Landmark, LandmarkCategory } from '../types/cepp';
import { roadPath } from '../data/roads';
import { pickPlacesHybrid } from '../services/hybridAI';

const CAT_ICON: Record<LandmarkCategory, typeof Mountain> = {
  valley: Mountain,
  underground: Layers,
  heritage: Columns,
  viewpoint: Eye,
  food: Utensils,
  trail: Footprints,
};
const ORIGIN_LABEL: Record<InferenceOrigin, string> = { on_device: 'On-device AI', in_cloud: 'Cloud AI', local_cache: 'Offline rules' };
import { bearingDeg, compassShort, formatDistance, haversineKm, packCenter, useUserLocation } from '../utils/geo';
import { localPmtilesUrl, useCityMap } from '../services/offlineMap';

interface MapTabProps {
  pack: FieldPack;
  effectiveOnline: boolean;
  onAskAboutLandmark: (landmark: Landmark) => void;
  route?: { title: string; stops: Landmark[] } | null;
  onClearRoute?: () => void;
  simulateOffline?: boolean;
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
  // Quiet greys so our red pins and route carry the colour
  const flavor = {
    ...namedFlavor('light'),
    background: '#edece7', earth: '#efeee9', water: '#cfd6d8', park_a: '#e4e5dc', park_b: '#e4e5dc', wood_a: '#e2e3da', wood_b: '#e2e3da',
    scrub_a: '#e7e7df', scrub_b: '#e7e7df', glacier: '#f4f4f0', sand: '#ece8dd', buildings: '#dedcd5',
    highway: '#ffffff', major: '#ffffff', highway_casing_late: '#d6d4cc', major_casing_late: '#d6d4cc',
  };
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

export function MapTab({ pack, effectiveOnline, onAskAboutLandmark, route: themeRoute, onClearRoute, simulateOffline }: MapTabProps) {
  const [aiPick, setAiPick] = useState<{ title: string; stops: Landmark[]; note: string; source: InferenceOrigin } | null>(null);
  const [ask, setAsk] = useState('');
  const [asking, setAsking] = useState(false);
  const route = aiPick ?? themeRoute ?? null;
  const road = useMemo(() => (route && route.stops.length > 1 ? roadPath(route.stops) : null), [route]);
  const loc = useUserLocation();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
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

  // 3. Pins: one element per place, content rendered by React through a portal
  const [pinEls, setPinEls] = useState<Record<string, HTMLElement>>({});
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const els: Record<string, HTMLElement> = {};
    const markers = pack.landmarks.map((l) => {
      const el = document.createElement('div');
      els[l.id] = el;
      return new maplibregl.Marker({ element: el }).setLngLat([l.coordinates.lng, l.coordinates.lat]).addTo(map);
    });
    setPinEls(els);
    // labels only when zoomed in; icons alone read better from afar
    const onZoom = () => map.getContainer().classList.toggle('pins-far', map.getZoom() < 11.3);
    onZoom();
    map.on('zoom', onZoom);
    return () => {
      map.off('zoom', onZoom);
      markers.forEach((m) => m.remove());
    };
  }, [pack.landmarks, mapReady]);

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
      if (route?.stops.length === 1) {
        const s = route.stops[0];
        setSelectedId(s.id);
        map.flyTo({ center: [s.coordinates.lng, s.coordinates.lat], zoom: 13, duration: 0 });
      }
      if (!route || route.stops.length < 2) return;
      map.addSource('route', {
        type: 'geojson',
        data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: road!.coords } },
      });
      map.addLayer({
        id: 'route',
        type: 'line',
        source: 'route',
        paint: road!.allRoads ? { 'line-color': '#d71921', 'line-width': 4, 'line-opacity': 0.85 } : { 'line-color': '#d71921', 'line-width': 3, 'line-dasharray': [0.5, 2] },
        layout: { 'line-cap': 'round' },
      });
      const b = new maplibregl.LngLatBounds();
      road!.coords.forEach((c) => b.extend(c));
      map.fitBounds(b, { padding: { top: 210, left: 50, right: 50, bottom: 270 }, maxZoom: 13 });
    };
    if (map.isStyleLoaded()) apply();
    else map.once('load', apply);
  }, [route, road, mapState, mapReady]);

  const flyTo = (l: Landmark) => {
    setSelectedId(l.id);
    mapRef.current?.flyTo({ center: [l.coordinates.lng, l.coordinates.lat], zoom: 13 });
  };

  const kmFrom = (l: Landmark) => (loc.status === 'ok' ? haversineKm(loc.coords, l.coordinates) : null);
  const submitAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = ask.trim();
    if (!q || asking) return;
    setAsking(true);
    try {
      const r = await pickPlacesHybrid(pack, q, kmFrom, simulateOffline);
      const stops = r.ids.map((id) => pack.landmarks.find((l) => l.id === id)!).filter(Boolean);
      setAiPick({ title: q, stops, note: r.note, source: r.inferenceSource });
      if (stops[0]) setSelectedId(stops[0].id);
      if (stops.length === 1) mapRef.current?.flyTo({ center: [stops[0].coordinates.lng, stops[0].coordinates.lat], zoom: 13 });
      setAsk('');
    } finally {
      setAsking(false);
    }
  };
  const closeRoute = () => {
    if (aiPick) setAiPick(null);
    else onClearRoute?.();
  };
  const stopNo = (id: string) => (route ? route.stops.findIndex((s) => s.id === id) + 1 : 0);
  const selKm = selected ? kmFrom(selected) : null;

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
        <div ref={containerRef} className="h-full w-full" />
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

      {pack.landmarks.map((l) => {
        const el = pinEls[l.id];
        if (!el) return null;
        const Icon = CAT_ICON[l.category] ?? Mountain;
        const n = stopNo(l.id);
        const sel = l.id === selectedId;
        return createPortal(
          <button type="button" onClick={() => setSelectedId(l.id)} className={`cepp-pin ${sel ? 'is-selected' : ''} ${route && !n ? 'is-dim' : ''}`} aria-label={l.name}>
            <span className="cepp-pin-dot">{n ? <span className="font-dot text-[13px] leading-none">{n}</span> : sel && l.image ? <img src={l.image} alt="" /> : <Icon className="h-3.5 w-3.5" />}</span>
            <span className="cepp-pin-label">{l.name.split('(')[0].trim()}</span>
          </button>,
          el,
          l.id
        );
      })}

      {/* Top overlay: route or ask bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 px-4 pt-[max(env(safe-area-inset-top),14px)]">
        {route ? (
          <div className="panel-ink pointer-events-auto mx-auto max-w-md p-4 shadow-[0_12px_30px_rgba(0,0,0,0.25)]">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-label text-[9px] text-white/60">
                  {aiPick ? `${ORIGIN_LABEL[aiPick.source]} · ` : 'Route · '}
                  {route.stops.length} {route.stops.length === 1 ? 'stop' : 'stops'}
                  {road && road.allRoads ? ` · ${road.km} km · ~${road.min} min drive` : ''}
                </p>
                <h3 className="truncate text-lg font-semibold">{route.title}</h3>
                {aiPick?.note && <p className="mt-0.5 line-clamp-2 text-xs text-white/75">{aiPick.note}</p>}
              </div>
              {(aiPick || onClearRoute) && (
                <button type="button" onClick={closeRoute} aria-label="Close route" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/30">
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
          <form onSubmit={submitAsk} className="pointer-events-auto mr-12 flex h-12 max-w-md items-center gap-2 rounded-full bg-[var(--card)]/95 pl-4 pr-1.5 shadow-[0_6px_18px_rgba(0,0,0,0.12)] backdrop-blur">
            <span className={`led shrink-0 ${mapState === 'ready' ? 'led-on' : 'led-off'}`} title={mapState === 'ready' ? 'Offline map saved' : 'Map not saved'} />
            <input
              value={ask}
              onChange={(e) => setAsk(e.target.value)}
              placeholder={`Ask your friend: quiet sunset in ${pack.destination}?`}
              aria-label="Ask the map"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--muted)]"
            />
            <button type="submit" disabled={!ask.trim() || asking} aria-label="Find places" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] text-white disabled:opacity-30">
              <Sparkles className={`h-4 w-4 ${asking ? 'animate-pulse' : ''}`} />
            </button>
          </form>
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
                    <div className="font-label text-[8px] text-[var(--muted)]">
                      {selected.category} · {selected.duration}
                      {selKm !== null && ` · ${formatDistance(selKm)} ${loc.status === 'ok' ? compassShort(bearingDeg(loc.coords, selected.coordinates)) : ''}`}
                    </div>
                    <h3 className="truncate text-[15px] font-semibold">{selected.name}</h3>
                    <p className="line-clamp-1 text-xs text-[var(--ink-2)]">{selected.summary}</p>
                  </div>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${selected.coordinates.lat},${selected.coordinates.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Directions to ${selected.name}`}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--rule)]"
                  >
                    <Navigation className="h-4 w-4" />
                  </a>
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
