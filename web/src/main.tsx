import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App';
import { Landing } from './components/Landing';

// "/" is the public page; the app lives at /app. Installs made before this split open "/" standalone.
const isApp = location.pathname.startsWith('/app') || (matchMedia('(display-mode: standalone)').matches && location.hash !== '#region');

// Register PWA service worker immediately for offline capability & installability
registerSW({
  immediate: true,
  onNeedRefresh() {
    console.log('[PWA] New content available, refresh to update.');
  },
  onOfflineReady() {
    console.log('[PWA] Cepp is ready to work 100% offline.');
  },
});

// The app is drawn for a phone: on wide screens run it in a phone-sized iframe, so its fixed layers,
// dvh heights and breakpoints all see a phone viewport.
const framed = isApp && window === window.top && matchMedia('(min-width: 700px) and (pointer: fine)').matches;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {framed ? (
      <div className="flex h-[100dvh] items-center justify-center bg-[var(--ink)]">
        <iframe
          title="Cepp"
          src={location.href}
          allow="geolocation; microphone; camera; clipboard-write"
          className="h-[min(940px,calc(100dvh-32px))] w-[480px] rounded-[32px] border-0 bg-[var(--paper)]"
        />
      </div>
    ) : isApp ? <App /> : <Landing />}
  </StrictMode>
);
