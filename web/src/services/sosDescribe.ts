import { getGenerativeModel, InferenceMode } from 'firebase/ai';
import { detectOnDeviceStatus, getFirebaseServices } from './firebase';
import type { FieldPack, InferenceOrigin } from '../types/cepp';
import { bearingDeg, haversineKm, type LatLng } from '../utils/geo';
import { nearestRoad } from '../data/roads';

export const TR_DIRS = ['kuzeyi', 'kuzeydoğusu', 'doğusu', 'güneydoğusu', 'güneyi', 'güneybatısı', 'batısı', 'kuzeybatısı'];
const trDir = (deg: number) => TR_DIRS[Math.round(deg / 45) % 8];
// Longest first, so "kuzeydoğusu" isn't read as "kuzey".
const STEMS = ['kuzeydoğu', 'kuzeybatı', 'güneydoğu', 'güneybatı', 'kuzey', 'güney', 'doğu', 'batı'];
const stemOf = (word: string) => STEMS.find((st) => word.toLocaleLowerCase('tr-TR').startsWith(st));
/** "güneybatısı" → "güneybatısındayım": a ready phrase, so the model never flips the point of view. */
const iAmAt = (dir: string) => dir + (/[eiöü][^aeıioöuü]*$/.test(dir) ? 'ndeyim' : 'ndayım');
/** Rounded so a rescuer hears a clean number, and so the checker has an exact set to match. */
const trDist = (km: number) => (km < 1 ? `${Math.max(10, Math.round(km * 100) * 10)} m` : `${km.toFixed(1).replace('.', ',')} km`);

export interface SosFacts {
  lines: string[];
  /** Every number the model may say; anything else in its answer means it made something up. */
  allowedNumbers: Set<string>;
  /** distance → the only direction that may follow it */
  dirAfter: Map<string, string>;
  mustMention: string[];
  /** The city file's notes are English; an operator can't use them pasted in untranslated. */
  rejectEnglish: boolean;
}

/** All the hard facts come from code. One landmark only: a call for help is read out in one breath. */
export function sosFacts(pack: FieldPack, at: LatLng): SosFacts {
  const allowed = new Set<string>(['112']);
  const keep = (s: string) => {
    for (const n of s.match(/\d+(?:,\d+)?/g) ?? []) allowed.add(n);
    return s;
  };
  const near = pack.landmarks.reduce((a, b) => (haversineKm(b.coordinates, at) < haversineKm(a.coordinates, at) ? b : a));
  const dist = keep(trDist(haversineKm(near.coordinates, at)));
  const dir = trDir(bearingDeg(near.coordinates, at));
  const lines = [`PLACE: ${keep(near.localName)} — say exactly "${dist} ${iAmAt(dir)}" about it.`];
  // Baked legs have no road names, so name the road by the closer place it leads to.
  const road = nearestRoad(at);
  const ends = road ? [road.fromId, road.toId].map((id) => pack.landmarks.find((l) => l.id === id)).filter((l) => !!l) : [];
  const toward = ends.sort((a, b) => haversineKm(a.coordinates, at) - haversineKm(b.coordinates, at))[0];
  if (road && toward) {
    lines.push(
      road.km < 0.05
        ? `ROAD: caller is on the road to ${keep(toward.localName)}.`
        : `ROAD: the road to ${keep(toward.localName)} is ${keep(trDist(road.km))} away.`
    );
  }
  return {
    lines,
    allowedNumbers: allowed,
    dirAfter: new Map([[dist.split(' ')[0], stemOf(dir)!]]),
    mustMention: [near.localName],
    rejectEnglish: pack.localLanguage !== 'English',
  };
}

/** Rejects an answer with a number not in the facts, a direction on the wrong distance, or no nearest place. */
export function checkDescription(text: string, facts: SosFacts): boolean {
  const nums = text.match(/\d+(?:[.,]\d+)?/g) ?? [];
  if (!nums.every((n) => facts.allowedNumbers.has(n.replace('.', ',')))) return false;
  const words = text.match(/[a-zçğıöşü]+/gi) ?? [];
  const dirWords = words.filter((w) => stemOf(w)).length;
  let checked = 0;
  for (const m of text.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:m|km|metre|kilometre)\s+([a-zçğıöşü]+)/gi)) {
    const st = stemOf(m[2]);
    if (!st) continue;
    if (facts.dirAfter.get(m[1].replace('.', ',')) !== st) return false;
    checked++;
  }
  // numbers spelled out ("kırk metre") would slip past the digit check
  if (/(^|[^a-zçğıöşü])(iki|üç|dört|beş|yedi|sekiz|dokuz|yirmi|otuz|kırk|elli|altmış|yetmiş|seksen|doksan|yüz|bin|two|three|four|five|ten|twenty|thirty|forty|fifty|hundred)(?![a-zçğıöşü])/i.test(text)) return false;
  if (facts.rejectEnglish && /\b(the|and|with|of|is|am|on|road|near|I)\b/.test(text)) return false;
  if (dirWords !== checked) return false; // a direction with no distance in front: can't verify it
  const low = text.toLocaleLowerCase('tr-TR');
  return facts.mustMention.every((m) => low.includes(m.toLocaleLowerCase('tr-TR').split(' ')[0]));
}

/**
 * Turns the facts into a sentence an operator understands. On-device when Nano exists, so the
 * location never leaves the phone; cloud lite only as a second choice while online.
 */
export async function describeLocationHybrid(
  pack: FieldPack,
  facts: SosFacts
): Promise<{ text: string; inferenceSource: InferenceOrigin }> {
  // The direction and spelled-number checks only know Turkish so far; elsewhere we keep the template.
  if (pack.localLanguage !== 'Turkish') throw new Error(`No fact check for ${pack.localLanguage} yet`);
  const { ai } = getFirebaseServices();
  if (!ai) throw new Error('AI not configured');
  const nano = await detectOnDeviceStatus();
  if (!navigator.onLine && nano !== 'available') throw new Error('No model offline');
  const mode = nano === 'available' ? InferenceMode.ONLY_ON_DEVICE : InferenceMode.ONLY_IN_CLOUD;
  const model = getGenerativeModel(ai, { mode, inCloudParams: { model: 'gemini-3.5-flash-lite' } });
  const prompt = `A tourist in ${pack.destination} is calling the 112 emergency operator. Write what they read out, in plain ${pack.localLanguage}, first person, at most 2 short sentences after the opening and 25 words in total.
Start with exactly "Yardıma ihtiyacım var." Then the PLACE with its "say exactly" phrase word for word, then the road if there is one. No scenery, no greeting, no GPS coordinates.
Use ONLY the facts below. Do not add any number, name, direction or detail that is not in them. Write every number as digits, exactly as given.

${facts.lines.join('\n')}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await Promise.race([
      model.generateContent(prompt),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 12000)),
    ]);
    const text = res.response.text().trim().replace(/^["“]|["”]$/g, '');
    if (checkDescription(text, facts)) return { text, inferenceSource: mode === InferenceMode.ONLY_IN_CLOUD ? 'in_cloud' : 'on_device' };
    console.warn('[Cepp] SOS description rejected by fact check:', text);
  }
  throw new Error('Description failed the fact check twice');
}

const UNITS = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'];
const TENS = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
const spell = (n: number): string =>
  n === 0
    ? 'sıfır'
    : [
        n >= 1000 && (n < 2000 ? 'bin' : `${spell(Math.floor(n / 1000))} bin`),
        Math.floor(n / 100) % 10 > 0 && `${Math.floor(n / 100) % 10 > 1 ? UNITS[Math.floor(n / 100) % 10] + ' ' : ''}yüz`,
        TENS[Math.floor(n / 10) % 10],
        UNITS[n % 10],
      ]
        .filter(Boolean)
        .join(' ');
const SOUNDS: Record<string, string> = { a: 'ah', e: 'eh', ı: 'uh', i: 'ee', o: 'oh', ö: 'ur', u: 'oo', ü: 'ew', c: 'j', ç: 'ch', ş: 'sh', j: 'zh', ğ: '' };
const isVowel = (c: string) => 'aeıioöuü'.includes(c);

/** Read-it-like-English spelling of Turkish (port of Android Sos.kt). A consonant before a vowel starts a syllable. */
export function pronounce(turkish: string): string {
  const spoken = turkish
    .replace(/(\d+),(\d+)/g, (_, a, b) => `${spell(+a)} virgül ${spell(+b)}`)
    .replace(/\d+/g, (n) => spell(+n))
    .replace(/(?<!\p{L})km(?!\p{L})/gu, 'kilometre')
    .replace(/(?<!\p{L})m(?!\p{L})/gu, 'metre')
    .replace(/&/g, 've');
  return spoken.replace(/\p{L}+/gu, (match) => {
    const word = [...match.toLocaleLowerCase('tr-TR').replace(/â/g, 'a')];
    const starts = word
      .map((c, i) => (i > 0 && isVowel(c) ? (isVowel(word[i - 1]) ? i : i - 1) : 0))
      .filter((i) => i > 0 && word.slice(0, i).some(isVowel));
    const cuts = [0, ...starts, word.length];
    return cuts
      .slice(1)
      .map((to, k) => word.slice(cuts[k], to).map((c) => SOUNDS[c] ?? c).join(''))
      .join('-');
  });
}

console.assert(pronounce('Yardıma 1,4 km') === 'yahr-duh-mah beer veer-gewl durrt kee-loh-meht-reh', 'sos pronounce', pronounce('Yardıma 1,4 km'));

// self-check: invented numbers and a missing nearest place are both rejected
{
  const f: SosFacts = { lines: [], allowedNumbers: new Set(['112', '350', '1,2', '2,7']), dirAfter: new Map([['350', 'kuzey'], ['2,7', 'kuzeydoğu']]), mustMention: ['Paşabağ'], rejectEnglish: true };
  console.assert(checkDescription('Paşabağ’ın 350 m kuzeyindeyim, Aşk Vadisi’nin 2,7 km kuzeydoğusundayım, yoldan 1,2 km uzakta.', f), 'sos check ok');
  console.assert(!checkDescription('Paşabağ’ın 350 m kuzeyindeyim, Aşk Vadisi 2,7 km güneydoğumda.', f), 'sos check flipped direction');
  console.assert(!checkDescription('Paşabağ’ın 350 m kuzeyindeyim, batıda bir dere var.', f), 'sos check stray direction');
  console.assert(!checkDescription('Paşabağ’ın 350 m kuzeyindeyim. I am on the road.', f), 'sos check english');
  console.assert(!checkDescription('Paşabağ’ın 400 m kuzeyindeyim.', f), 'sos check bad number');
  console.assert(!checkDescription('Paşabağ’ın 350 m kuzeyindeyim, yol kırk metre uzakta.', f), 'sos check spelled number');
  console.assert(!checkDescription('Göreme’nin 350 m kuzeyindeyim.', f), 'sos check missing place');
}
