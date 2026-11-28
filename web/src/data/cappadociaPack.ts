import type { FieldPack } from '../types/cepp';
import raw from './cities/cappadocia.md?raw';
import { parseCityMarkdown } from './cityMarkdown';

/** Built from the hand-checked city file: edit cities/cappadocia.md, not this. */
export const CAPPADOCIA_PACK: FieldPack = parseCityMarkdown(raw);
