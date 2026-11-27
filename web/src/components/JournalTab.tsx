import { useRef, useState } from 'react';
import { ImagePlus, Loader2, RefreshCw } from 'lucide-react';
import type { FieldPack, JournalEntry } from '../types/cepp';

interface JournalTabProps {
  pack: FieldPack;
  entries: JournalEntry[];
  effectiveOnline: boolean;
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

export function JournalTab({
  pack,
  entries,
  effectiveOnline,
  isSyncingQueue,
  onAddEntry,
  onSyncQueue,
  onDeleteEntry,
}: JournalTabProps) {
  const [title, setTitle] = useState('');
  const [landmarkName, setLandmarkName] = useState('');
  const [note, setNote] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>();
  const [imageMimeType, setImageMimeType] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const queuedCount = entries.filter((e) => e.status === 'queued-for-cloud').length;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
        setImageMimeType(file.type || 'image/jpeg');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!note.trim() && !imageDataUrl) || submitting) return;
    setSubmitting(true);
    try {
      await onAddEntry({
        title: title.trim() || landmarkName || `${pack.destination} Field Entry`,
        landmarkName: landmarkName || undefined,
        userNote: note.trim(),
        imageDataUrl,
        imageMimeType,
      });
      setTitle('');
      setNote('');
      setImageDataUrl(undefined);
      setImageMimeType(undefined);
      if (fileRef.current) fileRef.current.value = '';
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-10">
      {queuedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#222222] bg-white px-6 py-4 text-sm">
          <div>
            <strong className="font-semibold text-[#222222]">
              {queuedCount} photo(s) queued offline.
            </strong>{' '}
            <span className="text-[#6E6E6E]">
              {effectiveOnline
                ? 'Connection restored — ready for Cloud Gemini Multimodal analysis.'
                : 'Will analyze automatically when signal returns.'}
            </span>
          </div>

          <button
            type="button"
            disabled={!effectiveOnline || isSyncingQueue}
            onClick={onSyncQueue}
            className="inline-flex items-center gap-2 rounded-lg bg-[#222222] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#3A3A3A] disabled:opacity-40"
          >
            {isSyncingQueue ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>Sync queue now</span>
          </button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-[#EAEAEA] bg-white p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-2xl font-bold tracking-[-0.03em] text-[#222222] sm:text-3xl">
            Field Log &amp; Photo Queue
          </h2>
          <span className="text-xs text-[#6E6E6E]">
            {effectiveOnline
              ? 'Notes polished on-device · Photos analyzed in cloud'
              : 'Notes polished on-device · Photos queued for cloud'}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Entry title (e.g. Fresco in Dark Church)"
            className="rounded-xl border border-[#E2E2E2] bg-[#F8F8F8] px-4 py-2.5 text-sm text-[#222222] placeholder:text-[#8A8A8A] focus:border-[#222222] focus:bg-white focus:outline-none"
          />
          <select
            value={landmarkName}
            onChange={(e) => setLandmarkName(e.target.value)}
            className="rounded-xl border border-[#E2E2E2] bg-[#F8F8F8] px-4 py-2.5 text-sm text-[#222222] focus:border-[#222222] focus:bg-white focus:outline-none"
          >
            <option value="">Tag a site (optional)</option>
            {pack.landmarks.map((l) => (
              <option key={l.id} value={l.name}>
                {l.name}
              </option>
            ))}
          </select>
        </div>

        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Quick field note (e.g. '8th level tunnel, millstone door, zero signal') — refined locally by Gemini Nano..."
          className="w-full resize-none rounded-xl border border-[#E2E2E2] bg-[#F8F8F8] p-4 text-sm text-[#222222] placeholder:text-[#8A8A8A] focus:border-[#222222] focus:bg-white focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
              id="cepp-photo-input"
            />
            <label
              htmlFor="cepp-photo-input"
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#D8D8D8] bg-white px-4 py-2 text-xs font-medium text-[#222222] transition hover:border-[#222222]"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{imageDataUrl ? 'Replace photo' : 'Attach photo'}</span>
            </label>
            {imageDataUrl && (
              <img
                src={imageDataUrl}
                alt="Preview"
                className="h-10 w-10 rounded-lg border border-[#E6E6E6] object-cover"
              />
            )}
          </div>

          <button
            type="submit"
            disabled={(!note.trim() && !imageDataUrl) || submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#222222] px-5 py-2.5 text-xs font-medium text-white transition hover:bg-[#3A3A3A] disabled:opacity-40"
          >
            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>
              {imageDataUrl && !effectiveOnline
                ? 'Save & queue photo'
                : imageDataUrl
                  ? 'Save & analyze photo'
                  : 'Save note'}
            </span>
          </button>
        </div>
      </form>

      {/* Entries */}
      <section className="space-y-4">
        <h3 className="text-2xl font-bold tracking-[-0.03em] text-[#222222]">Recorded Entries</h3>

        {entries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCDCDC] bg-white p-10 text-center text-sm text-[#6E6E6E]">
            No entries yet. Snap a fresco, trail sign, or menu — even without signal — and Cepp
            will polish your note locally and queue the photo for Cloud Gemini.
          </div>
        ) : (
          <div className="space-y-4">
            {entries.map((entry) => (
              <article
                key={entry.id}
                className="grid gap-6 rounded-2xl border border-[#EAEAEA] bg-white p-6 sm:grid-cols-12"
              >
                <div className="space-y-2 sm:col-span-3">
                  {entry.imageDataUrl && (
                    <img
                      src={entry.imageDataUrl}
                      alt={entry.title}
                      className="aspect-[4/3] w-full rounded-xl border border-[#EAEAEA] object-cover"
                    />
                  )}
                  <div className="font-mono text-[11px] text-[#888888]">
                    {new Date(entry.createdAt).toLocaleString()}
                  </div>
                  <div className="text-xs font-medium">
                    {entry.status === 'queued-for-cloud' && (
                      <span className="text-[#B91C1C]">Queued for cloud</span>
                    )}
                    {entry.status === 'analyzing' && (
                      <span className="text-blue-700">Analyzing in cloud...</span>
                    )}
                    {entry.status === 'cloud-analyzed' && (
                      <span className="text-emerald-700">Cloud analyzed</span>
                    )}
                    {entry.status === 'local-only' && (
                      <span className="text-[#6E6E6E]">Saved locally</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteEntry(entry.id)}
                    className="text-xs text-[#888888] transition hover:text-[#B91C1C]"
                  >
                    Remove
                  </button>
                </div>

                <div className="space-y-3 sm:col-span-9">
                  <div>
                    <h4 className="text-xl font-bold tracking-[-0.025em] text-[#222222]">
                      {entry.title}
                    </h4>
                    {entry.landmarkName && (
                      <div className="text-xs text-[#6E6E6E]">{entry.landmarkName}</div>
                    )}
                  </div>

                  {entry.polishedNote && (
                    <div className="rounded-xl bg-[#F8F8F8] p-4">
                      <div className="mb-1 font-mono text-[11px] text-emerald-700">
                        On-device note
                      </div>
                      <p className="text-sm leading-relaxed text-[#333333]">{entry.polishedNote}</p>
                    </div>
                  )}

                  {entry.cloudAnalysis && (
                    <div className="rounded-xl border border-[#E6E6E6] bg-white p-4">
                      <div className="mb-1 font-mono text-[11px] text-blue-700">
                        Cloud Gemini 3.5 Flash multimodal
                      </div>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#333333]">
                        {entry.cloudAnalysis}
                      </p>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
