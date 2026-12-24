import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

const cfg = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// أسماء المتغيرات الناقصة في هذه البيئة (لعرض رسالة واضحة بدل صفحة فاضية)
export const missingEnv = Object.entries({
  NEXT_PUBLIC_FIREBASE_API_KEY: cfg.apiKey, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: cfg.authDomain, NEXT_PUBLIC_FIREBASE_PROJECT_ID: cfg.projectId,
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: cfg.storageBucket, NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: cfg.messagingSenderId, NEXT_PUBLIC_FIREBASE_APP_ID: cfg.appId,
}).filter(([, v]) => !v).map(([k]) => k);

let _auth; let _db;
// لا نهيّئ Firebase على الخادم أثناء البناء (الصفحة كلها تعمل في المتصفح)،
// فلا ينهار البناء إذا غابت المتغيرات؛ وإن غابت يظهر الخطأ عند محاولة الدخول فقط.
if (typeof window !== 'undefined' && !missingEnv.length) {
  const app = getApps().length ? getApps()[0] : initializeApp(cfg);
  _auth = getAuth(app);
  // تخزين محلي دائم + اكتشاف تلقائي للاتصال البطيء
  try {
    _db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }), experimentalAutoDetectLongPolling: true });
  } catch { _db = getFirestore(app); }
}
export const auth = _auth;
export const db = _db;
