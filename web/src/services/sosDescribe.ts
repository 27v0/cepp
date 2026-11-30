import { getGenerativeModel, InferenceMode } from 'firebase/ai';
import { detectOnDeviceStatus, getFirebaseServices } from './firebase';
import type { InferenceOrigin } from '../types/cepp';
import { haversineKm, type LatLng } from '../utils/geo';

// Port of android data/Sos.kt: province, district, village, street come from OpenStreetMap
// (baked by scripts/sos-places.mjs). The model only writes them into a fixed sentence.
interface SosMap {
  /** lines are flat lat, lon, lat, lon… */
  districts: { name: string; province: string; lines: number[][] }[];
  places: { name: string; kind: string; at: number[] }[];
  streets: { name: string; line: number[] }[];
}

export interface SosAddress {
  /** Slot name → value, broadest first. Only what the map knows. */
  slots: [string, string][];
  sentence: string;
  english: string;
}

/** Ray casting over the loose outline segments; their order does not matter. */
function contains(lines: number[][], at: LatLng) {
  let inside = false;
  for (const l of lines)
    for (let i = 0; i < l.length - 2; i += 2) {
      const [y1, x1, y2, x2] = l.slice(i, i + 4);
      if (y1 > at.lat !== y2 > at.lat && at.lng < x1 + ((at.lat - y1) / (y2 - y1)) * (x2 - x1)) inside = !inside;
    }
  return inside;
}

function metersToLine(at: LatLng, line: number[]) {
  const kx = 111320 * Math.cos((at.lat * Math.PI) / 180);
  const ky = 110540;
  let best = Infinity;
  for (let i = 0; i < line.length - 2; i += 2) {
    const ax = (line[i + 1] - at.lng) * kx;
    const ay = (line[i] - at.lat) * ky;
    const dx = (line[i + 3] - at.lng) * kx - ax;
    const dy = (line[i + 2] - at.lat) * ky - ay;
    const len = dx * dx + dy * dy;
    const t = len === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

const VILLAGES = ['town', 'village', 'hamlet'];

/** Null outside the mapped districts: then only the GPS position is shown. */
export function addressIn(map: SosMap, at: LatLng, accuracyM: number): SosAddress | null {
  const district = map.districts.find((d) => contains(d.lines, at));
  if (!district) return null;
  const nearest = (withinKm: number, wanted: (kind: string) => boolean) =>
    map.places
      .filter((p) => wanted(p.kind))
      .map((p) => ({ name: p.name, at: { lat: p.at[0], lng: p.at[1] } }))
      .map((p) => ({ ...p, km: haversineKm(p.at, at) }))
      .filter((p) => p.km < withinKm && contains(district.lines, p.at))
      .sort((a, b) => a.km - b.km)[0]?.name;
  const districtName = district.name.replace(`${district.province} `, '');
  const village = nearest(2.5, (k) => VILLAGES.includes(k));
  let quarter = nearest(0.6, (k) => !VILLAGES.includes(k));
  if (quarter && !quarter.includes('Mahalle')) quarter += ' Mahallesi';
  // a poor fix would name the wrong street
  const street =
    accuracyM > 100
      ? undefined
      : map.streets.map((s) => ({ name: s.name, m: metersToLine(at, s.line) })).sort((a, b) => a.m - b.m).find((s) => s.m < 80)?.name;
  const slots: [string, string][] = [['il', district.province], ['ilçe', districtName]];
  if (village && village !== districtName) slots.push(['köy', village]);
  if (quarter) slots.push(['mahalle', quarter]);
  if (street) slots.push(['sokak', street]);
  const values = slots.map(([, v]) => v);
  return {
    slots,
    sentence: `Yardıma ihtiyacım var. ${values.join(', ')} civarındayım.`,
    english: `I need help. I am near ${[...values].reverse().join(', ')}.`,
  };
}

export async function sosAddress(at: LatLng, accuracyM: number): Promise<SosAddress | null> {
  // a lazy chunk, so the service worker precaches it and it works offline; same file Android ships
  const map = (await import('../../../android/app/src/main/assets/map/cappadocia.sos.json')).default;
  return addressIn(map, at, accuracyM);
}

const plain = (s: string) => (s.toLocaleLowerCase('tr-TR').match(/[\p{L}\p{N}]+/gu) ?? []).join(' ');

/** Anything but the template with the map's values (punctuation and case aside) is rejected. */
export const checkSentence = (text: string, address: SosAddress) => plain(text) === plain(address.sentence);

/**
 * Has the model write the call for help into the fixed template: Nano when there is one, so the
 * location never leaves the phone; cloud lite otherwise. Throws when offline or rejected.
 */
export async function describeLocationHybrid(address: SosAddress): Promise<{ text: string; inferenceSource: InferenceOrigin }> {
  const { ai } = getFirebaseServices();
  if (!ai) throw new Error('AI not configured');
  const nano = await detectOnDeviceStatus();
  if (!navigator.onLine && nano !== 'available') throw new Error('No model offline');
  const mode = nano === 'available' ? InferenceMode.ONLY_ON_DEVICE : InferenceMode.ONLY_IN_CLOUD;
  const model = getGenerativeModel(ai, { mode, inCloudParams: { model: 'gemini-3.5-flash-lite' } });
  const prompt = `Fill in this Turkish sentence for a call to the 112 emergency operator.
Template: Yardıma ihtiyacım var. ${address.slots.map(([k]) => `{${k}}`).join(', ')} civarındayım.
${address.slots.map(([k, v]) => `{${k}} = ${v}`).join('\n')}
Reply with the filled sentence only. Copy each value exactly. Add, remove or change nothing else.`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await Promise.race([
      model.generateContent(prompt),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 12000)),
    ]);
    const text = res.response.text().trim().replace(/^["“]|["”]$/g, '');
    if (checkSentence(text, address)) return { text, inferenceSource: mode === InferenceMode.ONLY_IN_CLOUD ? 'in_cloud' : 'on_device' };
    console.warn('[Cepp] SOS sentence rejected:', text);
  }
  throw new Error('Sentence failed the check twice');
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

// self-check: only the exact template with the map's values passes
{
  const map: SosMap = {
    districts: [{ name: 'Nevşehir Merkez', province: 'Nevşehir', lines: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0]] }],
    places: [],
    streets: [{ name: 'Test Sokak', line: [0.5, 0.4, 0.5, 0.6] }],
  };
  const a = addressIn(map, { lat: 0.5, lng: 0.5 }, 10)!;
  console.assert(a.sentence === 'Yardıma ihtiyacım var. Nevşehir, Merkez, Test Sokak civarındayım.', 'sos address', a.sentence);
  console.assert(checkSentence('yardıma ihtiyacım var, Nevşehir Merkez Test Sokak civarındayım', a), 'sos check ok');
  console.assert(!checkSentence(`${a.sentence} Hemen gelin.`, a), 'sos check extra words');
  console.assert(addressIn(map, { lat: 2, lng: 2 }, 10) === null, 'sos outside the map');
}
