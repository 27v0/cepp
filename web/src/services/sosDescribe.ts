import { getGenerativeModel, InferenceMode } from 'firebase/ai';
import { detectOnDeviceStatus, getFirebaseServices } from './firebase';
import type { FieldPack, InferenceOrigin } from '../types/cepp';
import { bearingDeg, haversineKm, type LatLng } from '../utils/geo';
import { nearestRoad } from '../data/roads';
import type { MapFacts } from './mapLocate';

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
  /** Same facts as a fixed sentence: shown when there is no model or its answer fails the check. */
  template: string | null;
}

/**
 * All the hard facts come from code, broad to narrow: city > town > village from the offline map,
 * the nearest named map feature and road (OSM), then the city file's places for what it looks like.
 */
export function sosFacts(pack: FieldPack, at: LatLng, accuracyM: number, map?: MapFacts | null): SosFacts {
  const allowed = new Set<string>(['112']);
  const dirAfter = new Map<string, string>();
  const keep = (s: string) => {
    for (const n of s.match(/\d+(?:,\d+)?/g) ?? []) allowed.add(n);
    return s;
  };
  const near = pack.landmarks
    .map((l) => ({ l, km: haversineKm(l.coordinates, at), deg: bearingDeg(l.coordinates, at) }))
    .sort((a, b) => a.km - b.km)
    .filter((n, i) => i === 0 || n.km < 5) // a place 40 km away helps no rescuer
    .slice(0, map?.poi ? 1 : 3);
  const phrase = (km: number, deg: number) => {
    const dist = keep(trDist(km));
    dirAfter.set(dist.split(' ')[0], stemOf(trDir(deg))!);
    return `${dist} ${iAmAt(trDir(deg))}`;
  };
  const chain = [map?.city, map?.town, map?.village].filter((x): x is string => !!x).map(keep);
  const lines: string[] = [];
  if (chain.length) lines.push(`AREA, broad to narrow: ${chain.join(' > ')}`);
  const poiPhrase = map?.poi && phrase(map.poi.km, map.poi.deg);
  if (map?.poi) lines.push(`MAP POINT: ${keep(map.poi.name)} (${map.poi.kind}) — say exactly "${poiPhrase}" about it.`);
  const placePhrases = near.map(({ km, deg }) => phrase(km, deg));
  near.forEach(({ l }, i) =>
    lines.push(`PLACE: ${l.localName} — say exactly "${placePhrases[i]}" about it. Looks like: ${keep(l.summary.replace(/\.+$/, ''))}.`)
  );
  const mapRoad = map?.road && `${keep(map.road.name)}${map.road.ref ? ` (${keep(map.road.ref)})` : ''}`;
  if (map?.road && mapRoad) {
    lines.push(map.road.km < 0.03 ? `ROAD: caller is on ${mapRoad}.` : `ROAD: ${mapRoad} is ${keep(trDist(map.road.km))} away.`);
  }
  const road = mapRoad ? null : nearestRoad(at);
  // Baked legs have no road names, so name the road by the closer place it leads to.
  const ends = road ? [road.fromId, road.toId].map((id) => pack.landmarks.find((l) => l.id === id)).filter((l) => !!l) : [];
  const toward = ends.sort((a, b) => haversineKm(a.coordinates, at) - haversineKm(b.coordinates, at))[0];
  if (road && toward) {
    lines.push(
      road.km < 0.05
        ? `ROAD: caller is on the road to ${toward.localName}.`
        : `ROAD: the road to ${toward.localName} is ${keep(trDist(road.km))} away.`
    );
  }
  lines.push(`GPS ACCURACY: ±${keep(String(Math.round(accuracyM)))} m.`);
  const anchor = map?.poi ? `${map.poi.name}: yaklaşık ${poiPhrase}.` : near[0] ? `${near[0].l.localName}: yaklaşık ${placePhrases[0]}.` : '';
  const template =
    pack.localLanguage === 'Turkish' && (chain.length || anchor)
      ? [`Acil durum. ${chain.join(', ')}${chain.length ? '.' : ''}`, anchor, mapRoad ? `${mapRoad} yakınında.` : ''].filter(Boolean).join(' ')
      : null;
  return {
    lines,
    allowedNumbers: allowed,
    dirAfter,
    // the narrowest names: the village and the map point a rescuer would drive to
    mustMention: [map?.village ?? map?.town, map?.poi?.name ?? near[0]?.l.localName].filter((x): x is string => !!x),
    rejectEnglish: pack.localLanguage !== 'English',
    template,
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
  const prompt = `A tourist in ${pack.destination} is calling the 112 emergency operator. Write what they should read out, in ${pack.localLanguage}, first person, at most 3 short sentences and 45 words.
Go from broad to narrow: first the AREA names in order, then the MAP POINT and each PLACE with its "say exactly" phrase word for word, then the road. Add at most one short "Looks like" detail, without numbers, translated into ${pack.localLanguage}. Every word must be ${pack.localLanguage} except names.
Use ONLY the facts below. Do not add any number, name, direction or detail that is not in them. Write every number as digits, exactly as given. No GPS coordinates, no greeting.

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

// self-check: invented numbers and a missing nearest place are both rejected
{
  const f: SosFacts = { lines: [], allowedNumbers: new Set(['112', '350', '1,2', '2,7']), dirAfter: new Map([['350', 'kuzey'], ['2,7', 'kuzeydoğu']]), mustMention: ['Paşabağ'], rejectEnglish: true, template: null };
  console.assert(checkDescription('Paşabağ’ın 350 m kuzeyindeyim, Aşk Vadisi’nin 2,7 km kuzeydoğusundayım, yoldan 1,2 km uzakta.', f), 'sos check ok');
  console.assert(!checkDescription('Paşabağ’ın 350 m kuzeyindeyim, Aşk Vadisi 2,7 km güneydoğumda.', f), 'sos check flipped direction');
  console.assert(!checkDescription('Paşabağ’ın 350 m kuzeyindeyim, batıda bir dere var.', f), 'sos check stray direction');
  console.assert(!checkDescription('Paşabağ’ın 350 m kuzeyindeyim. I am on the road.', f), 'sos check english');
  console.assert(!checkDescription('Paşabağ’ın 400 m kuzeyindeyim.', f), 'sos check bad number');
  console.assert(!checkDescription('Paşabağ’ın 350 m kuzeyindeyim, yol kırk metre uzakta.', f), 'sos check spelled number');
  console.assert(!checkDescription('Göreme’nin 350 m kuzeyindeyim.', f), 'sos check missing place');
}
