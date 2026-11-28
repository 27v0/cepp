import { useEffect, useState } from 'react';
import type { FieldPack, InferenceOrigin } from '../types/cepp';
import { formatDistance, haversineKm, type LatLng } from '../utils/geo';
import { suggestNowHybrid } from './hybridAI';

type Slot = 'sunrise' | 'morning' | 'afternoon' | 'sunset' | 'evening';

function slotFor(hour: number): Slot {
  if (hour < 7) return 'sunrise';
  if (hour < 12) return 'morning';
  if (hour < 16) return 'afternoon';
  if (hour < 19) return 'sunset';
  return 'evening';
}

const SLOT_WORD: Record<Slot, string> = {
  sunrise: 'Early start',
  morning: 'Good morning',
  afternoon: 'This afternoon',
  sunset: 'Golden hour soon',
  evening: 'Tonight',
};

/** Instant, deterministic pick: time of day + distance + what you haven't done yet. */
export function ruleSuggestion(pack: FieldPack, origin: LatLng, done: Record<string, number>, now = new Date()) {
  const slot = slotFor(now.getHours());
  const near = (id?: string) => {
    const l = pack.landmarks.find((x) => x.id === id);
    return l ? { l, km: haversineKm(origin, l.coordinates) } : null;
  };
  const acts = (pack.activities ?? [])
    .filter((a) => !done[`act:${a.id}`])
    .map((a) => ({ a, at: near(a.landmarkId) }))
    .sort((x, y) => Number(y.a.bestTime === slot) - Number(x.a.bestTime === slot) || (x.at?.km ?? 99) - (y.at?.km ?? 99));
  const pick = acts[0];
  if (pick) {
    const where = pick.at ? ` at ${pick.at.l.name.split('(')[0].trim()}, ${formatDistance(pick.at.km)} away` : '';
    return { slot, label: SLOT_WORD[slot], text: `${pick.a.title}${where}.`, landmarkId: pick.a.landmarkId };
  }
  const place = pack.landmarks
    .filter((l) => !done[`place:${l.id}`])
    .map((l) => ({ l, km: haversineKm(origin, l.coordinates) }))
    .sort((a, b) => a.km - b.km)[0];
  if (place) return { slot, label: SLOT_WORD[slot], text: `${place.l.name} is ${formatDistance(place.km)} away and still on your list.`, landmarkId: place.l.id };
  return { slot, label: SLOT_WORD[slot], text: `You've done it all. Time to share your ${pack.destination} wrap.`, landmarkId: undefined };
}

/** Shows the rule line immediately, then upgrades to an AI line (cached per hour/area/progress). */
export function useFriendSuggestion(
  pack: FieldPack,
  origin: LatLng,
  done: Record<string, number>,
  simulateOffline: boolean
) {
  const base = ruleSuggestion(pack, origin, done);
  const doneCount = Object.keys(done).length;
  const cacheKey = `cepp_suggest_${pack.id}_${new Date().getHours()}_${origin.lat.toFixed(2)}_${origin.lng.toFixed(2)}_${doneCount}`;
  const [ai, setAi] = useState<{ text: string; source: InferenceOrigin } | null>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(cacheKey) || 'null');
    } catch {
      return null;
    }
  });

  useEffect(() => {
    let cancelled = false;
    try {
      const hit = sessionStorage.getItem(cacheKey);
      if (hit) {
        setAi(JSON.parse(hit));
        return;
      }
    } catch {
      /* ignore */
    }
    setAi(null);
    const doneTitles = [...pack.landmarks.filter((l) => done[`place:${l.id}`]).map((l) => l.name), ...(pack.activities ?? []).filter((a) => done[`act:${a.id}`]).map((a) => a.title)];
    const nearby = pack.landmarks
      .map((l) => ({ l, km: haversineKm(origin, l.coordinates) }))
      .sort((a, b) => a.km - b.km)
      .slice(0, 5)
      .map(({ l, km }) => `${l.name} (${formatDistance(km)}, ${l.duration})`);
    const context = [
      `Local time: ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} (${base.slot}).`,
      `Closest places: ${nearby.join('; ')}.`,
      doneTitles.length ? `Already done: ${doneTitles.join('; ')}.` : 'Nothing checked off yet.',
      `Ideas for this time of day: ${(pack.activities ?? []).filter((a) => a.bestTime === base.slot && !done[`act:${a.id}`]).map((a) => a.title).join('; ') || 'none'}.`,
    ].join('\n');
    suggestNowHybrid(pack, context, simulateOffline)
      .then((r) => {
        if (cancelled || !r.text) return;
        const v = { text: r.text, source: r.inferenceSource };
        setAi(v);
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify(v));
        } catch {
          /* ignore */
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey, simulateOffline]);

  return { label: base.label, text: ai?.text ?? base.text, source: ai?.source ?? ('local_cache' as InferenceOrigin), landmarkId: base.landmarkId };
}
