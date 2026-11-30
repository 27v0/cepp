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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isApp ? <App /> : <Landing />}
  </StrictMode>
);
