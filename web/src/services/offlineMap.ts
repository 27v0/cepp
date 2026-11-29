import { useEffect, useState } from 'react';
import { FileSource, PMTiles, Protocol } from 'pmtiles';
import maplibregl from 'maplibre-gl';

/**
 * Offline maps: each city ships ONE open-source vector tile file (Protomaps PMTiles,
 * built from OpenStreetMap). We download it whole while online, keep it in Cache Storage,
 * and MapLibre reads tiles straight out of that local Blob — no tile server, no signal.
 */
const CACHE = 'cepp-city-maps-v1';

let protocol: Protocol | null = null;
function ensureProtocol(): Protocol {
  if (!protocol) {
    protocol = new Protocol();
    maplibregl.addProtocol('pmtiles', protocol.tile);
  }
  return protocol;
}

/** PMTiles v3 files start with the ASCII magic "PMTiles". */
async function looksLikePmtiles(blob: Blob): Promise<boolean> {
  if (blob.size < 1024) return false;
  const head = new Uint8Array(await blob.slice(0, 7).arrayBuffer());
  return String.fromCharCode(...head) === 'PMTiles';
}

export async function isCityMapSaved(url: string): Promise<boolean> {
  try {
    const c = await caches.open(CACHE);
    const hit = await c.match(url);
    if (!hit) return false;
    if (await looksLikePmtiles(await hit.blob())) return true;
    await c.delete(url); // e.g. an HTML fallback page saved by mistake
    return false;
  } catch {
    return false;
  }
}

export async function downloadCityMap(url: string, onProgress: (pct: number) => void): Promise<void> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Map download failed (${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    if (total) onProgress(Math.round((got / total) * 100));
  }
  const blob = new Blob(chunks as BlobPart[], { type: 'application/octet-stream' });
  if (!(await looksLikePmtiles(blob))) throw new Error('Downloaded file is not a map');
  const c = await caches.open(CACHE);
  await c.put(url, new Response(blob, { headers: { 'content-length': String(blob.size) } }));
  onProgress(100);
}

/** The saved city map file, readable with no network; null if it was never saved. */
export async function openSavedMap(url: string): Promise<PMTiles | null> {
  try {
    const c = await caches.open(CACHE);
    const hit = await c.match(url);
    if (!hit) return null;
    const blob = await hit.blob();
    return new PMTiles(new FileSource(new File([blob], url.split('/').pop() || 'city.pmtiles')));
  } catch {
    return null;
  }
}

/** Returns a `pmtiles://` source URL backed by the locally saved file, or null if not saved. */
export async function localPmtilesUrl(url: string): Promise<string | null> {
  const p = ensureProtocol();
  const tiles = await openSavedMap(url);
  if (!tiles) return null;
  p.add(tiles);
  return `pmtiles://${tiles.source.getKey()}`;
}

// ---------- shared React hook: one download state for Home + Map ----------

export type CityMapState = 'checking' | 'missing' | 'downloading' | 'ready' | 'unavailable';
const listeners = new Set<() => void>();
const progress: Record<string, { state: CityMapState; pct: number }> = {};

function emit() {
  listeners.forEach((l) => l());
}

export function useCityMap(mapFile: string | undefined) {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  useEffect(() => {
    if (!mapFile || progress[mapFile]) return;
    progress[mapFile] = { state: 'checking', pct: 0 };
    void isCityMapSaved(mapFile).then((ok) => {
      progress[mapFile] = { state: ok ? 'ready' : 'missing', pct: ok ? 100 : 0 };
      emit();
    });
  }, [mapFile]);

  const cur: { state: CityMapState; pct: number } = mapFile
    ? progress[mapFile] ?? { state: 'checking', pct: 0 }
    : { state: 'unavailable', pct: 0 };

  const download = async (beforeStart?: () => void) => {
    if (!mapFile || cur.state === 'downloading') return;
    beforeStart?.();
    progress[mapFile] = { state: 'downloading', pct: 0 };
    emit();
    try {
      await downloadCityMap(mapFile, (pct) => {
        progress[mapFile] = { state: 'downloading', pct };
        emit();
      });
      progress[mapFile] = { state: 'ready', pct: 100 };
    } catch {
      progress[mapFile] = { state: 'missing', pct: 0 };
    }
    emit();
  };

  return { state: cur.state, pct: cur.pct, download };
}
