// Bakes real road routes (OpenStreetMap via the public OSRM server) between every pair of places
// in a city file, so the map can draw roads and drive times with no signal.
// Usage: node scripts/road-legs.mjs src/data/cities/cappadocia.md
import { readFileSync, writeFileSync } from 'node:fs';

const md = process.argv[2];
const places = [...readFileSync(md, 'utf8').split(/^## Places/m)[1].split(/^## /m)[0].matchAll(/^id: (\S+)[\s\S]*?^coords: ([\d.-]+), ([\d.-]+)/gm)].map((m) => ({
  id: m[1], lat: +m[2], lng: +m[3],
}));
const legs = {};
for (let i = 0; i < places.length; i++)
  for (let j = i + 1; j < places.length; j++) {
    const a = places[i], b = places[j];
    const url = `https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=simplified&geometries=polyline`;
    const r = (await (await fetch(url)).json()).routes?.[0];
    if (!r) throw new Error(`no route ${a.id} → ${b.id}`);
    legs[`${a.id}|${b.id}`] = { km: +(r.distance / 1000).toFixed(1), min: Math.round(r.duration / 60), line: r.geometry };
    await new Promise((s) => setTimeout(s, 300)); // be polite to the demo server
  }
const out = md.replace(/\.md$/, '.roads.json');
writeFileSync(out, JSON.stringify({ source: 'OpenStreetMap via OSRM (driving)', builtAt: new Date().toISOString().slice(0, 10), legs }));
console.log(places.length, 'places,', Object.keys(legs).length, 'legs →', out);
