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
    blurb: 'Clay-pot stews, cave wine and village kitchens.',
    code: 'TST',
    pick: (l) => l.category === 'food',
  },
  {
    id: 'history',
    title: 'Ancient & sacred',
    blurb: 'Underground cities, frescoed churches, hermit chimneys.',
    code: 'HIS',
    pick: (l) => l.category === 'heritage' || l.category === 'underground',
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
