import type { FieldPack, Landmark } from '../types/cepp';

export interface RouteTheme {
  id: string;
  title: string;
  blurb: string;
  code: string; // short dot-matrix label
  pick: (l: Landmark) => boolean;
}

/** Themed routes are derived from each city pack, so any AI-generated city gets them too. */
export const ROUTE_THEMES: RouteTheme[] = [
  {
    id: 'taste',
    title: 'Taste tour',
    blurb: 'Where the locals eat, and what they eat.',
    code: 'TST',
    pick: (l) => l.category === 'food',
  },
  {
    id: 'history',
    title: 'Ancient & sacred',
    blurb: 'Old stones, sacred places and the stories behind them.',
    code: 'HIS',
    // visitor centres and base towns are 'heritage' for the map pin, not history stops
    pick: (l) => (l.category === 'heritage' || l.category === 'underground') && !l.tags.some((t) => t === 'start' || t === 'town'),
  },
  {
    id: 'popular',
    title: 'The classics',
    blurb: 'The views everyone comes for, timed to skip the crowds.',
    code: 'POP',
    pick: (l) => l.category === 'viewpoint' || l.category === 'valley',
  },
];

export function routesForPack(pack: FieldPack) {
  return ROUTE_THEMES.map((t) => ({ theme: t, stops: pack.landmarks.filter(t.pick) })).filter(
    (r) => r.stops.length >= 2
  );
}
