// Bakes the game-map outline of a city from OSM district boundaries: node scripts/city-area.mjs
// Ways shared by two districts become inner borders, the rest chain into the outer rings.
import { writeFile } from 'node:fs/promises';

// Nevşehir's eight districts, plus Güzelyurt (Aksaray, the Ihlara valley) and Gülağaç, which joins it on
const districts = [282342, 281359, 281083, 282354, 281360, 282353, 281228, 281080, 1717636, 1717635];
const out = new URL('../../android/app/src/main/assets/map/cappadocia.area.json', import.meta.url);

const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'User-Agent': 'map-data-script' },
  body: new URLSearchParams({ data: `[out:json][timeout:90];rel(id:${districts});out geom;` }),
});
if (!res.ok) throw new Error(`Overpass ${res.status}`);
const rels = (await res.json()).elements;
if (rels.length !== districts.length) throw new Error(`got ${rels.length} districts`);

// Douglas-Peucker, ~60 m
function simplify(line, tol = 0.0006) {
  if (line.length < 3) return line;
  const [ax, ay] = line[0], [bx, by] = line.at(-1);
  const len = Math.hypot(bx - ax, by - ay);
  let far = 0, at = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const [x, y] = line[i];
    const d = len ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / len : Math.hypot(x - ax, y - ay);
    if (d > far) [far, at] = [d, i];
  }
  if (far <= tol) return [line[0], line.at(-1)];
  return [...simplify(line.slice(0, at + 1), tol).slice(0, -1), ...simplify(line.slice(at), tol)];
}

const ways = new Map();
for (const rel of rels)
  for (const m of rel.members.filter((m) => m.type === 'way' && m.role === 'outer')) {
    const way = ways.get(m.ref) ?? { uses: 0, line: m.geometry.map((p) => [+p.lon.toFixed(5), +p.lat.toFixed(5)]) };
    way.uses++;
    ways.set(m.ref, way);
  }

const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const open = [...ways.values()].filter((w) => w.uses === 1).map((w) => w.line);
const rings = [];
while (open.length) {
  let ring = open.pop();
  while (!same(ring[0], ring.at(-1))) {
    const end = ring.at(-1);
    const i = open.findIndex((l) => same(l[0], end) || same(l.at(-1), end));
    if (i < 0) throw new Error(`outline does not close at ${end}`);
    const [next] = open.splice(i, 1);
    ring = ring.concat((same(next[0], end) ? next : next.reverse()).slice(1));
  }
  rings.push(ring);
}
const simpleRing = (r) => {
  const half = Math.floor(r.length / 2); // a closed line has no baseline to measure from
  return [...simplify(r.slice(0, half + 1)).slice(0, -1), ...simplify(r.slice(half))];
};
// enclaves of other districts would punch grey holes into the map
const within = ([x, y], r) => r.slice(1).reduce((c, [d, e], i) => {
  const [a, b] = r[i];
  return (b > y) !== (e > y) && x < ((d - a) * (y - b)) / (e - b) + a ? !c : c;
}, false);
const outer = rings.filter((r) => !rings.some((other) => other !== r && within(r[0], other)));
const area = {
  rings: outer.map(simpleRing),
  borders: [...ways.values()].filter((w) => w.uses > 1).map((w) => simplify(w.line)),
};
await writeFile(out, JSON.stringify(area));
console.log(rels.map((r) => r.tags.name).join(', '));
console.log('rings', area.rings.map((r) => r.length), 'borders', area.borders.length);
const all = area.rings.flat();
console.log('bbox', [0, 1].map((i) => Math.min(...all.map((p) => p[i]))), [0, 1].map((i) => Math.max(...all.map((p) => p[i]))));
