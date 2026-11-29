import { useCallback, useEffect, useState } from 'react';
import { CAPPADOCIA_PACK } from './data/cappadociaPack';
import type {
  FieldPack,
  GuideMessage,
  HybridCapabilities,
  Landmark,
} from './types/cepp';
import {
  clearMessagesForPack,
  ensureSeedPack,
  getMessagesByPack,
  saveMessage,
  savePack,
} from './services/storage';
import {
  detectOnDeviceStatus,
  getHybridCapabilities,
  triggerOnDeviceModelDownload,
} from './services/firebase';
import { askHybridGuide, generateDestinationPackInCloud } from './services/hybridAI';
import { StatusHeader, type TabId } from './components/StatusHeader';
import { HomeTab } from './components/HomeTab';
import { MapTab } from './components/MapTab';
import { DiscoverTab } from './components/DiscoverTab';
import { GuideTab } from './components/GuideTab';
import { ToolsTab } from './components/ToolsTab';
import { TalkTab } from './components/TalkTab';
import { SosCard } from './components/SosCard';
import { TripSheet } from './components/TripSheet';
import { routesForPack } from './data/routes';
import { haversineKm, orderStops, packCenter, useUserLocation } from './utils/geo';
import { AccessGate } from './components/AccessGate';

const PREVIEW_PASSCODE = ((import.meta.env.VITE_PREVIEW_PASSCODE as string | undefined) || '').trim();
const IS_LOCALHOST =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

export default function App() {
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    // Gate only deployed previews; never in local dev (incl. phones on the LAN)
    if (!PREVIEW_PASSCODE || IS_LOCALHOST || import.meta.env.DEV) return true;
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem('cepp_preview_unlocked') === '1';
  });
  const [packs, setPacks] = useState<FieldPack[]>([CAPPADOCIA_PACK]);
  const [activePackId, setActivePackId] = useState<string>(CAPPADOCIA_PACK.id);
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [simulateOffline, setSimulateOffline] = useState(false);

  const [capabilities, setCapabilities] = useState<HybridCapabilities>({
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    firebaseConfigured: false,
    appCheckActive: false,
    onDeviceSupported: false,
    onDeviceStatus: 'checking',
  });

  const [messages, setMessages] = useState<GuideMessage[]>([]);
  const [isGuideLoading, setIsGuideLoading] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);

  const [sosOpen, setSosOpen] = useState(false);
  const [tripOpen, setTripOpen] = useState(false);
  const loc = useUserLocation();
  const [detectedCity, setDetectedCity] = useState<{ name: string; country: string } | null>(null);
  const [isGeneratingCity, setIsGeneratingCity] = useState(false);
  const [routeThemeId, setRouteThemeId] = useState<string | null>(null);
  const [chatFresh, setChatFresh] = useState(false);
  const [seenPlaces, setSeenPlaces] = useState<Landmark[]>([]);
  const [chatRoute, setChatRoute] = useState<{ title: string; stops: Landmark[] } | null>(null);
  const [nanoDownloadPct, setNanoDownloadPct] = useState<number | null>(null);

  const handleTriggerNanoDownload = useCallback(() => {
    setCapabilities((prev) => ({ ...prev, onDeviceStatus: 'downloading' }));
    setNanoDownloadPct(0);
    void triggerOnDeviceModelDownload((pct) => {
      setNanoDownloadPct(pct);
    })
      .then((finalStatus) => {
        setCapabilities((prev) => ({
          ...prev,
          onDeviceStatus: finalStatus,
          onDeviceSupported: finalStatus === 'available' || finalStatus === 'downloadable',
        }));
        if (finalStatus === 'available') setNanoDownloadPct(null);
      })
      .catch((err) => {
        console.warn('[Cepp] On-device model download error:', err);
        void detectOnDeviceStatus().then((status) =>
          setCapabilities((prev) => ({ ...prev, onDeviceStatus: status }))
        );
      });
  }, []);

  const activePack = packs.find((p) => p.id === activePackId) ?? packs[0] ?? CAPPADOCIA_PACK;
  const effectiveOnline = capabilities.online && !simulateOffline;

  useEffect(() => {
    void (async () => {
      const loadedPacks = await ensureSeedPack();
      setPacks(loadedPacks);
      const caps = await getHybridCapabilities();
      setCapabilities(caps);
    })();

    const onOnline = () => setCapabilities((c) => ({ ...c, online: true }));
    const onOffline = () => setCapabilities((c) => ({ ...c, online: false }));
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Home is a single "device face": no scrolling at all
  useEffect(() => {
    const lock = activeTab === 'home' || activeTab === 'map';
    document.documentElement.style.overflow = lock ? 'hidden' : '';
    document.body.style.overflow = lock ? 'hidden' : '';
    // Every screen opens at the top
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  // Hardware feel: a tiny haptic tick on every button press (Android Chrome)
  useEffect(() => {
    const tick = (e: PointerEvent) => {
      if ((e.target as HTMLElement)?.closest('button, a')) navigator.vibrate?.(6);
    };
    window.addEventListener('pointerdown', tick);
    return () => window.removeEventListener('pointerdown', tick);
  }, []);

  // Poll Chrome Gemini Nano status while downloading so the badge flips to "ready" live
  useEffect(() => {
    if (capabilities.onDeviceStatus !== 'downloading') return;
    const timer = window.setInterval(() => {
      void detectOnDeviceStatus().then((status) => {
        setCapabilities((prev) => ({
          ...prev,
          onDeviceStatus: status,
          onDeviceSupported: status === 'available' || status === 'downloadable',
        }));
      });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [capabilities.onDeviceStatus]);

  useEffect(() => {
    void (async () => {
      setMessages(await getMessagesByPack(activePack.id));
      setRouteThemeId(null);
    })();
  }, [activePack.id]);

  // One city at a time: pick the saved city you're standing in, or offer to download yours.
  useEffect(() => {
    if (loc.status !== 'ok') return;
    const near = packs
      .map((p) => ({ p, km: haversineKm(loc.coords, packCenter(p)) }))
      .sort((a, b) => a.km - b.km)[0];
    if (near && near.km < 80) {
      setActivePackId(near.p.id);
      setDetectedCity(null);
      return;
    }
    if (!effectiveOnline) return;
    const ctrl = new AbortController();
    fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&accept-language=en&lat=${loc.coords.lat.toFixed(3)}&lon=${loc.coords.lng.toFixed(3)}`,
      { signal: ctrl.signal }
    )
      .then((r) => r.json())
      .then((d: { address?: Record<string, string> }) => {
        const a = d.address ?? {};
        const name = a.city || a.town || a.province || a.state || a.county;
        if (name) setDetectedCity({ name, country: a.country ?? '' });
      })
      .catch(() => {});
    return () => ctrl.abort();
    // re-run only when the rounded position or city list changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc.status === 'ok' ? `${loc.coords.lat.toFixed(2)},${loc.coords.lng.toFixed(2)}` : '', packs.length, effectiveOnline]);

  const handleDownloadDetectedCity = async () => {
    if (!detectedCity || isGeneratingCity) return;
    setIsGeneratingCity(true);
    try {
      await handleGeneratePack(`${detectedCity.name}${detectedCity.country ? `, ${detectedCity.country}` : ''}`);
      setDetectedCity(null);
    } finally {
      setIsGeneratingCity(false);
    }
  };

  const handleAskAboutLandmark = (landmark: Landmark) => {
    setPendingPrompt(
      `Tell me the story of ${landmark.name} (${landmark.localName}) and what I should watch out for on-site.`
    );
    setActiveTab('guide');
  };

  const handleSendMessage = async (question: string, forceCloud: boolean, extraContext?: string) => {
    const userMsg: GuideMessage = {
      id: `u-${Date.now()}`,
      packId: activePack.id,
      role: 'user',
      text: question,
      timestamp: Date.now(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    await saveMessage(userMsg);

    setIsGuideLoading(true);
    try {
      const res = await askHybridGuide(activePack, question, nextHistory, {
        forceCloud,
        simulateOffline,
        extraContext,
      });
      const aiMsg: GuideMessage = {
        id: `a-${Date.now()}`,
        packId: activePack.id,
        role: 'assistant',
        text: res.text,
        timestamp: Date.now(),
        inferenceSource: res.inferenceSource,
        latencyMs: res.latencyMs,
        modelLabel: res.modelLabel,
        isDeepPlan: forceCloud,
      };
      setMessages((prev) => [...prev, aiMsg]);
      await saveMessage(aiMsg);
    } finally {
      setIsGuideLoading(false);
    }
  };

  const handleClearHistory = async () => {
    await clearMessagesForPack(activePack.id);
    setMessages([]);
  };

  const handleGeneratePack = async (destinationName: string) => {
    const newPack = await generateDestinationPackInCloud(destinationName);
    await savePack(newPack);
    setPacks((prev) => [newPack, ...prev]);
    setActivePackId(newPack.id);
    setActiveTab('home');
  };

  const activeRoute = (() => {
    if (chatRoute) return chatRoute;
    if (!routeThemeId) return null;
    const r = routesForPack(activePack).find((x) => x.theme.id === routeThemeId);
    if (!r) return null;
    return { title: r.theme.title, stops: orderStops(packCenter(activePack), r.stops).stops };
  })();

  if (!unlocked && PREVIEW_PASSCODE) {
    return <AccessGate expectedPasscode={PREVIEW_PASSCODE} onUnlock={() => setUnlocked(true)} />;
  }

  return (
    <div className={`min-h-screen text-[var(--ink)] ${activeTab === 'home' ? 'h-[100dvh] overflow-hidden' : activeTab === 'guide' ? '' : 'pb-28'}`}>
      <StatusHeader
        activeTab={activeTab}
        onSelectTab={(t) => {
          setChatFresh(false);
          setActiveTab(t);
        }}
        capabilities={capabilities}
        nanoDownloadPct={nanoDownloadPct}
        onTriggerNanoDownload={handleTriggerNanoDownload}
      />

      <main className={`mx-auto max-w-3xl px-4 sm:px-6 ${activeTab === 'home' || activeTab === 'talk' || activeTab === 'guide' || activeTab === 'map' || activeTab === 'discover' ? '' : 'pt-[max(env(safe-area-inset-top),16px)]'}`}>
        {activeTab === 'home' && (
          <HomeTab
            pack={activePack}
            effectiveOnline={effectiveOnline}
            onDeviceReady={capabilities.onDeviceStatus === 'available'}
            onOpenTab={setActiveTab}
            onOpenSos={() => setSosOpen(true)}
            onOpenTrip={() => setTripOpen(true)}
            onAsk={(prompt) => {
              setPendingPrompt(prompt);
              setActiveTab('guide');
            }}
            simulateOffline={simulateOffline}
            onToggleSimulateOffline={() => setSimulateOffline((v) => !v)}
            onAskAboutLandmark={handleAskAboutLandmark}
            onOpenRoute={(id) => {
              setRouteThemeId(id);
              setChatRoute(null);
              setActiveTab('map');
            }}
            detectedCity={detectedCity}
            isGeneratingCity={isGeneratingCity}
            onDownloadDetectedCity={handleDownloadDetectedCity}
            packs={packs}
            onSelectPack={setActivePackId}
          />
        )}

        {activeTab === 'map' && (
          <MapTab
            pack={activePack}
            effectiveOnline={effectiveOnline}
            onAskAboutLandmark={handleAskAboutLandmark}
            route={activeRoute}
            onClearRoute={() => {
              setRouteThemeId(null);
              setChatRoute(null);
            }}
            simulateOffline={simulateOffline}
          />
        )}

        {activeTab === 'guide' && (
          <GuideTab
            pack={activePack}
            messages={messages}
            isLoading={isGuideLoading}
            effectiveOnline={effectiveOnline}
            onDeviceReady={capabilities.onDeviceStatus === 'available'}
            pendingPrompt={pendingPrompt}
            onConsumePendingPrompt={() => setPendingPrompt(null)}
            onSendMessage={handleSendMessage}
            onClearHistory={handleClearHistory}
            onClose={() => setActiveTab('home')}
            freshStart={chatFresh}
            seenPlaces={chatFresh ? seenPlaces : []}
            simulateOffline={simulateOffline}
            onShowOnMap={(title, stops) => {
              setChatRoute({ title, stops });
              setActiveTab('map');
            }}
          />
        )}

        {activeTab === 'discover' && (
          <DiscoverTab
            pack={activePack}
            onClose={() => setActiveTab('home')}
            onShowOnMap={(l) => {
              setChatRoute({ title: l.name, stops: [l] });
              setActiveTab('map');
            }}
            onAsk={handleAskAboutLandmark}
            onFinish={(seen) => {
              setSeenPlaces(seen);
              setChatFresh(true);
              setActiveTab('guide');
            }}
          />
        )}

        {activeTab === 'talk' && <TalkTab pack={activePack} simulateOffline={simulateOffline} />}

        {activeTab === 'tools' && (
          <ToolsTab
            pack={activePack}
            effectiveOnline={effectiveOnline}
            simulateOffline={simulateOffline}
            onOpenSos={() => setSosOpen(true)}
          />
        )}
      </main>

      <SosCard pack={activePack} open={sosOpen} onClose={() => setSosOpen(false)} />
      <TripSheet
        pack={activePack}
        open={tripOpen}
        onClose={() => setTripOpen(false)}
        onPlan={(question, context) => {
          setTripOpen(false);
          setChatFresh(false);
          setActiveTab('guide');
          void handleSendMessage(question, false, context); // lite/on-device: a deep cloud plan takes too long to wait for
        }}
      />

    </div>
  );
}
