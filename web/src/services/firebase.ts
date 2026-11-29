import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai';
import type { HybridCapabilities } from '../types/cepp';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.projectId &&
      firebaseConfig.appId &&
      !firebaseConfig.apiKey.includes('your_api_key')
  );
}

let appInstance: FirebaseApp | null = null;
let appCheckInstance: AppCheck | null = null;
let aiInstance: AI | null = null;

export function getFirebaseServices(): {
  app: FirebaseApp | null;
  appCheck: AppCheck | null;
  ai: AI | null;
} {
  if (!isFirebaseConfigured()) {
    return { app: null, appCheck: null, ai: null };
  }

  if (!appInstance) {
    appInstance = initializeApp(firebaseConfig);

    // App Check debug token: on localhost, and on ANY host in local dev (phones on the LAN
    // can't pass reCAPTCHA because the LAN IP isn't an allowed domain). Never in production builds.
    const isLocalhost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    const useDebug =
      (isLocalhost || import.meta.env.DEV) && import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG === 'true';
    const siteKey = (import.meta.env.VITE_FIREBASE_RECAPTCHA_SITE_KEY as string | undefined)?.trim();
    // A fixed, console-registered token lets every dev device share one registration.
    // DEV-only on purpose: the ternary keeps the token out of the published bundle.
    const fixedDebugToken = import.meta.env.DEV
      ? (import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN as string | undefined)?.trim()
      : undefined;

    if (useDebug) {
      (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN = fixedDebugToken || true;
    }

    if (siteKey || useDebug) {
      try {
        appCheckInstance = initializeAppCheck(appInstance, {
          provider: new ReCaptchaEnterpriseProvider(
            siteKey || 'debug-only'
          ),
          isTokenAutoRefreshEnabled: true,
        });
      } catch (err) {
        console.warn('[Cepp] App Check initialization warning:', err);
      }
    }

    aiInstance = getAI(appInstance, {
      backend: new GoogleAIBackend(),
    });
  }

  return { app: appInstance, appCheck: appCheckInstance, ai: aiInstance };
}

interface ChromeLanguageModelGlobal {
  availability?: (options?: Record<string, unknown>) => Promise<string>;
  create?: (
    options?: Record<string, unknown>
  ) => Promise<{ destroy?: () => void }>;
}

export async function triggerOnDeviceModelDownload(
  onProgress: (pct: number) => void
): Promise<HybridCapabilities['onDeviceStatus']> {
  const lm = (globalThis as unknown as { LanguageModel?: ChromeLanguageModelGlobal })
    .LanguageModel;
  if (!lm || typeof lm.create !== 'function') {
    return 'unavailable';
  }
  const session = await lm.create({
    expectedOutputs: [{ type: 'text', languages: ['en'] }],
    monitor(m: EventTarget) {
      m.addEventListener('downloadprogress', (e: Event) => {
        const pe = e as ProgressEvent & { loaded?: number; total?: number };
        const ratio =
          typeof pe.loaded === 'number'
            ? pe.total && pe.total > 0
              ? pe.loaded / pe.total
              : pe.loaded <= 1
                ? pe.loaded
                : 0
            : 0;
        onProgress(Math.min(100, Math.round(ratio * 100)));
      });
    },
  });
  session.destroy?.();
  return detectOnDeviceStatus();
}

export async function detectOnDeviceStatus(): Promise<
  HybridCapabilities['onDeviceStatus']
> {
  // Some Chrome builds never resolve availability(); don't let that block a question.
  return Promise.race([
    probeOnDeviceStatus(),
    new Promise<HybridCapabilities['onDeviceStatus']>((r) => setTimeout(() => r('unavailable'), 3000)),
  ]);
}

async function probeOnDeviceStatus(): Promise<HybridCapabilities['onDeviceStatus']> {
  try {
    const lm = (globalThis as unknown as { LanguageModel?: ChromeLanguageModelGlobal })
      .LanguageModel;
    if (lm && typeof lm.availability === 'function') {
      const status = await lm.availability({
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      });
      if (status === 'available' || status === 'readily') return 'available';
      if (status === 'downloadable' || status === 'after-download') return 'downloadable';
      if (status === 'downloading') return 'downloading';
      return 'unavailable';
    }

    const legacyAi = (
      globalThis as unknown as {
        ai?: { languageModel?: { capabilities?: () => Promise<{ available?: string }> } };
      }
    ).ai;
    if (legacyAi?.languageModel?.capabilities) {
      const caps = await legacyAi.languageModel.capabilities();
      if (caps.available === 'readily') return 'available';
      if (caps.available === 'after-download') return 'downloadable';
    }
  } catch {
    // Ignore probe errors on unsupported browsers
  }
  return 'unavailable';
}

export async function getHybridCapabilities(): Promise<HybridCapabilities> {
  const onDeviceStatus = await detectOnDeviceStatus();
  const { appCheck } = getFirebaseServices();
  return {
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    firebaseConfigured: isFirebaseConfigured(),
    appCheckActive: Boolean(appCheck),
    onDeviceSupported: onDeviceStatus === 'available' || onDeviceStatus === 'downloadable',
    onDeviceStatus,
  };
}
