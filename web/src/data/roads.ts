import type { Landmark } from '../types/cepp';

/** Road legs baked by scripts/road-legs.mjs (OSM via OSRM), keyed "idA|idB". */
type Leg = { km: number; min: number; line: string };
const files = import.meta.glob<{ legs: Record<string, Leg> }>('./cities/*.roads.json', { eager: true });
const LEGS: Record<string, Leg> = Object.assign({}, ...Object.values(files).map((f) => f.legs));

/** Google encoded polyline → [lng, lat][] */
function decode(str: string): [number, number][] {
  const out: [number, number][] = [];
  let i = 0, lat = 0, lng = 0;
  while (i < str.length) {
    for (const k of [0, 1]) {
      let shift = 0, result = 0, b;
      do {
        b = str.charCodeAt(i++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (k === 0) lat += d;
      else lng += d;
    }
    out.push([lng / 1e5, lat / 1e5]);
  }
  return out;
}

export interface RoadPath {
  coords: [number, number][];
  km: number;
  min: number;
  /** false when some leg had no baked road and is drawn straight */
  allRoads: boolean;
}

/** Joins baked road legs for consecutive stops; a missing leg falls back to a straight segment. */
export function roadPath(stops: Landmark[]): RoadPath {
  const coords: [number, number][] = [];
  let km = 0, min = 0, allRoads = true;
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i], b = stops[i + 1];
    const fwd = LEGS[`${a.id}|${b.id}`];
    const leg = fwd ?? LEGS[`${b.id}|${a.id}`];
    if (leg) {
      const pts = decode(leg.line);
      coords.push(...(fwd ? pts : pts.reverse()));
      km += leg.km;
      min += leg.min;
    } else {
      allRoads = false;
      coords.push([a.coordinates.lng, a.coordinates.lat], [b.coordinates.lng, b.coordinates.lat]);
    }
  }
  return { coords, km: Math.round(km), min, allRoads };
}

/** Drive from one place to another, if baked. */
export function roadLeg(a: Landmark, b: Landmark): { km: number; min: number } | null {
  const l = LEGS[`${a.id}|${b.id}`] ?? LEGS[`${b.id}|${a.id}`];
  return l ? { km: l.km, min: l.min } : null;
}

/** Closest baked road to a point: which two places it links and how far off it the point is. */
export function nearestRoad(p: { lat: number; lng: number }): { fromId: string; toId: string; km: number } | null {
  const kx = 111.32 * Math.cos((p.lat * Math.PI) / 180), ky = 110.57; // local flat projection, fine at city scale
  let best: { fromId: string; toId: string; km: number } | null = null;
  for (const [key, leg] of Object.entries(LEGS)) {
    const pts = decode(leg.line);
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = (pts[i][0] - p.lng) * kx, ay = (pts[i][1] - p.lat) * ky;
      const bx = (pts[i + 1][0] - p.lng) * kx, by = (pts[i + 1][1] - p.lat) * ky;
      const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
      const km = Math.hypot(ax + t * dx, ay + t * dy);
      if (!best || km < best.km) {
        const [fromId, toId] = key.split('|');
        best = { fromId, toId, km };
      }
    }
  }
  return best;
}

// self-check: the canonical Google example decodes to its known first point
const _p = decode('_p~iF~ps|U_ulLnnqC');
console.assert(_p[0][1] === 38.5 && _p[0][0] === -120.2 && _p[1][1] === 40.7, 'polyline decode');
