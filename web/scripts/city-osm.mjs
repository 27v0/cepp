// Prints a city file's "## Taxi stands" and "## Help nearby" sections from OpenStreetMap (Overpass),
// plus named attractions with a Wikipedia link as place candidates. Nothing here is written by AI.
// Usage: node scripts/city-osm.mjs <south> <west> <north> <east>
const [s, w, n, e] = process.argv.slice(2).map(Number);
if ([s, w, n, e].some((v) => !Number.isFinite(v))) throw new Error('usage: city-osm.mjs south west north east');
const bbox = `${s},${w},${n},${e}`;
const q = `[out:json][timeout:90];(
  nwr[amenity~"^(hospital|clinic|police|pharmacy|taxi)$"](${bbox});
  nwr[tourism~"^(attraction|viewpoint|museum)$"][name][wikipedia](${bbox});
  nwr[historic][name][wikipedia](${bbox});
  nwr[natural~"^(peak|arch|valley|gorge)$"][name][wikipedia](${bbox});
);out center tags;`;

const servers = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
let data;
for (let i = 0; i < 6 && !data; i++) {
  try {
    const r = await fetch(servers[i % 2], { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'User-Agent': 'cepp-city-builder' } });
    if (r.ok) data = await r.json();
    else console.error('overpass', r.status);
  } catch (err) {
    console.error('overpass', err.message);
  }
  if (!data) await new Promise((r) => setTimeout(r, 4000));
}
if (!data) throw new Error('Overpass unavailable');

const pos = (el) => (el.center ? [el.center.lat, el.center.lon] : [el.lat, el.lon]).map((v) => v.toFixed(5)).join(', ');
const phone = (t) => t.phone || t['contact:phone'] || '';
const name = (t) => t['name:en'] && t.name && t['name:en'] !== t.name ? `${t['name:en']} (${t.name})` : t['name:en'] || t.name;
const today = new Date().toISOString().slice(0, 10);
const seen = new Set();
const uniq = (el) => {
  const k = `${el.tags.amenity}|${el.tags.name}|${pos(el).slice(0, 6)}`;
  return seen.has(k) ? false : seen.add(k);
};

const taxi = data.elements.filter((x) => x.tags.amenity === 'taxi' && uniq(x));
console.log(`## Taxi stands\n\n> From OpenStreetMap (amenity=taxi), fetched ${today}. © OpenStreetMap contributors, ODbL.\n`);
for (const t of taxi) console.log(`- ${name(t.tags) || 'Taxi stand'}: ${pos(t)}${phone(t.tags) ? ' · ' + phone(t.tags) : ''}`);

const help = data.elements.filter((x) => /^(hospital|clinic|police|pharmacy)$/.test(x.tags.amenity) && x.tags.name && uniq(x));
console.log(`\n## Help nearby\n\n> Hospitals, clinics, police and pharmacies from OpenStreetMap, fetched ${today}. © OpenStreetMap contributors, ODbL.\n> Format: \`- kind | name: lat, lng · phone\`. Phones come from OSM. None are written by AI.\n`);
for (const h of help.sort((a, b) => a.tags.amenity.localeCompare(b.tags.amenity)))
  console.log(`- ${h.tags.amenity} | ${name(h.tags)}: ${pos(h)}${phone(h.tags) ? ' · ' + phone(h.tags) : ''}${h.tags.emergency === 'yes' ? ' · ER' : ''}`);

console.log('\n<!-- place candidates (OSM name · wikipedia · coords) -->');
for (const p of data.elements.filter((x) => x.tags.wikipedia))
  console.log(`<!-- ${name(p.tags)} · ${p.tags.wikipedia} · ${pos(p)} -->`);
