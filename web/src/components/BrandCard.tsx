import { ArrowUpRight } from 'lucide-react';
import type { FieldPack } from '../types/cepp';

interface BrandCardProps {
  pack: FieldPack;
  effectiveOnline: boolean;
  onStartGuide: () => void;
  onGeneratePack: () => void;
}

export function BrandCard({
  pack,
  effectiveOnline,
  onStartGuide,
  onGeneratePack,
}: BrandCardProps) {
  const deadZoneCount = pack.landmarks.filter((l) => l.signalWarning === 'dead-zone').length;

  return (
    <section className="space-y-8">
      {/* Pure Standalone Cover Artwork (100% original aspect ratio, zero attachment) */}
      <div className="overflow-hidden rounded-[24px] bg-[#1A1A1A] shadow-[0_6px_24px_rgba(0,0,0,0.06)]">
        <img
          src="/images/cappadocia-cover.jpg"
          alt="Surrealist painting of Cappadocia"
          className="block h-auto w-full"
        />
      </div>

      {/* Airbnb-Style Destination Title + 3-Column Metric Bar */}
      <div className="flex flex-col justify-between gap-6 border-b border-[#EBEBEB] pb-8 lg:flex-row lg:items-end">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-[-0.03em] text-[#222222] sm:text-5xl">
            {pack.destination}
            {pack.country ? `, ${pack.country}` : ''}
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-[#6A6A6A] sm:text-base">
            {pack.tagline}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onStartGuide}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#222222] px-6 py-3 text-xs font-semibold text-white transition hover:bg-[#3A3A3A]"
          >
            <span>Open Pocket Guide</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onGeneratePack}
            className="rounded-full border border-[#DDDDDD] bg-white px-5 py-3 text-xs font-semibold text-[#222222] transition hover:border-[#222222]"
          >
            Generate any city
          </button>
        </div>
      </div>

      {/* Airbnb-Style 3-Column Highlight Strip */}
      <div className="grid grid-cols-3 divide-x divide-[#EBEBEB] rounded-[20px] border border-[#EBEBEB] bg-white py-5 text-center shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
        <div className="px-3">
          <div className="text-xl font-bold text-[#222222] sm:text-2xl">
            {pack.landmarks.length}
          </div>
          <div className="mt-0.5 text-xs text-[#6A6A6A]">Cached sites</div>
        </div>
        <div className="px-3">
          <div className="text-xl font-bold text-[#222222] sm:text-2xl">
            {effectiveOnline ? 'Hybrid' : 'Offline'}
          </div>
          <div className="mt-0.5 text-xs text-[#6A6A6A]">Firebase AI Logic</div>
        </div>
        <div className="px-3">
          <div className="text-xl font-bold text-[#222222] sm:text-2xl">{deadZoneCount}</div>
          <div className="mt-0.5 text-xs text-[#6A6A6A]">Dead-zones mapped</div>
        </div>
      </div>

      {/* Standalone Minimalist Dictionary Card */}
      <div className="rounded-[24px] border border-[#EBEBEB] bg-[#FAFAFA] p-6 sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div className="flex flex-wrap items-baseline gap-3 text-[#222222]">
            <span className="font-editorial text-4xl leading-none sm:text-5xl">cepp</span>
            <span className="font-mono text-sm text-[#6A6A6A]">[tʃep]</span>
            <span className="font-editorial text-xl italic text-[#6A6A6A]">n.</span>
            <span className="text-xs text-[#6A6A6A]">
              pronounced like &ldquo;app&rdquo; with a c
            </span>
          </div>
          <span className="rounded-full border border-[#E5E5E5] bg-white px-3 py-1 font-mono text-[11px] text-[#6A6A6A]">
            Edition 01 · {pack.destination}
          </span>
        </div>

        <hr className="my-4 border-t border-[#222222]" />

        <ol className="grid gap-4 text-sm leading-relaxed text-[#484848] sm:grid-cols-3">
          <li>
            1. from Turkish <em>cep</em> (pocket) + <em>app</em>; a tour guide that lives in your
            pocket.
          </li>
          <li>
            2. runs on-device via Gemini Nano when signal disappears, and Cloud Gemini when it
            returns.
          </li>
          <li>3. born in Cappadocia’s dead-zones; built for everywhere on earth.</li>
        </ol>
      </div>
    </section>
  );
}
