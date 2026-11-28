import { useEffect, useState } from 'react';
import type { FieldPack } from '../types/cepp';

/** One checklist per city: places to see + things to do. Stored on the phone. */
export interface TripItem {
  id: string;
  kind: 'place' | 'activity';
  title: string;
  detail: string;
  image?: string;
  landmarkId?: string;
}

export function tripItems(pack: FieldPack): TripItem[] {
  const places: TripItem[] = pack.landmarks.map((l) => ({
    id: `place:${l.id}`,
    kind: 'place',
    title: l.name,
    detail: l.summary,
    image: l.image,
    landmarkId: l.id,
  }));
  const acts: TripItem[] = (pack.activities ?? []).map((a) => ({
    id: `act:${a.id}`,
    kind: 'activity',
    title: a.title,
    detail: a.detail,
    image: pack.landmarks.find((l) => l.id === a.landmarkId)?.image,
    landmarkId: a.landmarkId,
  }));
  return [...acts, ...places];
}

type Done = Record<string, number>; // id -> timestamp checked
const key = (packId: string) => `cepp_trip_${packId}`;
const listeners = new Set<() => void>();

function read(packId: string): Done {
  try {
    return JSON.parse(localStorage.getItem(key(packId)) || '{}') as Done;
  } catch {
    return {};
  }
}

export function useTrip(pack: FieldPack) {
  const [done, setDone] = useState<Done>(() => read(pack.id));
  useEffect(() => {
    setDone(read(pack.id));
    const l = () => setDone(read(pack.id));
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, [pack.id]);

  const toggle = (id: string) => {
    const next = { ...read(pack.id) };
    if (next[id]) delete next[id];
    else next[id] = Date.now();
    try {
      localStorage.setItem(key(pack.id), JSON.stringify(next));
    } catch {
      /* storage blocked */
    }
    listeners.forEach((f) => f());
  };

  const items = tripItems(pack);
  return { items, done, toggle, count: items.filter((i) => done[i.id]).length, total: items.length };
}
