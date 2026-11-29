import type { Activity, FieldPack, HelpPlace, Landmark, LocalSection, Phrase } from '../types/cepp';

/**
 * Parses a hand-checked city file (e.g. cities/cappadocia.md) into a FieldPack.
 * Format: YAML-ish front matter, then `## Section` / `### Item` blocks with `key: value` lines,
 * free text, and `**History:**` / `**Tip:**` paragraphs. Readable by people and models alike.
 */
export function parseCityMarkdown(raw: string): FieldPack {
  const fm = raw.match(/^---\n([\s\S]*?)\n---/);
  const meta: Record<string, string> = {};
  fm?.[1].split('\n').forEach((line) => {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  });
  const body = raw.slice(fm ? fm[0].length : 0);

  // split into ## sections
  const sections: Record<string, string> = {};
  body.split(/\n(?=## )/).forEach((chunk) => {
    const m = chunk.match(/^## (.+)\n([\s\S]*)$/);
    if (m) sections[m[1].trim()] = m[2];
  });

  const items = (text: string | undefined) =>
    (text ?? '')
      .split(/\n(?=### )/)
      .map((c) => c.match(/^### (.+)\n([\s\S]*)$/))
      .filter(Boolean)
      .map((m) => {
        const kv: Record<string, string> = {};
        const prose: string[] = [];
        m![2].split('\n').forEach((line) => {
          const k = line.match(/^([a-z]+):\s*(.*)$/);
          if (k && prose.length === 0) kv[k[1]] = k[2];
          else if (line.trim()) prose.push(line.trim());
        });
        return { title: m![1].trim(), kv, prose };
      });

  const bullets = (text: string | undefined) =>
    (text ?? '')
      .split('\n')
      .filter((l) => l.startsWith('- '))
      .map((l) => l.slice(2).trim());

  const landmarks: Landmark[] = items(sections['Places']).map(({ title, kv, prose }) => {
    const [lat, lng] = (kv.coords ?? '0,0').split(',').map((n) => parseFloat(n));
    const find = (label: string) => prose.find((p) => p.startsWith(`**${label}:**`))?.replace(`**${label}:**`, '').trim() ?? '';
    return {
      id: kv.id,
      name: title,
      localName: kv.local ?? title,
      category: kv.category as Landmark['category'],
      summary: prose.find((p) => !p.startsWith('**')) ?? '',
      history: find('History'),
      tips: find('Tip'),
      signalWarning: (kv.signal ?? 'good') as Landmark['signalWarning'],
      duration: kv.duration ?? '',
      coordinates: { lat, lng },
      tags: (kv.tags ?? '').split(',').map((t) => t.trim()).filter(Boolean),
      image: kv.image,
      imageCredit: kv.credit,
    };
  });

  const activities: Activity[] = items(sections['Things to do']).map(({ title, kv, prose }) => ({
    id: kv.id,
    title,
    detail: prose.join(' '),
    landmarkId: kv.at,
    bestTime: kv.time as Activity['bestTime'],
  }));

  const phrases: Phrase[] = (sections['Phrases'] ?? '')
    .split('\n')
    .filter((l) => l.startsWith('|') && !/^\|\s*(id|-)/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
    .map(([id, category, english, local, phonetic, context]) => ({
      id,
      category: category as Phrase['category'],
      english,
      local,
      phonetic,
      context: context || undefined,
    }));

  // Curated lists: bullets are place or activity ids
  const lists = items(sections['Lists']).map(({ title, kv, prose }) => ({
    id: kv.id ?? title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    title,
    blurb: prose.find((p) => !p.startsWith('- ')) ?? '',
    ids: prose.filter((p) => p.startsWith('- ')).map((p) => p.slice(2).trim()),
  }));

  const local: LocalSection[] = items(sections['Like a local']).map(({ title, prose }) => ({
    title,
    items: prose
      .filter((p) => p.startsWith('- '))
      .map((p) => {
        const m = p.match(/^- \*\*(.+?)\*\*:\s*(.*)$/);
        return m ? { name: m[1], text: m[2] } : { name: '', text: p.slice(2) };
      }),
  }));

  const taxiStands = bullets(sections['Taxi stands'])
    .map((b) => b.match(/^(.+?):\s*(-?[\d.]+),\s*(-?[\d.]+)(?:\s*·\s*(.+))?$/))
    .filter(Boolean)
    .map((m) => ({ name: m![1], lat: parseFloat(m![2]), lng: parseFloat(m![3]), phone: m![4] }));

  const towns = bullets(sections['Towns'])
    .map((b) => b.match(/^(.+?):\s*(-?[\d.]+),\s*(-?[\d.]+)$/))
    .filter(Boolean)
    .map((m) => ({ name: m![1], lat: parseFloat(m![2]), lng: parseFloat(m![3]) }));

  const helpNearby: HelpPlace[] = bullets(sections['Help nearby'])
    .map((b) => b.match(/^(hospital|clinic|police|pharmacy)\s*\|\s*(.+?):\s*(-?[\d.]+),\s*(-?[\d.]+)(.*)$/))
    .filter(Boolean)
    .map((m) => {
      const rest = m![5].split('·').map((x) => x.trim()).filter(Boolean);
      return {
        kind: m![1] as HelpPlace['kind'],
        name: m![2].trim(),
        lat: parseFloat(m![3]),
        lng: parseFloat(m![4]),
        phone: rest.find((x) => /\d{3}/.test(x)),
        er: rest.includes('ER'),
      };
    });

  return {
    id: meta.id,
    taxiStands,
    towns,
    helpNearby,
    destination: meta.name,
    country: meta.country,
    localLanguage: meta.language,
    tagline: meta.tagline,
    emergencyNumber: meta.emergency,
    currency: meta.currency,
    mapFile: meta.map,
    cover: meta.cover,
    checkedAt: meta.checked,
    offlineTips: bullets(sections['Field tips']),
    friendVoice: (sections["Friend's voice"] ?? '').trim().replace(/\s*\n\s*/g, ' '),
    landmarks,
    activities,
    lists,
    phrases,
    local,
    createdAt: 0,
    source: 'built-in',
  };
}
