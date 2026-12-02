import { getApp, getApps, initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import {
  browserPopupRedirectResolver,
  browserSessionPersistence,
  connectAuthEmulator,
  getAuth,
  initializeAuth,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

// Never allow emulator connections in production builds
export const useEmulators = import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === 'true';
export const useCloudFunctions =
  useEmulators || import.meta.env.VITE_USE_CLOUD_FUNCTIONS === 'true';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
  console.error(
    'Firebase configuration is incomplete. Verify VITE_FIREBASE_* environment variables are configured.'
  );
}

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
// Session-scoped auth ensures closing the browser/tab signs out cleanly so reopening opens on the fresh Landing Page
let authInstance: Auth;
try {
  authInstance = initializeAuth(app, {
    persistence: browserSessionPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
} catch {
  authInstance = getAuth(app);
  void setPersistence(authInstance, browserSessionPersistence);
}
export const auth = authInstance;
auth.useDeviceLanguage();

// Multi-tab IndexedDB persistence eliminates repeated Firestore reads under heavy traffic
let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  });
} catch {
  firestoreInstance = getFirestore(app);
}
export const db = firestoreInstance;
export const functions = getFunctions(app, 'us-central1');

if (useEmulators) {
  try {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  } catch {
    // Ignore if already connected during HMR
  }
  try {
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  } catch {
    // Ignore if already connected during HMR
  }
  try {
    connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  } catch {
    // Ignore if already connected during HMR
  }
}

// Initialize Firebase App Check when VITE_RECAPTCHA_SITE_KEY is configured (Free Tier reCAPTCHA v3)
if (typeof window !== 'undefined') {
  const siteKey = (import.meta.env.VITE_RECAPTCHA_SITE_KEY || '').trim();
  if (import.meta.env.DEV && useEmulators) {
    (globalThis as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      true;
  }
  if (siteKey && siteKey !== 'your_recaptcha_v3_site_key') {
    try {
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(siteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } catch {
      // Ignore duplicate initialization during HMR
    }
  }
}

// Defer analytics outside critical render path
if (typeof window !== 'undefined' && !useEmulators) {
  const loadAnalytics = () => {
    import('firebase/analytics')
      .then(({ getAnalytics }) => {
        try {
          getAnalytics(app);
        } catch {
          // Ignore analytics errors when blocked by adblockers/offline
        }
      })
      .catch(() => {});
  };
  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(loadAnalytics, { timeout: 4000 });
  } else {
    setTimeout(loadAnalytics, 2000);
  }
}

export default app;
