import {
  Compass,
  Languages,
  Map as MapIcon,
  MessageSquare,
  Plus,
  Search,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import type { FieldPack, HybridCapabilities } from '../types/cepp';
import { CeppLogo } from './CeppLogo';

export type TabId = 'explore' | 'map' | 'guide' | 'translate' | 'tools';

interface StatusHeaderProps {
  packs: FieldPack[];
  activePack: FieldPack;
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onSelectPack: (packId: string) => void;
  onOpenNewPackModal: () => void;
  capabilities: HybridCapabilities;
  nanoDownloadPct: number | null;
  onTriggerNanoDownload: () => void;
  simulateOffline: boolean;
  onToggleSimulateOffline: () => void;
  queuedCount: number;
}

export function StatusHeader({
  packs,
  activePack,
  activeTab,
  onSelectTab,
  onSelectPack,
  onOpenNewPackModal,
  capabilities,
  nanoDownloadPct,
  onTriggerNanoDownload,
  simulateOffline,
  onToggleSimulateOffline,
  queuedCount,
}: StatusHeaderProps) {
  const effectiveOnline = capabilities.online && !simulateOffline;

  const tabs: { id: TabId; label: string; icon: typeof Compass; count?: number }[] = [
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'map', label: 'Map', icon: MapIcon },
    { id: 'guide', label: 'Guide', icon: MessageSquare },
    { id: 'translate', label: 'Phrasebook', icon: Languages },
    { id: 'tools', label: 'Tools', icon: Wrench, count: queuedCount || undefined },
  ];

  return (
    <>
      {/* Modern Airbnb-Style Sticky White Header + Floating Pill Bar */}
      <header className="sticky top-0 z-30 border-b border-[#EBEBEB] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          {/* Left: Crisp Logo + Wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab('explore')}
            className="inline-flex shrink-0 items-center gap-2 text-lg font-bold tracking-[-0.04em] text-[#222222]"
          >
            <CeppLogo className="h-7 w-7 shadow-xs rounded-[7px]" variant="sky" />
            <span className="hidden sm:inline">Cepp</span>
          </button>

          {/* Center: Signature Airbnb Floating Pill Selector */}
          <div className="flex min-w-0 max-w-md flex-1 items-center justify-between gap-2 rounded-full border border-[#DDDDDD] bg-white py-1.5 pl-4 pr-2 shadow-[0_3px_12px_rgba(0,0,0,0.08)] transition hover:shadow-[0_4px_16px_rgba(0,0,0,0.12)]">
            <div className="flex min-w-0 items-center gap-2.5">
              <Search className="h-4 w-4 shrink-0 text-[#222222]" />
              <div className="min-w-0">
                <select
                  aria-label="Select destination field pack"
                  value={activePack.id}
                  onChange={(e) => onSelectPack(e.target.value)}
                  className="w-full cursor-pointer truncate bg-transparent text-xs font-semibold text-[#222222] focus:outline-none sm:text-[13px]"
                >
                  {packs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.destination}
                      {p.country ? `, ${p.country}` : ''}
                    </option>
                  ))}
                </select>
                <div className="truncate text-[11px] text-[#6A6A6A]">
                  {activePack.landmarks.length} cached sites ·{' '}
                  {effectiveOnline ? 'Hybrid online' : 'Zero-signal mode'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenNewPackModal}
              title="Generate offline pack for any city"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#222222] px-3 text-xs font-semibold text-white transition hover:bg-[#3A3A3A]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">City</span>
            </button>
          </div>

          {/* Right: On-Device AI Status + Dead-zone Pill */}
          <div className="flex shrink-0 items-center gap-2">
            {capabilities.onDeviceStatus === 'downloadable' ? (
              <button
                type="button"
                onClick={onTriggerNanoDownload}
                className="hidden items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 md:inline-flex"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                <span>Download AI</span>
              </button>
            ) : (
              <div className="hidden items-center gap-1.5 rounded-full border border-[#EBEBEB] bg-[#F7F7F7] px-3 py-1.5 text-xs font-medium text-[#555555] lg:inline-flex">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    capabilities.onDeviceStatus === 'available'
                      ? 'bg-emerald-500'
                      : capabilities.onDeviceStatus === 'downloading'
                        ? 'animate-pulse bg-amber-500'
                        : 'bg-[#222222]'
                  }`}
                />
                <span>
                  {capabilities.onDeviceStatus === 'available'
                    ? 'On-Device AI'
                    : capabilities.onDeviceStatus === 'downloading'
                      ? nanoDownloadPct !== null
                        ? `Downloading ${nanoDownloadPct}%`
                        : 'Downloading AI...'
                      : 'Cloud Hybrid'}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={onToggleSimulateOffline}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition ${
                effectiveOnline
                  ? 'border-[#DDDDDD] bg-white text-[#222222] hover:border-[#222222]'
                  : 'border-[#222222] bg-[#222222] text-white'
              }`}
              title="Toggle Dead-Zone mode to test offline Gemini Nano & photo queueing"
            >
              {effectiveOnline ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" />
                  <span>{simulateOffline ? 'Dead-zone' : 'Offline'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Desktop Airbnb-Style Category Icon Strip */}
        <nav
          aria-label="Primary navigation"
          className="hidden border-t border-[#F0F0F0] sm:block"
        >
          <div className="mx-auto flex max-w-6xl items-center justify-center gap-10 px-6">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`relative flex items-center gap-2 py-3 text-xs font-semibold transition ${
                    active ? 'text-[#222222]' : 'text-[#6A6A6A] hover:text-[#222222]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                  {tab.count ? (
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#222222] px-1 text-[10px] font-bold text-white">
                      {tab.count}
                    </span>
                  ) : null}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#222222]" />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Mobile Airbnb-Style Clean White Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#EBEBEB] bg-white/95 backdrop-blur-md sm:hidden"
      >
        <div className="grid grid-cols-5 px-1 py-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative flex flex-col items-center gap-1 py-1 text-[11px] font-medium transition ${
                  active ? 'text-[#222222] font-semibold' : 'text-[#6A6A6A]'
                }`}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {tab.count ? (
                    <span className="absolute -right-2 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#222222] px-1 text-[9px] font-bold text-white">
                      {tab.count}
                    </span>
                  ) : null}
                </div>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
