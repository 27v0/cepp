import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, RefreshCw, ShieldAlert } from 'lucide-react';
import type { FieldPack } from '../types/cepp';
import { fetchCityBriefingInCloud, type BriefingKind, type CityBriefing } from '../services/hybridAI';
import { packCenter } from '../utils/geo';
import { LocalGuide } from './LocalGuide';
import { HelpNearby } from './HelpNearby';

interface ToolsTabProps {
  pack: FieldPack;
  effectiveOnline: boolean;
  simulateOffline: boolean;
  onOpenSos: () => void;
}

// ---------- tiny cache helpers (every tool keeps its last good answer) ----------
function readCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function writeCache(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full / blocked */
  }
}

function ago(ts: number | null | undefined): string {
  if (!ts) return 'never';
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

function ToolHeader({ code, title, updatedAt, live }: { code: string; title: string; updatedAt?: number | null; live: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <span className="font-dot text-[13px] text-[var(--muted)]">{code}</span>
        <h3 className="text-lg font-semibold tracking-[-0.02em]">{title}</h3>
      </div>
      <span className="font-label inline-flex items-center gap-1.5 text-[9px] text-[var(--muted)]">
        <span className={`led ${live ? 'led-on' : 'led-off'}`} />
        {live ? 'Live' : 'Saved'} · {ago(updatedAt)}
      </span>
    </div>
  );
}

// ---------- Currency ----------
const DEFAULT_RATES: Record<string, number> = { USD: 1, EUR: 0.92, GBP: 0.79, TRY: 38.5, JPY: 152, JOD: 0.71, PEN: 3.75, CLP: 960, CHF: 0.88, ISK: 138, VND: 25400 };
function localCurrency(label: string) {
  const up = label.toUpperCase();
  return Object.keys(DEFAULT_RATES).find((c) => up.includes(c)) ?? 'USD';
}

function CurrencyTool({ pack, online }: { pack: FieldPack; online: boolean }) {
  const local = localCurrency(pack.currency);
  const cached = readCache<{ rates: Record<string, number>; at: number }>('cepp_fx_v2');
  const [rates, setRates] = useState(cached?.rates ?? DEFAULT_RATES);
  const [at, setAt] = useState<number | null>(cached?.at ?? null);
  const [from, setFrom] = useState('USD');
  const [to, setTo] = useState(local);
  const [amount, setAmount] = useState('100');

  useEffect(() => setTo(local), [local]);
  useEffect(() => {
    if (!online) return;
    fetch('https://open.er-api.com/v6/latest/USD')
      .then((r) => r.json())
      .then((d: { rates?: Record<string, number> }) => {
        if (!d.rates) return;
        const now = Date.now();
        setRates({ ...DEFAULT_RATES, ...d.rates });
        setAt(now);
        writeCache('cepp_fx_v2', { rates: d.rates, at: now });
      })
      .catch(() => {});
  }, [online]);

  const result = useMemo(() => {
    const n = parseFloat(amount.replace(',', '.'));
    if (Number.isNaN(n) || !rates[from] || !rates[to]) return '—';
    return ((n / rates[from]) * rates[to]).toLocaleString('en-US', { maximumFractionDigits: 2 });
  }, [amount, from, to, rates]);

  const codes = Array.from(new Set(['USD', 'EUR', 'GBP', local]));

  return (
    <article className="panel p-5">
      <ToolHeader code="FX" title="Currency" updatedAt={at} live={online && Boolean(at)} />
      <div className="mt-5 flex items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Amount</span>
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="font-dot w-full bg-transparent text-[34px] leading-none outline-none"
          />
        </label>
        <select aria-label="From currency" value={from} onChange={(e) => setFrom(e.target.value)} className="font-mono h-10 rounded-full border border-[var(--rule)] bg-transparent px-3 text-xs">
          {codes.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div className="my-3 flex items-center gap-2">
        <span className="h-px flex-1 bg-[var(--rule)]" />
        <button type="button" aria-label="Swap currencies" onClick={() => { setFrom(to); setTo(from); }} className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--ink)]">
          <ArrowLeftRight className="h-4 w-4" />
        </button>
        <span className="h-px flex-1 bg-[var(--rule)]" />
      </div>
      <div className="flex items-end gap-2">
        <output className="font-dot min-w-0 flex-1 truncate text-[34px] leading-none text-[var(--red)]">{result}</output>
        <select aria-label="To currency" value={to} onChange={(e) => setTo(e.target.value)} className="font-mono h-10 rounded-full border border-[var(--rule)] bg-transparent px-3 text-xs">
          {codes.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
    </article>
  );
}

// ---------- Weather (Open-Meteo, no key) ----------
interface WeatherCache {
  at: number;
  now: { t: number; code: number; wind: number };
  days: { date: string; max: number; min: number; code: number }[];
}
const WMO: [number, string][] = [[0, 'Clear'], [1, 'Mostly clear'], [2, 'Partly cloudy'], [3, 'Overcast'], [45, 'Fog'], [51, 'Drizzle'], [61, 'Rain'], [71, 'Snow'], [80, 'Showers'], [95, 'Storm']];
const wmo = (c: number) => [...WMO].reverse().find(([k]) => c >= k)?.[1] ?? '—';

function WeatherTool({ pack, online }: { pack: FieldPack; online: boolean }) {
  const key = `cepp_wx_${pack.id}`;
  const [wx, setWx] = useState<WeatherCache | null>(() => readCache<WeatherCache>(key));
  useEffect(() => setWx(readCache<WeatherCache>(key)), [key]);
  useEffect(() => {
    if (!online) return;
    const c = packCenter(pack);
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${c.lat.toFixed(3)}&longitude=${c.lng.toFixed(3)}&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code&forecast_days=4&timezone=auto`
    )
      .then((r) => r.json())
      .then((d) => {
        if (!d.current) return;
        const next: WeatherCache = {
          at: Date.now(),
          now: { t: d.current.temperature_2m, code: d.current.weather_code, wind: d.current.wind_speed_10m },
          days: d.daily.time.map((date: string, i: number) => ({ date, max: d.daily.temperature_2m_max[i], min: d.daily.temperature_2m_min[i], code: d.daily.weather_code[i] })),
        };
        setWx(next);
        writeCache(key, next);
      })
      .catch(() => {});
  }, [online, pack, key]);

  return (
    <article className="panel p-5">
      <ToolHeader code="WX" title="Weather" updatedAt={wx?.at} live={online && Boolean(wx)} />
      {wx ? (
        <>
          <div className="mt-5 flex items-end justify-between">
            <div className="font-dot text-[56px] leading-none">{Math.round(wx.now.t)}°</div>
            <div className="text-right text-sm">
              <div className="font-semibold">{wmo(wx.now.code)}</div>
              <div className="font-mono text-xs text-[var(--muted)]">wind {Math.round(wx.now.wind)} km/h</div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-4 gap-2 border-t hairline pt-3">
            {wx.days.map((d) => (
              <div key={d.date} className="text-center">
                <div className="font-label text-[9px] text-[var(--muted)]">{new Date(d.date).toLocaleDateString('en-US', { weekday: 'short' })}</div>
                <div className="font-dot mt-1 text-lg leading-none">{Math.round(d.max)}°</div>
                <div className="font-mono text-[10px] text-[var(--muted)]">{Math.round(d.min)}°</div>
              </div>
            ))}
          </div>
          {pack.id === 'cappadocia-tr' && (
            <p className="mt-3 text-xs text-[var(--ink-2)]">
              Balloons fly only in calm air. Wind under ~15 km/h at dawn is a good sign.
            </p>
          )}
        </>
      ) : (
        <p className="mt-4 text-sm text-[var(--muted)]">Connect once and the forecast is saved for the days ahead.</p>
      )}
    </article>
  );
}

// ---------- News / Events (Cloud + Search grounding, cached) ----------
function BriefingTool({ pack, online, kind }: { pack: FieldPack; online: boolean; kind: BriefingKind }) {
  const key = `cepp_brief_${kind}_${pack.id}`;
  const [data, setData] = useState<CityBriefing | null>(() => readCache<CityBriefing>(key));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setData(readCache<CityBriefing>(key)), [key]);

  const refresh = async () => {
    if (!online || loading) return;
    setLoading(true);
    setError(null);
    try {
      const fresh = await fetchCityBriefingInCloud(pack, kind);
      setData(fresh);
      writeCache(key, fresh);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <article className="panel p-5">
      <ToolHeader code={kind === 'news' ? 'NEWS' : 'WEEK'} title={kind === 'news' ? 'Local news' : 'This week'} updatedAt={data?.updatedAt} live={false} />
      {data?.items.length ? (
        <ul className="mt-4 divide-y divide-[var(--rule)] text-sm">
          {data.items.map((it, i) => (
            <li key={i} className="flex gap-3 py-2.5">
              <span className="font-mono text-[11px] text-[var(--muted)]">0{i + 1}</span>
              <span>{it}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-[var(--muted)]">
          {online ? 'Nothing saved yet.' : 'Nothing saved yet. Update it next time you have signal.'}
        </p>
      )}
      {error && <p className="mt-2 text-xs text-[var(--red)]">{error}</p>}
      <button
        type="button"
        onClick={refresh}
        disabled={!online || loading}
        className="mt-4 inline-flex h-11 items-center gap-2 rounded-full border border-[var(--ink)] px-4 text-xs font-semibold disabled:border-[var(--rule)] disabled:text-[var(--muted)]"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        {online ? (loading ? 'Asking the cloud…' : 'Update now') : 'Needs signal'}
      </button>
    </article>
  );
}

export function ToolsTab({ pack, effectiveOnline, onOpenSos }: ToolsTabProps) {
  return (
    <div className="space-y-12">
      <LocalGuide pack={pack} effectiveOnline={effectiveOnline} />

      <section>
        <header className="mb-4">
          <p className="font-label text-[10px] text-[var(--muted)]">Saved when online · readable offline</p>
          <h2 className="mt-1 text-[28px] font-semibold leading-none tracking-[-0.03em]">Tools you'll actually use</h2>
        </header>
        <div className="grid gap-3 sm:grid-cols-2">
          <CurrencyTool pack={pack} online={effectiveOnline} />
          <WeatherTool pack={pack} online={effectiveOnline} />
          <BriefingTool pack={pack} online={effectiveOnline} kind="events" />
          <BriefingTool pack={pack} online={effectiveOnline} kind="news" />
        </div>

      </section>

      <section>
        <header className="mb-4">
          <p className="font-label text-[10px] text-[var(--muted)]">Works with zero signal</p>
          <h2 className="mt-1 text-[28px] font-semibold leading-none tracking-[-0.03em]">Tools we hope you'll never need</h2>
        </header>
        <button
          type="button"
          onClick={onOpenSos}
          className="flex w-full items-center justify-between gap-4 rounded-[22px] bg-[var(--red)] p-6 text-left text-white shadow-[0_12px_30px_rgba(215,25,33,0.3)] transition hover:bg-[var(--red-deep)]"
        >
          <span>
            <span className="font-dot block text-5xl leading-none">SOS</span>
            <span className="mt-2 block text-sm text-white/85">
              Emergency number, your live GPS position, and exactly what to say about where you are.
            </span>
          </span>
          <ShieldAlert className="h-9 w-9 shrink-0" />
        </button>
        <HelpNearby pack={pack} />
      </section>
    </div>
  );
}
