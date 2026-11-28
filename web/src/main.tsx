import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App';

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
    <App />
  </StrictMode>
);
