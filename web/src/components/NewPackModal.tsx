import { useState } from 'react';
import { Loader2, X } from 'lucide-react';

interface NewPackModalProps {
  open: boolean;
  effectiveOnline: boolean;
  onClose: () => void;
  onGenerate: (destinationName: string) => Promise<void>;
}

const SUGGESTIONS = ['Kyoto, Japan', 'Petra, Jordan', 'Machu Picchu, Peru', 'Patagonia, Chile'];

export function NewPackModal({
  open,
  effectiveOnline,
  onClose,
  onGenerate,
}: NewPackModalProps) {
  const [city, setCity] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!city.trim() || loading || !effectiveOnline) return;
    setLoading(true);
    setError(null);
    try {
      await onGenerate(city.trim());
      setCity('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate destination pack.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181818]/65 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#E6E6E6] bg-white p-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <h3 className="text-xl font-bold tracking-[-0.03em] text-[#222222]">
            Generate Offline City Pack
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#757575] hover:bg-[#F3F3F3] hover:text-[#222222]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-[#6E6E6E]">
          Cloud Gemini generates a compact offline dossier (landmarks, dead-zone briefings, and
          local phrases) and caches it in IndexedDB so Gemini Nano can guide you without signal.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="e.g. Kyoto, Petra, Dolomites, Banff"
            className="w-full rounded-xl border border-[#E2E2E2] bg-[#F8F8F8] px-4 py-2.5 text-sm text-[#222222] focus:border-[#222222] focus:bg-white focus:outline-none"
          />

          <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setCity(s)}
                className="rounded-md border border-[#E6E6E6] px-2.5 py-1 text-xs text-[#666666] transition hover:border-[#222222] hover:text-[#222222]"
              >
                {s}
              </button>
            ))}
          </div>

          {!effectiveOnline && (
            <div className="rounded-xl bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
              Reconnect to the internet (or disable Dead-zone mode) to generate a new pack from
              Cloud Gemini.
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">{error}</div>
          )}

          <button
            type="submit"
            disabled={!city.trim() || loading || !effectiveOnline}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#222222] px-4 py-3 text-xs font-medium text-white transition hover:bg-[#3A3A3A] disabled:opacity-40"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Building pack with Cloud Gemini...</span>
              </>
            ) : (
              <span>Generate &amp; cache offline pack</span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
