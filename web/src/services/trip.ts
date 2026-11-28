import { useEffect, useState } from 'react';
import type { FieldPack } from '../types/cepp';
import { ROUTE_THEMES } from '../data/routes';

/** A thing on a city list: a place to see or a thing to do. Ticks are stored on the phone. */
export interface TripItem {
  id: string;
  kind: 'place' | 'activity';
  title: string;
  detail: string;
  image?: string;
  landmarkId?: string;
}

export interface TripList {
  id: string;
  title: string;
  blurb: string;
  itemIds: string[];
}

/** Every place and activity in the city: the pool lists are built from. */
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

/** Ready-made lists: curated ones from the city file first (Essentials), then the route themes, then everything. */
export function presetLists(pack: FieldPack): TripList[] {
  const pool = tripItems(pack);
  const resolve = (raw: string) => pool.find((i) => i.id === `act:${raw}` || i.id === `place:${raw}`)?.id;
  const curated = (pack.lists ?? []).map((l) => ({
    id: l.id,
    title: l.title,
    blurb: l.blurb,
    itemIds: l.ids.map(resolve).filter((x): x is string => Boolean(x)),
  }));
  const themed = ROUTE_THEMES.map((t) => ({
    id: `theme:${t.id}`,
    title: t.title,
    blurb: t.blurb,
    itemIds: pool.filter((i) => {
      const l = pack.landmarks.find((x) => x.id === i.landmarkId);
      return l ? t.pick(l) : false;
    }).map((i) => i.id),
  })).filter((l) => l.itemIds.length >= 2);
  return [...curated, ...themed, { id: 'all', title: 'Everything', blurb: `Every place and thing to do in ${pack.destination}.`, itemIds: pool.map((i) => i.id) }];
}

type Done = Record<string, number>; // id -> timestamp checked
interface Choice {
  active: string; // a preset id, or 'mine'
  mine?: string[];
}
const doneKey = (packId: string) => `cepp_trip_${packId}`;
const listKey = (packId: string) => `cepp_list_${packId}`;
const listeners = new Set<() => void>();

function readJson<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) || 'null') as T) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage blocked */
  }
  listeners.forEach((f) => f());
}

export function useTrip(pack: FieldPack) {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);

  const done = readJson<Done>(doneKey(pack.id), {});
  const choice = readJson<Choice>(listKey(pack.id), { active: '' });
  const pool = tripItems(pack);
  const presets = presetLists(pack);
  const mine: TripList | null = choice.mine
    ? { id: 'mine', title: 'My list', blurb: 'Yours: add, remove, make it fit you.', itemIds: choice.mine }
    : null;
  const lists = mine ? [mine, ...presets] : presets;
  const list = lists.find((l) => l.id === choice.active) ?? presets[0];
  const items = list.itemIds.map((id) => pool.find((i) => i.id === id)).filter((x): x is TripItem => Boolean(x));

  const toggle = (id: string) => {
    const next = { ...done };
    if (next[id]) delete next[id];
    else next[id] = Date.now();
    write(doneKey(pack.id), next);
  };
  const choose = (id: string) => write(listKey(pack.id), { ...choice, active: id });
  /** Any edit turns the current list into "My list", so presets stay intact */
  const edit = (ids: string[]) => write(listKey(pack.id), { active: 'mine', mine: ids });
  const remove = (id: string) => edit(list.itemIds.filter((x) => x !== id));
  const add = (id: string) => edit([...list.itemIds.filter((x) => x !== id), id]);

  return {
    list,
    lists,
    items,
    pool,
    done,
    toggle,
    choose,
    add,
    remove,
    count: items.filter((i) => done[i.id]).length,
    total: items.length,
  };
}
