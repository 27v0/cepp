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
} from './services/storage';
import {
  detectOnDeviceStatus,
  getHybridCapabilities,
  triggerOnDeviceModelDownload,
} from './services/firebase';
import { askHybridGuide } from './services/hybridAI';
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
import { orderStops, packCenter } from './utils/geo';

export default function App() {
  const [activePack, setActivePack] = useState<FieldPack>(CAPPADOCIA_PACK);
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

  const effectiveOnline = capabilities.online && !simulateOffline;

  useEffect(() => {
    void (async () => {
      setActivePack((await ensureSeedPack())[0]);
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

  const handleAskAboutLandmark = (landmark: Landmark) => {
    setPendingPrompt(
      `Tell me the story of ${landmark.name} (${landmark.localName}) and what I should watch out for on-site.`
    );
    setActiveTab('guide');
  };

  // opener: something Cepp said on the home screen that this question answers
  const handleSendMessage = async (question: string, forceCloud: boolean, extraContext?: string, opener?: string) => {
    const userMsg: GuideMessage = {
      id: `u-${Date.now()}`,
      packId: activePack.id,
      role: 'user',
      text: question,
      timestamp: Date.now(),
    };
    const openerMsg: GuideMessage | undefined = opener
      ? { id: `a-${Date.now()}-o`, packId: activePack.id, role: 'assistant', text: opener, timestamp: Date.now() - 1 }
      : undefined;
    const nextHistory = [...messages, ...(openerMsg ? [openerMsg] : []), userMsg];
    setMessages(nextHistory);
    if (openerMsg) await saveMessage(openerMsg);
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

  const activeRoute = (() => {
    if (chatRoute) return chatRoute;
    if (!routeThemeId) return null;
    const r = routesForPack(activePack).find((x) => x.theme.id === routeThemeId);
    if (!r) return null;
    return { title: r.theme.title, stops: orderStops(packCenter(activePack), r.stops).stops };
  })();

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
            onYes={(idea) => {
              setActiveTab('guide');
              if (!isGuideLoading) void handleSendMessage('Yes!', false, `The traveler said yes to your last suggestion: "${idea}" Tell them only how to do exactly that and what to know, in a few short lines.`, idea);
            }}
            simulateOffline={simulateOffline}
            onToggleSimulateOffline={() => setSimulateOffline((v) => !v)}
            onAskAboutLandmark={handleAskAboutLandmark}
            onOpenRoute={(id) => {
              setRouteThemeId(id);
              setChatRoute(null);
              setActiveTab('map');
            }}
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
