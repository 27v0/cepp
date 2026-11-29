import type { FieldPack } from '../types/cepp';
import { parseCityMarkdown } from './cityMarkdown';
import { CAPPADOCIA_PACK } from './cappadociaPack';

/** Every hand-checked city file in cities/, Cappadocia first. Add a city by adding its .md file. */
const files = import.meta.glob<string>('./cities/*.md', { eager: true, query: '?raw', import: 'default' });
export const BUILTIN_PACKS: FieldPack[] = [
  CAPPADOCIA_PACK,
  ...Object.entries(files)
    .filter(([path]) => !path.endsWith('/cappadocia.md'))
    .map(([, raw]) => parseCityMarkdown(raw)),
];
