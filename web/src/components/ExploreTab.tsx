import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { FieldPack, Landmark } from '../types/cepp';
import { RouteBuilder } from './RouteBuilder';

interface ExploreTabProps {
  pack: FieldPack;
  effectiveOnline: boolean;
  onDeviceReady: boolean;
  simulateOffline: boolean;
  onAskAboutLandmark: (landmark: Landmark) => void;
  onOpenInGuide: (prompt: string) => void;
  onOpenNewPackModal: () => void;
}

function SignalStatus({ level }: { level: Landmark['signalWarning'] }) {
  if (level === 'dead-zone') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B91C1C]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#B91C1C]" />
        Dead-zone
      </span>
    );
  }
  if (level === 'weak') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A16207]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#CA8A04]" />
        Weak signal
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
      Signal available
    </span>
  );
}

export function ExploreTab({
  pack,
  effectiveOnline,
  onDeviceReady,
  simulateOffline,
  onAskAboutLandmark,
  onOpenInGuide,
  onOpenNewPackModal,
}: ExploreTabProps) {
  const [expandedId, setExpandedId] = useState<string | null>(pack.landmarks[0]?.id ?? null);
  const [filter, setFilter] = useState<'all' | 'dead-zone'>('all');

  const filteredLandmarks =
    filter === 'dead-zone'
      ? pack.landmarks.filter((l) => l.signalWarning !== 'good')
      : pack.landmarks;

  const deadZoneCount = pack.landmarks.filter((l) => l.signalWarning === 'dead-zone').length;

  return (
    <div className="space-y-12">
      {/* Smart "Where should we go?" Route Builder */}
      <RouteBuilder
        pack={pack}
        effectiveOnline={effectiveOnline}
        onDeviceReady={onDeviceReady}
        simulateOffline={simulateOffline}
        onOpenInGuide={onOpenInGuide}
      />

      {/* Architectural Briefing Strip */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#EAEAEA] bg-white p-6 sm:p-8 lg:col-span-8">
          <div className="flex items-center justify-between gap-2 border-b border-[#EFEFEF] pb-4">
            <h2 className="text-xl font-semibold tracking-[-0.03em] text-[#222222]">
              Field Briefing
            </h2>
            <span className="text-xs text-[#757575]">
              {pack.source === 'built-in' ? 'Cached flagship pack' : 'Cloud-generated pack'}
            </span>
          </div>

          <ul className="mt-5 divide-y divide-[#F0F0F0] text-sm leading-relaxed text-[#444444]">
            {pack.offlineTips.map((tip, i) => (
              <li key={i} className="flex gap-4 py-3.5 first:pt-0 last:pb-0">
                <span className="font-mono text-xs text-[#999999]">0{i + 1}</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>

        <aside className="flex flex-col justify-between rounded-2xl border border-[#EAEAEA] bg-white p-6 sm:p-8 lg:col-span-4">
          <div>
            <h3 className="border-b border-[#EFEFEF] pb-4 text-xl font-semibold tracking-[-0.03em] text-[#222222]">
              Essentials
            </h3>
            <dl className="mt-2 divide-y divide-[#F0F0F0] text-sm">
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[#757575]">Cached sites</dt>
                <dd className="font-medium text-[#222222]">{pack.landmarks.length}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[#757575]">Dead-zones</dt>
                <dd className="font-medium text-[#B91C1C]">{deadZoneCount}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[#757575]">Language</dt>
                <dd className="font-medium text-[#222222]">{pack.localLanguage}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[#757575]">Currency</dt>
                <dd className="font-medium text-[#222222] text-right">{pack.currency}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[#757575]">Emergency</dt>
                <dd className="font-medium text-[#222222] text-right">{pack.emergencyNumber}</dd>
              </div>
            </dl>
          </div>

          <button
            type="button"
            onClick={onOpenNewPackModal}
            className="mt-6 w-full rounded-full border border-[#222222] bg-[#222222] px-4 py-3 text-xs font-semibold text-white transition hover:bg-[#3A3A3A]"
          >
            Generate pack for another city
          </button>
        </aside>
      </section>

      {/* Directory Grid (Awwwards Directory Style) */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold tracking-[-0.035em] text-[#222222] sm:text-4xl">
              Sites &amp; Trails
            </h2>
            <p className="mt-1 text-sm text-[#6E6E6E]">
              Stored locally in IndexedDB for instant zero-signal access.
            </p>
          </div>

          <div className="inline-flex rounded-full border border-[#DDDDDD] bg-white p-1 text-xs shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`rounded-full px-4 py-1.5 font-semibold transition ${
                filter === 'all'
                  ? 'bg-[#222222] text-white'
                  : 'text-[#6A6A6A] hover:text-[#222222]'
              }`}
            >
              All ({pack.landmarks.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('dead-zone')}
              className={`rounded-full px-4 py-1.5 font-semibold transition ${
                filter === 'dead-zone'
                  ? 'bg-[#222222] text-white'
                  : 'text-[#6A6A6A] hover:text-[#222222]'
              }`}
            >
              Weak &amp; dead-zones
            </button>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {filteredLandmarks.map((landmark) => {
            const isOpen = expandedId === landmark.id;
            return (
              <article
                key={landmark.id}
                className="flex flex-col justify-between rounded-[22px] border border-[#EBEBEB] bg-white p-6 transition hover:shadow-[0_8px_24px_rgba(0,0,0,0.06)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-[#757575] capitalize">
                      {landmark.category} · {landmark.duration}
                    </span>
                    <SignalStatus level={landmark.signalWarning} />
                  </div>

                  <h3 className="mt-3 text-xl font-bold tracking-[-0.025em] text-[#222222]">
                    {landmark.name}
                  </h3>
                  <div className="mt-0.5 text-xs text-[#757575]">{landmark.localName}</div>

                  <p className="mt-3 text-sm leading-relaxed text-[#444444]">{landmark.summary}</p>

                  {isOpen && (
                    <div className="mt-4 space-y-2.5 rounded-xl bg-[#F8F8F8] p-4 text-xs leading-relaxed text-[#444444]">
                      <p>
                        <strong className="font-semibold text-[#222222]">History — </strong>
                        {landmark.history}
                      </p>
                      <p>
                        <strong className="font-semibold text-[#222222]">On-site note — </strong>
                        {landmark.tips}
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#F0F0F0] pt-4 text-xs">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : landmark.id)}
                    className="font-medium text-[#666666] transition hover:text-[#222222]"
                  >
                    {isOpen ? 'Less details' : 'History & tips'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onAskAboutLandmark(landmark)}
                    className="inline-flex items-center gap-1 font-semibold text-[#222222] transition hover:opacity-65"
                  >
                    <span>Ask Cepp</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
