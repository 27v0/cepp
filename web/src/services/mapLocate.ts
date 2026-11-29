import { PMTiles } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import { openSavedMap } from './offlineMap';
import { bearingDeg, type LatLng } from '../utils/geo';

/** What the offline map (OSM via Protomaps) says is around a point, broad to narrow. */
export interface MapFacts {
  city?: string;
  town?: string;
  village?: string;
  poi?: { name: string; kind: string; km: number; deg: number };
  road?: { name: string; ref?: string; km: number };
}

type Hit = { name: string; kind: string; detail: string; ref?: string; km: number; at: LatLng };

// Hotels and admin labels are named but useless to a rescuer looking for you.
const SKIP_POI = new Set(['administrative', 'hotel', 'guest_house', 'hostel', 'motel', 'apartment']);
const LANDMARK_POI = new Set([
  'place_of_worship', 'attraction', 'peak', 'viewpoint', 'museum', 'school', 'townhall', 'hospital',
  'clinic', 'fuel', 'parking', 'post_office', 'police', 'castle', 'archaeological_site', 'ruins', 'monument', 'cemetery',
]);

/** Reads 3×3 tiles around the point at one zoom and returns every named feature with its distance. */
async function featuresNear(tiles: PMTiles, at: LatLng, z: number, layer: string): Promise<Hit[]> {
  const n = 2 ** z;
  const r = (at.lat * Math.PI) / 180;
  const cx = Math.floor(((at.lng + 180) / 360) * n);
  const cy = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  const kx = 111.32 * Math.cos(r), ky = 110.57; // flat projection, fine at city scale
  const out: Hit[] = [];
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      const t = await tiles.getZxy(z, cx + dx, cy + dy).catch(() => undefined);
      const l = t && new VectorTile(new Pbf(new Uint8Array(t.data))).layers[layer];
      if (!l) continue;
      for (let i = 0; i < l.length; i++) {
        const f = l.feature(i);
        const name = f.properties['name'];
        if (typeof name !== 'string' || !name) continue;
        const toLL = (p: { x: number; y: number }): LatLng => {
          const yy = Math.PI * (1 - (2 * (cy + dy + p.y / l.extent)) / n);
          return { lat: (Math.atan(Math.sinh(yy)) * 180) / Math.PI, lng: ((cx + dx + p.x / l.extent) / n) * 360 - 180 };
        };
        let best = Infinity, bestAt = at;
        for (const ring of f.loadGeometry()) {
          const pts = ring.map(toLL);
          for (let j = 0; j < pts.length; j++) {
            const a = pts[j], b = pts[Math.min(j + 1, pts.length - 1)];
            const ax = (a.lng - at.lng) * kx, ay = (a.lat - at.lat) * ky;
            const ex = (b.lng - a.lng) * kx, ey = (b.lat - a.lat) * ky, len = ex * ex + ey * ey;
            const s = len ? Math.max(0, Math.min(1, -(ax * ex + ay * ey) / len)) : 0;
            const km = Math.hypot(ax + s * ex, ay + s * ey);
            if (km < best) [best, bestAt] = [km, { lat: a.lat + s * (b.lat - a.lat), lng: a.lng + s * (b.lng - a.lng) }];
          }
        }
        const ref = f.properties['ref'];
        out.push({
          name,
          kind: String(f.properties['kind'] ?? ''),
          detail: String(f.properties['kind_detail'] ?? ''),
          ref: typeof ref === 'string' ? ref : undefined,
          km: best,
          at: bestAt,
        });
      }
    }
  return out.sort((a, b) => a.km - b.km);
}

/** Offline: reads the saved city map. Online with no saved map, reads the same file over the network. */
export async function mapFacts(mapFile: string | undefined, at: LatLng): Promise<MapFacts | null> {
  if (!mapFile) return null;
  const tiles = (await openSavedMap(mapFile)) ?? (navigator.onLine ? new PMTiles(mapFile) : null);
  if (!tiles) return null;
  try {
    const [cities, towns, villages, pois, roads] = await Promise.all([
      featuresNear(tiles, at, 8, 'places'),
      featuresNear(tiles, at, 9, 'places'),
      featuresNear(tiles, at, 13, 'places'),
      featuresNear(tiles, at, 15, 'pois'),
      featuresNear(tiles, at, 15, 'roads'),
    ]);
    const city = cities.find((p) => p.detail === 'city');
    const town = towns.find((p) => p.detail === 'town' && p.km < 25);
    const village = villages.find((p) => p.km < 6 && p.name !== town?.name);
    const named = pois.filter((p) => !SKIP_POI.has(p.kind) && p.km < 1.5);
    // a mosque or a peak is still there next year and every local knows it; a rental shop isn't
    const poi = named.find((p) => LANDMARK_POI.has(p.kind)) ?? named[0];
    const road = roads.find((p) => p.km < 1 && p.kind !== 'path');
    return {
      city: city?.name,
      town: town?.name,
      village: village?.name,
      // direction FROM the place TO the caller, the way a rescuer reads it
      poi: poi && { name: poi.name, kind: poi.kind, km: poi.km, deg: bearingDeg(poi.at, at) },
      road: road && { name: road.name, ref: road.ref, km: road.km },
    };
  } catch (e) {
    console.warn('[Cepp] map lookup failed:', e);
    return null;
  }
}
