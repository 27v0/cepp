import type { FieldPack } from '../types/cepp';
import { CAPPADOCIA_PACK } from './cappadociaPack';

// Only Cappadocia ships on the web: cities/petra.md and zion.md have no offline map file yet.
export const BUILTIN_PACKS: FieldPack[] = [CAPPADOCIA_PACK];
