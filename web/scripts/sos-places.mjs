// Bakes what SOS may name (OSM districts, villages/neighbourhoods, named streets): node scripts/sos-places.mjs
import { writeFile } from 'node:fs/promises';

// the same districts as city-area.mjs, grouped by province
const provinces = {
  'Nevşehir': [282342, 281359, 281083, 282354, 281360, 282353, 281228, 281080],
  'Aksaray': [1717636, 1717635],
};
const out = new URL('../../android/app/src/main/assets/map/cappadocia.sos.json', import.meta.url);
const ids = Object.values(provinces).flat();

async function overpass(query) {
  const res = await fetch(process.env.OVERPASS ?? 'https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'User-Agent': 'map-data-script' },
    body: new URLSearchParams({ data: `[out:json][timeout:180];${query}` }),
  });
  if (!res.ok) throw new Error(`Overpass ${res.status}`);
  return (await res.json()).elements;
}

const rels = await overpass(`rel(id:${ids});out geom;`);
if (rels.length !== ids.length) throw new Error(`got ${rels.length} districts`);
const inside = `rel(id:${ids});map_to_area->.a;`;
const nodes = await overpass(`${inside}node(area.a)[place~"^(town|village|hamlet|suburb|quarter|neighbourhood)$"][name];out;`);
const ways = await overpass(`${inside}way(area.a)[highway][name];out geom;`);

const r = (v) => +v.toFixed(5);
const data = {
  // outer ways as loose segments: point-in-polygon by ray casting needs no ring order
  districts: rels.map((rel) => ({
    name: rel.tags.name,
    province: Object.keys(provinces).find((p) => provinces[p].includes(rel.id)),
    lines: rel.members.filter((m) => m.type === 'way' && m.role === 'outer').map((m) => m.geometry.flatMap((p) => [r(p.lat), r(p.lon)])),
  })),
  places: nodes.map((n) => ({ name: n.tags.name, kind: n.tags.place, at: [r(n.lat), r(n.lon)] })),
  streets: ways.map((w) => ({ name: w.tags.name, line: w.geometry.flatMap((p) => [r(p.lat), r(p.lon)]) })),
};
await writeFile(out, JSON.stringify(data));
console.log(data.districts.map((d) => `${d.name}/${d.province}`).join(', '));
const kinds = {};
for (const p of data.places) kinds[p.kind] = (kinds[p.kind] ?? 0) + 1;
console.log(kinds, 'streets', data.streets.length, [...new Set(data.streets.map((s) => s.name))].slice(0, 40));
