/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, testConnection } from './lib/firebase';
import { Category, Language, NotificationCampaign, PublicProduct, StoreSettings } from './lib/types';
import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS, DEMO_PRODUCTS } from './lib/seedData';
import {
  fetchCategories,
  fetchSentNotifications,
  fetchStoreSettings,
  subscribePublicProducts,
} from './lib/storeService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Storefront } from './components/Storefront';

const OwnerLogin = lazy(() =>
  import('./components/admin/OwnerLogin').then((m) => ({ default: m.OwnerLogin })),
);
const AdminDashboard = lazy(() =>
  import('./components/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);

export default function App() {
  const resolveRoute = (pathname: string): 'store' | 'admin-login' | 'admin-dashboard' => {
    if (pathname.startsWith('/admin/dashboard')) return 'admin-dashboard';
    if (pathname.startsWith('/admin')) return 'admin-login';
    return 'store';
  };
  const [route, setRoute] = useState<'store' | 'admin-login' | 'admin-dashboard'>(() =>
    resolveRoute(window.location.pathname),
  );
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('ww_lang');
      return saved === 'kn' ? 'kn' : 'en';
    } catch {
      return 'en';
    }
  });
  const [ownerLang, setOwnerLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('ww_owner_lang');
      return saved === 'kn' ? 'kn' : 'en';
    } catch {
      return 'en';
    }
  });

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [announcements, setAnnouncements] = useState<NotificationCampaign[]>([]);
  const [loadingStore, setLoadingStore] = useState(true);
  const [liveSnapshotReady, setLiveSnapshotReady] = useState(false);
  const [isDemoFallback, setIsDemoFallback] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const hadLiveProductsRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 3400);
  }, []);

  const changeLang = (next: Language) => {
    setLang(next);
    localStorage.setItem('ww_lang', next);
    document.documentElement.lang = next;
  };

  const changeOwnerLang = (next: Language) => {
    setOwnerLang(next);
    localStorage.setItem('ww_owner_lang', next);
  };

  const navigate = useCallback((target: 'store' | 'admin-login' | 'admin-dashboard', replace = false) => {
    setRoute(target);
    const nextPath =
      target === 'admin-dashboard' ? '/admin/dashboard' : target === 'admin-login' ? '/admin' : '/';
    if (window.location.pathname !== nextPath) {
      if (replace) {
        window.history.replaceState({}, '', nextPath);
      } else {
        window.history.pushState({}, '', nextPath);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const syncMetaTags = useCallback((s: StoreSettings) => {
    const title = `${s.businessName} – Handpicked Sarees, Kurtis & Ethnic Boutique`;
    const desc =
      s.heroSubtitle ||
      'Discover beautiful sarees, kurtis, and ethnic wear handpicked with love in Janakal, Hosadurga Taluk, Karnataka.';
    document.title = title;
    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };
    setMeta('meta[name="description"]', desc);
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', desc);
  }, []);

  useEffect(() => {
    syncMetaTags(settings);
  }, [settings, syncMetaTags]);

  const loadStoreData = useCallback(async () => {
    try {
      const [s, cats, notifs] = await Promise.all([
        fetchStoreSettings(),
        fetchCategories(false),
        fetchSentNotifications(),
      ]);
      setSettings(s);
      syncMetaTags(s);
      try {
        if (!localStorage.getItem('ww_lang') && (s.defaultLanguage === 'en' || s.defaultLanguage === 'kn')) {
          setLang(s.defaultLanguage);
          document.documentElement.lang = s.defaultLanguage;
        }
      } catch {
        // incognito / storage disabled
      }
      setCategories(cats.length > 0 ? cats : DEFAULT_CATEGORIES);
      setAnnouncements(notifs);
    } catch {
      // keep existing settings/categories if transient fetch fails
    }
  }, [syncMetaTags]);

  useEffect(() => {
    testConnection();
    loadStoreData();
    const unsubProducts = subscribePublicProducts(
      (prods) => {
        const liveOnly = prods.filter((p) => p.status === 'published' && p.availableQty > 0);
        if (liveOnly.length > 0) {
          hadLiveProductsRef.current = true;
          setProducts(liveOnly);
          setIsDemoFallback(false);
          setLiveSnapshotReady(true);
        } else if (hadLiveProductsRef.current || import.meta.env.PROD) {
          // Live store emptied (e.g., last product sold out) — remove immediately!
          setProducts([]);
          setIsDemoFallback(false);
          setLiveSnapshotReady(true);
        } else {
          // Local development preview only when no real products have been added yet
          setProducts(DEMO_PRODUCTS.map(({ purchasePrice: _omit, ...rest }) => rest));
          setIsDemoFallback(true);
          setLiveSnapshotReady(false);
        }
        setLoadingStore(false);
      },
      () => {
        if (!import.meta.env.PROD && !hadLiveProductsRef.current) {
          setProducts(DEMO_PRODUCTS.map(({ purchasePrice: _omit, ...rest }) => rest));
          setIsDemoFallback(true);
        }
        setLiveSnapshotReady(false);
        setLoadingStore(false);
      },
    );
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    const onPop = () => {
      setRoute(resolveRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPop);
    return () => {
      unsubProducts();
      unsubAuth();
      window.removeEventListener('popstate', onPop);
    };
  }, [loadStoreData]);

  // Keep /admin and /admin/dashboard URLs synced with authentication state without ever touching public "/"
  useEffect(() => {
    if (!authReady) return;
    if (route === 'admin-login' && user) {
      navigate('admin-dashboard', true);
    } else if (route === 'admin-dashboard' && !user) {
      navigate('admin-login', true);
    }
  }, [authReady, route, user, navigate]);

  const isAdminRoute = route === 'admin-login' || route === 'admin-dashboard';

  return (
    <ErrorBoundary>
      {isAdminRoute ? (
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#FFFDF7] flex items-center justify-center text-sm text-[#722F37]">
              Loading owner portal...
            </div>
          }
        >
          {!authReady ? (
            <div className="min-h-screen bg-[#FFFDF7] flex items-center justify-center text-sm text-[#722F37]">
              Loading owner portal...
            </div>
          ) : !user ? (
            <OwnerLogin
              businessName={settings.businessName}
              onBack={() => navigate('store')}
              toast={showToast}
            />
          ) : (
            <AdminDashboard
              user={user}
              settings={settings}
              lang={ownerLang}
              onChangeLang={changeOwnerLang}
              onSettingsUpdated={setSettings}
              onStorefrontDataChanged={loadStoreData}
              onViewStorefront={() => navigate('store')}
              onSignedOut={() => navigate('store', true)}
              toast={showToast}
            />
          )}
        </Suspense>
      ) : (
        <Storefront
          settings={settings}
          categories={categories}
          products={products}
          announcements={announcements}
          loading={loadingStore}
          isDemoFallback={isDemoFallback}
          liveSnapshotReady={liveSnapshotReady}
          lang={lang}
          onChangeLang={changeLang}
          onOpenAdmin={() => navigate(user ? 'admin-dashboard' : 'admin-login')}
          toast={showToast}
        />
      )}

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] bg-[#242424] text-[#FFFDF7] text-xs font-medium px-5 py-3 rounded-lg shadow-lg max-w-[90vw] text-center"
        >
          {toastMsg}
        </div>
      )}
    </ErrorBoundary>
  );
}
