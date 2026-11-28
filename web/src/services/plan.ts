import type { FieldPack, Landmark } from '../types/cepp';
import type { TripItem } from './trip';
import { roadLeg } from '../data/roads';
import { orderStops, packCenter, type LatLng } from '../utils/geo';

export interface PlanPrefs {
  days: number;
  pace: 'relaxed' | 'full';
  likes: string[];
}

const WMO: [number, string][] = [[0, 'clear'], [1, 'mostly clear'], [2, 'partly cloudy'], [3, 'overcast'], [45, 'fog'], [51, 'drizzle'], [61, 'rain'], [71, 'snow'], [80, 'showers'], [95, 'storm']];
const wmo = (c: number) => [...WMO].reverse().find(([k]) => c >= k)?.[1] ?? 'unknown';

/**
 * Everything the planner model needs, computed by us: stop order, real road km/minutes
 * between stops, how long each takes, best time of day, signal, and the cached forecast.
 * The model only arranges it into days; it never has to guess a distance.
 */
export function planContext(pack: FieldPack, items: TripItem[], prefs: PlanPrefs, from: LatLng | null): string {
  const lm = (id?: string) => pack.landmarks.find((l) => l.id === id);
  const placeOf = new Map<string, Landmark>();
  items.forEach((i) => {
    const l = lm(i.landmarkId);
    if (l) placeOf.set(l.id, l);
  });
  const ordered = orderStops(from ?? packCenter(pack), [...placeOf.values()]).stops;

  const legs = ordered.slice(1).map((b, i) => {
    const a = ordered[i];
    const r = roadLeg(a, b);
    return `- ${a.name} → ${b.name}: ${r ? `${r.km} km, ~${r.min} min drive` : 'no road data'}`;
  });

  const lines = items.map((i) => {
    const l = lm(i.landmarkId);
    const act = i.kind === 'activity' ? pack.activities?.find((a) => `act:${a.id}` === i.id) : undefined;
    return `- ${i.title}${l && i.kind === 'activity' ? ` (at ${l.name})` : ''}${l ? ` | takes ${l.duration} | signal ${l.signalWarning}` : ''}${act?.bestTime ? ` | best at ${act.bestTime}` : ''}${l?.tips ? ` | tip: ${l.tips.slice(0, 120)}` : ''}`;
  });

  let weather = '';
  try {
    const wx = JSON.parse(localStorage.getItem(`cepp_wx_${pack.id}`) || 'null') as { days?: { date: string; max: number; min: number; code: number }[] } | null;
    weather = (wx?.days ?? []).slice(0, prefs.days + 1).map((d) => `- ${d.date}: ${wmo(d.code)}, ${Math.round(d.min)}–${Math.round(d.max)}°C`).join('\n');
  } catch {
    /* no forecast cached */
  }

  return [
    `TRAVELER'S LIST (plan ONLY these):\n${lines.join('\n')}`,
    `ROAD DISTANCES (OpenStreetMap, nearest-first order${from ? ' from the traveler' : ''}; use these numbers, never estimate your own):\n${legs.join('\n') || '- single stop'}`,
    weather ? `FORECAST:\n${weather}` : 'FORECAST: not available offline; mention balloon flights depend on morning wind.',
    `PREFERENCES: ${prefs.days} day(s), ${prefs.pace === 'full' ? 'packed days' : 'relaxed pace with long breaks'}${prefs.likes.length ? `, loves ${prefs.likes.join(', ')}` : ''}.`,
    `FORMAT: one heading per day ("Day 1"), time-ordered bullets with morning/afternoon/evening, drive times between stops from the list above, and one backup for bad weather. Put outdoor/balloon/sunset items on the clearest day. Use the exact place names above.`,
  ].join('\n\n');
}
