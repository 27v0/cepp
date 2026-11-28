import { useCallback, useEffect, useState } from 'react';
import { CAPPADOCIA_PACK } from './data/cappadociaPack';
import type {
  FieldPack,
  GuideMessage,
  HybridCapabilities,
  JournalEntry,
  Landmark,
} from './types/cepp';
import {
  clearMessagesForPack,
  deleteJournalEntry,
  ensureSeedPack,
  getJournalByPack,
  getMessagesByPack,
  saveJournalEntry,
  saveMessage,
  savePack,
} from './services/storage';
import {
  detectOnDeviceStatus,
  getHybridCapabilities,
  triggerOnDeviceModelDownload,
} from './services/firebase';
import {
  analyzeFieldPhotoInCloud,
  askHybridGuide,
  generateDestinationPackInCloud,
  polishFieldNoteOnDevice,
} from './services/hybridAI';
import { BrandCard } from './components/BrandCard';
import { StatusHeader, type TabId } from './components/StatusHeader';
import { ExploreTab } from './components/ExploreTab';
import { MapTab } from './components/MapTab';
import { GuideTab } from './components/GuideTab';
import { TranslateTab } from './components/TranslateTab';
import { ToolsTab } from './components/ToolsTab';
import { NewPackModal } from './components/NewPackModal';
import { AccessGate } from './components/AccessGate';

const PREVIEW_PASSCODE = ((import.meta.env.VITE_PREVIEW_PASSCODE as string | undefined) || '').trim();
const IS_LOCALHOST =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

export default function App() {
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    if (!PREVIEW_PASSCODE || IS_LOCALHOST) return true;
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem('cepp_preview_unlocked') === '1';
  });
  const [packs, setPacks] = useState<FieldPack[]>([CAPPADOCIA_PACK]);
  const [activePackId, setActivePackId] = useState<string>(CAPPADOCIA_PACK.id);
  const [activeTab, setActiveTab] = useState<TabId>('explore');
  const [showNewPackModal, setShowNewPackModal] = useState(false);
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

  const [journal, setJournal] = useState<JournalEntry[]>([]);
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);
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
  const queuedCount = journal.filter((e) => e.status === 'queued-for-cloud').length;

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
      const [msgs, entries] = await Promise.all([
        getMessagesByPack(activePack.id),
        getJournalByPack(activePack.id),
      ]);
      setMessages(msgs);
      setJournal(entries);
    })();
  }, [activePack.id]);

  const handleSyncQueue = useCallback(async () => {
    if (!effectiveOnline || isSyncingQueue) return;
    const queued = journal.filter((e) => e.status === 'queued-for-cloud' && e.imageDataUrl);
    if (queued.length === 0) return;

    setIsSyncingQueue(true);
    try {
      for (const entry of queued) {
        const analyzingEntry: JournalEntry = { ...entry, status: 'analyzing' };
        await saveJournalEntry(analyzingEntry);
        setJournal((prev) => prev.map((e) => (e.id === entry.id ? analyzingEntry : e)));

        try {
          const res = await analyzeFieldPhotoInCloud(
            activePack,
            entry.imageDataUrl!,
            entry.imageMimeType || 'image/jpeg',
            entry.userNote,
            entry.landmarkName
          );
          const doneEntry: JournalEntry = {
            ...analyzingEntry,
            status: 'cloud-analyzed',
            cloudAnalysis: res.text,
            photoInferenceSource: 'in_cloud',
            analyzedAt: Date.now(),
          };
          await saveJournalEntry(doneEntry);
          setJournal((prev) => prev.map((e) => (e.id === entry.id ? doneEntry : e)));
        } catch (err) {
          const reverted: JournalEntry = {
            ...entry,
            status: 'queued-for-cloud',
            cloudAnalysis:
              err instanceof Error ? err.message : 'Cloud analysis pending Firebase setup.',
          };
          await saveJournalEntry(reverted);
          setJournal((prev) => prev.map((e) => (e.id === entry.id ? reverted : e)));
        }
      }
    } finally {
      setIsSyncingQueue(false);
    }
  }, [effectiveOnline, isSyncingQueue, journal, activePack]);

  useEffect(() => {
    if (effectiveOnline && queuedCount > 0 && capabilities.firebaseConfigured && !isSyncingQueue) {
      void handleSyncQueue();
    }
  }, [effectiveOnline, queuedCount, capabilities.firebaseConfigured, isSyncingQueue, handleSyncQueue]);

  const handleAskAboutLandmark = (landmark: Landmark) => {
    setPendingPrompt(
      `Tell me the story of ${landmark.name} (${landmark.localName}) and what I should watch out for on-site.`
    );
    setActiveTab('guide');
  };

  const handleSendMessage = async (question: string, forceCloud: boolean) => {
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

  const handleAddJournalEntry = async (params: {
    title: string;
    landmarkName?: string;
    userNote: string;
    imageDataUrl?: string;
    imageMimeType?: string;
  }) => {
    let polishedNote = params.userNote;
    let noteSource: JournalEntry['noteInferenceSource'] = 'local_cache';

    if (params.userNote) {
      const polished = await polishFieldNoteOnDevice(
        activePack,
        params.userNote,
        params.landmarkName,
        simulateOffline
      );
      polishedNote = polished.text;
      noteSource = polished.inferenceSource;
    }

    const hasPhoto = Boolean(params.imageDataUrl);
    const initialStatus: JournalEntry['status'] = hasPhoto
      ? effectiveOnline && capabilities.firebaseConfigured
        ? 'analyzing'
        : 'queued-for-cloud'
      : 'local-only';

    const entry: JournalEntry = {
      id: `j-${Date.now()}`,
      packId: activePack.id,
      title: params.title,
      landmarkName: params.landmarkName,
      userNote: params.userNote,
      polishedNote,
      imageDataUrl: params.imageDataUrl,
      imageMimeType: params.imageMimeType,
      status: initialStatus,
      noteInferenceSource: noteSource,
      createdAt: Date.now(),
    };

    await saveJournalEntry(entry);
    setJournal((prev) => [entry, ...prev]);

    if (hasPhoto && initialStatus === 'analyzing' && params.imageDataUrl) {
      try {
        const res = await analyzeFieldPhotoInCloud(
          activePack,
          params.imageDataUrl,
          params.imageMimeType || 'image/jpeg',
          params.userNote,
          params.landmarkName
        );
        const analyzed: JournalEntry = {
          ...entry,
          status: 'cloud-analyzed',
          cloudAnalysis: res.text,
          photoInferenceSource: 'in_cloud',
          analyzedAt: Date.now(),
        };
        await saveJournalEntry(analyzed);
        setJournal((prev) => prev.map((e) => (e.id === entry.id ? analyzed : e)));
      } catch (err) {
        const queuedFallback: JournalEntry = {
          ...entry,
          status: 'queued-for-cloud',
          cloudAnalysis: err instanceof Error ? err.message : undefined,
        };
        await saveJournalEntry(queuedFallback);
        setJournal((prev) => prev.map((e) => (e.id === entry.id ? queuedFallback : e)));
      }
    }
  };

  const handleDeleteJournalEntry = async (id: string) => {
    await deleteJournalEntry(id);
    setJournal((prev) => prev.filter((e) => e.id === id));
  };

  const handleGeneratePack = async (destinationName: string) => {
    const newPack = await generateDestinationPackInCloud(destinationName);
    await savePack(newPack);
    setPacks((prev) => [newPack, ...prev]);
    setActivePackId(newPack.id);
    setActiveTab('explore');
  };

  if (!unlocked && PREVIEW_PASSCODE) {
    return <AccessGate expectedPasscode={PREVIEW_PASSCODE} onUnlock={() => setUnlocked(true)} />;
  }

  return (
    <div className="min-h-screen bg-white pb-24 text-[#222222] sm:pb-16">
      <StatusHeader
        packs={packs}
        activePack={activePack}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onSelectPack={setActivePackId}
        onOpenNewPackModal={() => setShowNewPackModal(true)}
        capabilities={capabilities}
        nanoDownloadPct={nanoDownloadPct}
        onTriggerNanoDownload={handleTriggerNanoDownload}
        simulateOffline={simulateOffline}
        onToggleSimulateOffline={() => setSimulateOffline((s) => !s)}
        queuedCount={queuedCount}
      />

      <main className="mx-auto max-w-6xl space-y-10 px-4 pt-6 sm:px-6">
        {activeTab === 'explore' && (
          <BrandCard
            pack={activePack}
            effectiveOnline={effectiveOnline}
            onStartGuide={() => setActiveTab('guide')}
            onGeneratePack={() => setShowNewPackModal(true)}
          />
        )}

        {activeTab === 'explore' && (
          <ExploreTab
            pack={activePack}
            effectiveOnline={effectiveOnline}
            onDeviceReady={capabilities.onDeviceStatus === 'available'}
            simulateOffline={simulateOffline}
            onAskAboutLandmark={handleAskAboutLandmark}
            onOpenInGuide={(prompt) => {
              setPendingPrompt(prompt);
              setActiveTab('guide');
            }}
            onOpenNewPackModal={() => setShowNewPackModal(true)}
          />
        )}

        {activeTab === 'map' && (
          <MapTab
            pack={activePack}
            effectiveOnline={effectiveOnline}
            onAskAboutLandmark={handleAskAboutLandmark}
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
          />
        )}

        {activeTab === 'translate' && (
          <TranslateTab pack={activePack} simulateOffline={simulateOffline} />
        )}

        {activeTab === 'tools' && (
          <ToolsTab
            pack={activePack}
            effectiveOnline={effectiveOnline}
            entries={journal}
            isSyncingQueue={isSyncingQueue}
            onAddEntry={handleAddJournalEntry}
            onSyncQueue={handleSyncQueue}
            onDeleteEntry={handleDeleteJournalEntry}
          />
        )}
      </main>

      <NewPackModal
        open={showNewPackModal}
        effectiveOnline={effectiveOnline}
        onClose={() => setShowNewPackModal(false)}
        onGenerate={handleGeneratePack}
      />
    </div>
  );
}
