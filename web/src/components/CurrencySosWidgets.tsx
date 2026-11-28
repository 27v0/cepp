import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Cloud,
  Compass,
  Copy,
  Loader2,
  MapPin,
  Phone,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type { FieldPack, Landmark } from '../types/cepp';
import { fetchLiveCityPulseInCloud, type LiveCityPulse } from '../services/hybridAI';

interface CurrencySosWidgetsProps {
  pack: FieldPack;
  effectiveOnline: boolean;
}

const DEFAULT_RATES_USD: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  TRY: 38.5,
  JPY: 152,
  JOD: 0.71,
  PEN: 3.75,
  CLP: 960,
  CHF: 0.88,
};

const RATES_STORAGE_KEY = 'cepp_cached_fx_rates_v1';

function detectCurrencyCode(currencyLabel: string): string {
  const upper = currencyLabel.toUpperCase();
  const known = ['TRY', 'EUR', 'GBP', 'JPY', 'JOD', 'PEN', 'CLP', 'CHF', 'USD'];
  for (const code of known) {
    if (upper.includes(code)) return code;
  }
  return 'TRY';
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function compassBearing(lat1: number, lon1: number, lat2: number, lon2: number): string {
  const y = Math.sin(((lon2 - lon1) * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180);
  const x =
    Math.cos((lat1 * Math.PI) / 180) * Math.sin((lat2 * Math.PI) / 180) -
    Math.sin((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.cos(((lon2 - lon1) * Math.PI) / 180);
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

export function CurrencySosWidgets({ pack, effectiveOnline }: CurrencySosWidgetsProps) {
  // --- 1. Offline Currency Converter ---
  const localCode = useMemo(() => detectCurrencyCode(pack.currency), [pack.currency]);
  const [rates, setRates] = useState<Record<string, number>>(DEFAULT_RATES_USD);
  const [ratesUpdatedAt, setRatesUpdatedAt] = useState<number | null>(null);
  const [fromCode, setFromCode] = useState<string>('USD');
  const [toCode, setToCode] = useState<string>(localCode);
  const [amount, setAmount] = useState<string>('100');

  useEffect(() => {
    setToCode(localCode);
  }, [localCode]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(RATES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { rates: Record<string, number>; updatedAt: number };
        if (parsed.rates) setRates({ ...DEFAULT_RATES_USD, ...parsed.rates });
        if (parsed.updatedAt) setRatesUpdatedAt(parsed.updatedAt);
      }
    } catch {
      // Ignore storage errors
    }

    if (!effectiveOnline) return;
    fetch('https://open.er-api.com/v6/latest/USD')
      .then((r) => r.json())
      .then((data: { rates?: Record<string, number> }) => {
        if (data?.rates) {
          const merged = { ...DEFAULT_RATES_USD, ...data.rates };
          setRates(merged);
          const now = Date.now();
          setRatesUpdatedAt(now);
          localStorage.setItem(RATES_STORAGE_KEY, JSON.stringify({ rates: merged, updatedAt: now }));
        }
      })
      .catch(() => {
        // Offline or network blocked — cached/default rates remain active
      });
  }, [effectiveOnline]);

  const converted = useMemo(() => {
    const num = parseFloat(amount);
    if (Number.isNaN(num) || !rates[fromCode] || !rates[toCode]) return '—';
    const inUsd = num / rates[fromCode];
    const out = inUsd * rates[toCode];
    return out.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }, [amount, fromCode, toCode, rates]);

  // --- 2. Zero-Signal GPS SOS ---
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [copiedSos, setCopiedSos] = useState(false);

  const locateMe = () => {
    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported on this browser.');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
        setGpsLoading(false);
      },
      (err) => {
        setGpsError(err.message || 'Location permission denied.');
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const nearestLandmark = useMemo((): {
    landmark: Landmark;
    km: number;
    dir: string;
  } | null => {
    if (!coords || pack.landmarks.length === 0) return null;
    let best: { landmark: Landmark; km: number; dir: string } | null = null;
    for (const l of pack.landmarks) {
      const km = haversineKm(coords.lat, coords.lng, l.coordinates.lat, l.coordinates.lng);
      if (!best || km < best.km) {
        best = {
          landmark: l,
          km,
          dir: compassBearing(coords.lat, coords.lng, l.coordinates.lat, l.coordinates.lng),
        };
      }
    }
    return best;
  }, [coords, pack.landmarks]);

  const copySosSms = async () => {
    const coordStr = coords
      ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`
      : `${pack.destination} (GPS unavailable)`;
    const sms = `SOS / ACİL YARDIM — I need assistance in ${pack.destination}. GPS: ${coordStr}${
      nearestLandmark
        ? ` (~${nearestLandmark.km.toFixed(1)} km ${nearestLandmark.dir} of ${nearestLandmark.landmark.name})`
        : ''
    }.`;
    await navigator.clipboard.writeText(sms);
    setCopiedSos(true);
    setTimeout(() => setCopiedSos(false), 2500);
  };

  // --- 3. Today in [City] Live Cloud Briefing (Cached Offline) ---
  const pulseKey = `cepp_live_pulse_${pack.id}`;
  const [pulse, setPulse] = useState<LiveCityPulse | null>(null);
  const [pulseLoading, setPulseLoading] = useState(false);
  const [pulseError, setPulseError] = useState<string | null>(null);

  useEffect(() => {
    setPulseError(null);
    try {
      const cached = localStorage.getItem(pulseKey);
      setPulse(cached ? (JSON.parse(cached) as LiveCityPulse) : null);
    } catch {
      setPulse(null);
    }
  }, [pulseKey]);

  const refreshPulse = async () => {
    if (!effectiveOnline || pulseLoading) return;
    setPulseLoading(true);
    setPulseError(null);
    try {
      const fresh = await fetchLiveCityPulseInCloud(pack);
      setPulse(fresh);
      localStorage.setItem(pulseKey, JSON.stringify(fresh));
    } catch (err) {
      setPulseError(err instanceof Error ? err.message : 'Could not fetch live city briefing.');
    } finally {
      setPulseLoading(false);
    }
  };

  const currencyChoices = Array.from(new Set(['USD', 'EUR', 'GBP', localCode]));
  const telNumber = pack.emergencyNumber.match(/\d+/)?.[0] || '112';

  return (
    <section className="space-y-6">
      {/* Live Cloud Briefing: Today in [City] */}
      <div className="rounded-[22px] border border-[#EBEBEB] bg-white p-6 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-blue-600" />
              <h3 className="text-lg font-bold tracking-[-0.02em] text-[#222222]">
                Today in {pack.destination}
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-[#6A6A6A]">
              Live weather, events &amp; conditions fetched via Cloud Gemini and cached for offline
              use.
            </p>
          </div>

          <button
            type="button"
            disabled={!effectiveOnline || pulseLoading}
            onClick={refreshPulse}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DDDDDD] bg-white px-4 py-2 text-xs font-semibold text-[#222222] transition hover:border-[#222222] disabled:opacity-45"
          >
            {pulseLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>{pulse ? 'Refresh live brief' : 'Fetch live brief'}</span>
          </button>
        </div>

        {pulseError && <p className="mt-3 text-xs text-[#B91C1C]">{pulseError}</p>}

        {pulse ? (
          <div className="mt-4 space-y-3 rounded-2xl bg-[#F7F7F7] p-4 text-sm text-[#333333]">
            <p className="leading-relaxed">{pulse.summary}</p>
            {pulse.highlights.length > 0 && (
              <ul className="space-y-1.5 text-xs text-[#444444]">
                {pulse.highlights.map((h, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-[#888888]">•</span>
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="font-mono text-[11px] text-[#6A6A6A]">
              {pulse.modelLabel} · Cached {new Date(pulse.updatedAt).toLocaleTimeString()}
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded-2xl bg-[#FAFAFA] p-4 text-xs text-[#6A6A6A]">
            {effectiveOnline
              ? 'Tap "Fetch live brief" while online to cache today’s weather, balloon status, and local events before entering a dead-zone.'
              : 'You are currently offline. Reconnect briefly to pull today’s live briefing from Cloud Gemini.'}
          </div>
        )}
      </div>

      {/* 2-Column Utility Row: Offline Currency + Zero-Signal GPS SOS */}
      <div className="grid gap-5 md:grid-cols-2">
        {/* Offline Currency Converter */}
        <div className="rounded-[22px] border border-[#EBEBEB] bg-white p-6 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold tracking-[-0.02em] text-[#222222]">
              Offline Currency Converter
            </h3>
            <span className="rounded-full bg-[#F7F7F7] px-2.5 py-1 font-mono text-[10px] text-[#6A6A6A]">
              {ratesUpdatedAt ? 'Cached rates' : 'Built-in rates'}
            </span>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-label="Amount to convert"
              className="w-28 rounded-xl border border-[#DDDDDD] bg-[#FAFAFA] px-3 py-2 text-sm font-semibold text-[#222222] focus:border-[#222222] focus:bg-white focus:outline-none"
            />
            <select
              value={fromCode}
              onChange={(e) => setFromCode(e.target.value)}
              className="rounded-xl border border-[#DDDDDD] bg-white px-2.5 py-2 text-xs font-semibold text-[#222222]"
            >
              {currencyChoices.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setFromCode(toCode);
                setToCode(fromCode);
              }}
              aria-label="Swap currencies"
              className="rounded-full border border-[#E5E5E5] p-2 text-[#555555] transition hover:border-[#222222] hover:text-[#222222]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>
            <select
              value={toCode}
              onChange={(e) => setToCode(e.target.value)}
              className="rounded-xl border border-[#DDDDDD] bg-white px-2.5 py-2 text-xs font-semibold text-[#222222]"
            >
              {currencyChoices.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-4 flex items-baseline justify-between rounded-2xl bg-[#F7F7F7] px-4 py-3">
            <span className="text-xs text-[#6A6A6A]">
              {amount || '0'} {fromCode} =
            </span>
            <span className="text-xl font-bold tracking-[-0.02em] text-[#222222]">
              {converted} {toCode}
            </span>
          </div>
        </div>

        {/* Zero-Signal GPS SOS Card */}
        <div className="rounded-[22px] border border-[#EBEBEB] bg-white p-6 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#B91C1C]" />
              <h3 className="text-base font-bold tracking-[-0.02em] text-[#222222]">
                Zero-Signal SOS &amp; GPS
              </h3>
            </div>
            <a
              href={`tel:${telNumber}`}
              className="inline-flex items-center gap-1 rounded-full bg-[#B91C1C] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[#991B1B]"
            >
              <Phone className="h-3 w-3" />
              <span>Call {telNumber}</span>
            </a>
          </div>

          <p className="mt-1.5 text-xs text-[#6A6A6A]">
            Satellite GPS works without mobile data. Grab your exact coordinates &amp; nearest site
            to text for help.
          </p>

          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={locateMe}
              disabled={gpsLoading}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#222222] bg-[#222222] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#3A3A3A]"
            >
              {gpsLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <MapPin className="h-3.5 w-3.5" />
              )}
              <span>{coords ? 'Update GPS' : 'Get Satellite GPS'}</span>
            </button>

            <button
              type="button"
              onClick={copySosSms}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DDDDDD] bg-white px-3.5 py-2 text-xs font-semibold text-[#222222] transition hover:border-[#222222]"
            >
              {copiedSos ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>SOS SMS Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy SOS SMS</span>
                </>
              )}
            </button>
          </div>

          {gpsError && (
            <div className="mt-3 flex items-center gap-1.5 text-xs text-[#B91C1C]">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>{gpsError}</span>
            </div>
          )}

          {coords && (
            <div className="mt-3 rounded-2xl bg-[#F7F7F7] px-4 py-2.5 text-xs text-[#333333]">
              <div className="font-mono font-medium text-[#222222]">
                {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)} (±{coords.accuracy}m)
              </div>
              {nearestLandmark && (
                <div className="mt-1 flex items-center gap-1.5 text-[#555555]">
                  <Compass className="h-3.5 w-3.5" />
                  <span>
                    Nearest cached site: <strong>{nearestLandmark.landmark.name}</strong> (
                    {nearestLandmark.km.toFixed(1)} km {nearestLandmark.dir})
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
