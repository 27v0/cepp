import { Compass, Home, Languages, Map as MapIcon } from 'lucide-react';
import type { HybridCapabilities } from '../types/cepp';
import { CeppLogo } from './CeppLogo';

export type TabId = 'home' | 'map' | 'guide' | 'talk' | 'tools' | 'discover';

interface StatusHeaderProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  capabilities: HybridCapabilities;
  nanoDownloadPct: number | null;
  onTriggerNanoDownload: () => void;
}

const FriendIcon = ({ className }: { className?: string }) => <CeppLogo variant="monochrome" className={className} />;

const TABS: { id: TabId; label: string; icon: (p: { className?: string }) => React.ReactNode }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'map', label: 'Map', icon: MapIcon },
  { id: 'guide', label: 'Cepp', icon: FriendIcon },
  { id: 'talk', label: 'Talk', icon: Languages },
  { id: 'tools', label: 'Local', icon: Compass },
];

export function StatusHeader({
  activeTab,
  onSelectTab,
  capabilities,
  nanoDownloadPct,
  onTriggerNanoDownload,
}: StatusHeaderProps) {
  return (
    <>
      {/* No header: the app is the device. Only the on-device AI download prompt, on the Friend screen. */}
      {activeTab === 'guide' && (capabilities.onDeviceStatus === 'downloadable' || capabilities.onDeviceStatus === 'downloading') ? (
        <div className="mx-auto max-w-3xl px-4 pt-[max(env(safe-area-inset-top),12px)] sm:px-6">
          <button
            type="button"
            disabled={capabilities.onDeviceStatus === 'downloading'}
            onClick={onTriggerNanoDownload}
            className="font-label flex w-full items-center justify-between rounded-full border border-dashed border-[var(--ink)] px-4 py-2.5 text-[10px]"
          >
            <span className="inline-flex items-center gap-2">
              <span className="led led-amber led-blink" />
              {capabilities.onDeviceStatus === 'downloading'
                ? `Teaching your friend to work offline… ${nanoDownloadPct ?? 0}%`
                : 'Download on-device AI so your friend works with no signal'}
            </span>
            {capabilities.onDeviceStatus === 'downloadable' && <span>Get →</span>}
          </button>
        </div>
      ) : null}

      {/* Bottom dock — hidden in the Friend chat, which is a full-screen conversation */}
      {activeTab !== 'guide' && activeTab !== 'discover' && <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(env(safe-area-inset-bottom),12px)]"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1 rounded-full bg-[var(--ink)] p-1.5 shadow-[0_12px_30px_rgba(0,0,0,0.25)]">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTab(t.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-semibold transition ${
                  active ? 'bg-[var(--paper)] text-[var(--ink)]' : 'text-white/70 hover:text-white'
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                <span className="font-label text-[9px]">{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>}
    </>
  );
}
