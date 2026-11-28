import type { FieldPack, JournalEntry } from '../types/cepp';
import { CurrencySosWidgets } from './CurrencySosWidgets';
import { JournalTab } from './JournalTab';

interface ToolsTabProps {
  pack: FieldPack;
  effectiveOnline: boolean;
  entries: JournalEntry[];
  isSyncingQueue: boolean;
  onAddEntry: (params: {
    title: string;
    landmarkName?: string;
    userNote: string;
    imageDataUrl?: string;
    imageMimeType?: string;
  }) => Promise<void>;
  onSyncQueue: () => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
}

export function ToolsTab({
  pack,
  effectiveOnline,
  entries,
  isSyncingQueue,
  onAddEntry,
  onSyncQueue,
  onDeleteEntry,
}: ToolsTabProps) {
  return (
    <div className="space-y-12">
      <div>
        <h2 className="text-3xl font-bold tracking-[-0.03em] text-[#222222]">Field Tools</h2>
        <p className="mt-1 text-sm text-[#6A6A6A]">
          Live city briefing, offline currency converter, zero-signal satellite SOS, and your
          offline-to-cloud photo queue.
        </p>
      </div>

      <CurrencySosWidgets pack={pack} effectiveOnline={effectiveOnline} />

      <div className="border-t border-[#EBEBEB] pt-10">
        <JournalTab
          pack={pack}
          entries={entries}
          effectiveOnline={effectiveOnline}
          isSyncingQueue={isSyncingQueue}
          onAddEntry={onAddEntry}
          onSyncQueue={onSyncQueue}
          onDeleteEntry={onDeleteEntry}
        />
      </div>
    </div>
  );
}
