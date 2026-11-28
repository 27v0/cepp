import { useMemo } from 'react';
import { Phone } from 'lucide-react';
import type { FieldPack, HelpPlace } from '../types/cepp';
import { bearingDeg, compassShort, formatDistance, haversineKm, packCenter, useUserLocation, type LatLng } from '../utils/geo';

const KIND: Record<HelpPlace['kind'], { label: string; note?: string }> = {
  hospital: { label: 'Hospital', note: 'State hospitals (devlet hastanesi) treat emergencies for everyone. Bring your passport and insurance card.' },
  clinic: { label: 'Clinic' },
  pharmacy: {
    label: 'Pharmacy',
    note: 'After hours, one pharmacy per town stays open (nöbetçi eczane). Every closed pharmacy posts tonight’s on its door.',
  },
  police: { label: 'Police / Jandarma', note: 'Outside town centres, the Jandarma (gendarmerie) is the police. Lost passport? Get a police report first.' },
};

export function nearestHelp(pack: FieldPack, origin: LatLng, kinds: HelpPlace['kind'][]) {
  return (pack.helpNearby ?? [])
    .filter((h) => kinds.includes(h.kind))
    .map((h) => ({ h, km: haversineKm(origin, h), dir: compassShort(bearingDeg(origin, h)) }))
    // a real ER beats a slightly closer clinic
    .sort((a, b) => a.km - (a.h.er ? 3 : 0) - (b.km - (b.h.er ? 3 : 0)))[0];
}

export function HelpNearby({ pack }: { pack: FieldPack }) {
  const loc = useUserLocation();
  const origin = loc.status === 'ok' ? loc.coords : packCenter(pack);

  const rows = useMemo(
    () =>
      [
        { kinds: ['hospital'] as HelpPlace['kind'][], key: 'hospital' as const },
        { kinds: ['pharmacy'] as HelpPlace['kind'][], key: 'pharmacy' as const },
        { kinds: ['police'] as HelpPlace['kind'][], key: 'police' as const },
      ]
        .map((r) => ({ ...r, hit: nearestHelp(pack, origin, r.kinds) }))
        .filter((r) => r.hit),
    [pack, origin]
  );

  if (rows.length === 0) return null;

  return (
    <div className="panel mt-3 divide-y divide-[var(--rule)]">
      <div className="flex items-center justify-between px-5 py-3">
        <span className="font-label text-[10px] text-[var(--muted)]">{loc.status === 'ok' ? 'Closest to you' : `Closest to ${pack.destination} centre`}</span>
        <span className="font-label text-[8px] text-[var(--muted)]">OpenStreetMap · offline</span>
      </div>
      {rows.map(({ key, hit }) => {
        const { h, km, dir } = hit!;
        return (
          <div key={key} className="px-5 py-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-label text-[9px] text-[var(--red)]">
                  {KIND[key].label}
                  {h.er ? ' · Emergency dept.' : ''}
                </div>
                <div className="mt-0.5 truncate text-[15px] font-semibold">{h.name}</div>
                <div className="font-mono text-[11px] text-[var(--muted)]">
                  {formatDistance(km)} {dir}
                </div>
              </div>
              {h.phone ? (
                <a
                  href={`tel:${h.phone.replace(/[^\d+]/g, '')}`}
                  aria-label={`Call ${h.name}`}
                  className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[var(--ink)] px-4 text-xs font-semibold text-white"
                >
                  <Phone className="h-3.5 w-3.5" /> Call
                </a>
              ) : null}
            </div>
            {KIND[key].note && <p className="mt-2 text-xs leading-relaxed text-[var(--ink-2)]">{KIND[key].note}</p>}
          </div>
        );
      })}
    </div>
  );
}
