// Builds the Android app's offline map style, fonts and sprites: node scripts/android-map-assets.mjs
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { layers, namedFlavor } from '@protomaps/basemaps';

const out = new URL('../../android/app/src/main/assets/map/', import.meta.url);
const host = 'https://protomaps.github.io/basemaps-assets';
// same quiet greys as MapTab.tsx
const flavor = {
  ...namedFlavor('light'),
  background: '#edece7', earth: '#efeee9', water: '#cfd6d8', park_a: '#e4e5dc', park_b: '#e4e5dc', wood_a: '#e2e3da', wood_b: '#e2e3da',
  scrub_a: '#e7e7df', scrub_b: '#e7e7df', glacier: '#f4f4f0', sand: '#ece8dd', buildings: '#dedcd5',
  highway: '#ffffff', major: '#ffffff', highway_casing_late: '#d6d4cc', major_casing_late: '#d6d4cc',
};
const style = {
  version: 8,
  glyphs: 'asset://map/fonts/{fontstack}/{range}.pbf',
  sprite: 'asset://map/light',
  // PMTILES is replaced by the app with the file it copied out of its assets
  sources: { protomaps: { type: 'vector', url: 'PMTILES' } },
  layers: layers('protomaps', flavor, { lang: 'en' }),
};

const save = async (path, from) => {
  const res = await fetch(from);
  if (!res.ok) throw new Error(`${res.status} ${from}`);
  const file = new URL(path, out);
  await mkdir(new URL('.', file), { recursive: true });
  await writeFile(file, Buffer.from(await res.arrayBuffer()));
};
await mkdir(out, { recursive: true });
await writeFile(new URL('style.json', out), JSON.stringify(style));
for (const font of ['Noto Sans Regular', 'Noto Sans Medium', 'Noto Sans Italic'])
  for (const range of ['0-255', '256-511', '8192-8447'])
    await save(`fonts/${font}/${range}.pbf`, `${host}/fonts/${encodeURIComponent(font)}/${range}.pbf`);
for (const f of ['light.json', 'light.png', 'light@2x.json', 'light@2x.png']) await save(f, `${host}/sprites/v4/${f}`);
await copyFile(new URL('../src/data/cities/cappadocia.roads.json', import.meta.url), new URL('roads.json', out));
