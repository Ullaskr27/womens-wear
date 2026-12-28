import React, { useMemo, useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Search,
  Heart,
  Bell,
  Menu,
  X,
  MessageCircle,
  MapPin,
  Clock,
  Instagram,
  Phone,
  SlidersHorizontal,
  Check,
  Shield,
  Home,
  LayoutGrid,
  Sparkles,
  Navigation,
  Share2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  Category,
  Language,
  NotificationCampaign,
  NotificationChannel,
  PublicProduct,
  StoreSettings,
} from '../lib/types';
import { t } from '../lib/i18n';
import { HERO_IMAGE_URL, HERO_SLIDES } from '../lib/seedData';
import { subscribeStockAlerts, trackAnonymousEvent } from '../lib/storeService';
import { ProductCard } from './ProductCard';
import { ProductDetailModal } from './ProductDetailModal';
import { QrCodeCards } from './QrCodeCards';
import { Button, Input, Modal, OfflineBanner, PWAInstallButton, Select, Skeleton } from './ui';
import { formatINR, getTelHref, getWhatsAppBaseUrl } from '../lib/utils';

interface StorefrontProps {
  settings: StoreSettings;
  categories: Category[];
  products: PublicProduct[];
  announcements: NotificationCampaign[];
  loading: boolean;
  isDemoFallback: boolean;
  liveSnapshotReady?: boolean;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  onOpenAdmin: () => void;
  toast: (msg: string) => void;
}

export const Storefront: React.FC<StorefrontProps> = ({
  settings,
  categories,
  products,
  announcements,
  loading,
  isDemoFallback,
  liveSnapshotReady = false,
  lang,
  onChangeLang,
  onOpenAdmin,
  toast,
}) => {
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);

  const [selectedProduct, setSelectedProduct] = useState<PublicProduct | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedColor, setSelectedColor] = useState<string>('all');
  const [selectedSize, setSelectedSize] = useState<string>('all');
  const [selectedFabric, setSelectedFabric] = useState<string>('all');
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<'featured' | 'newest' | 'low' | 'high'>('featured');
  const [onlyNew, setOnlyNew] = useState(false);

  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('ww_wishlist') || '[]');
    } catch {
      return [];
    }
  });
  const [recentIds, setRecentIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('ww_recent') || '[]');
    } catch {
      return [];
    }
  });

  // Alert subscription form state
  const [alertChannel, setAlertChannel] = useState<NotificationChannel>('email');
  const [alertContact, setAlertContact] = useState('');
  const [alertPrefs, setAlertPrefs] = useState<string[]>(['all']);
  const [alertConsent, setAlertConsent] = useState(false);
  const [alertBusy, setAlertBusy] = useState(false);
  const [subscribedId, setSubscribedId] = useState<string | null>(() =>
    localStorage.getItem('ww_alert_sub_id'),
  );

  // Sync deep-link ?product=ID
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pid = params.get('product');
    if (pid && products.length > 0) {
      const match = products.find((p) => p.id === pid || p.sku === pid);
      if (match) setSelectedProduct(match);
    }
  }, [products]);

  // Real-time sync: prune sold-out/removed items from wishlist & close/update open detail modal
  useEffect(() => {
    if (loading || isDemoFallback || !liveSnapshotReady) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const liveIds = new Set(products.map((p) => p.id));

    setWishlistIds((prev) => {
      const pruned = prev.filter((id) => liveIds.has(id));
      if (pruned.length === prev.length) return prev;
      try {
        localStorage.setItem('ww_wishlist', JSON.stringify(pruned));
      } catch {
        // storage unavailable
      }
      return pruned;
    });

    if (selectedProduct) {
      const fresh = products.find((p) => p.id === selectedProduct.id);
      if (!fresh) {
        setSelectedProduct(null);
        toast(
          lang === 'kn'
            ? 'ಈ ಉತ್ಪನ್ನ ಈಗಷ್ಟೇ ಮಾರಾಟವಾಗಿದೆ ಅಥವಾ ಲಭ್ಯವಿಲ್ಲ.'
            : 'This item just sold out or is no longer available.',
        );
      } else if (
        fresh.availableQty !== selectedProduct.availableQty ||
        fresh.sellingPrice !== selectedProduct.sellingPrice ||
        fresh.isBackInStock !== selectedProduct.isBackInStock
      ) {
        setSelectedProduct(fresh);
      }
    }
  }, [products, loading, isDemoFallback, liveSnapshotReady, selectedProduct, lang, toast]);

  // Anonymous visit log once per session (incognito-safe)
  useEffect(() => {
    try {
      if (!sessionStorage.getItem('ww_session_logged')) {
        sessionStorage.setItem('ww_session_logged', '1');
        trackAnonymousEvent('visit');
      }
    } catch {
      trackAnonymousEvent('visit');
    }
  }, []);

  // Debounce product search for smooth Android typing
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(searchQuery), 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Subtle hero carousel rotation
  useEffect(() => {
    const timer = window.setInterval(() => {
      setHeroIndex((i) => (i + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);

  const businessName =
    lang === 'kn' && settings.businessNameKn ? settings.businessNameKn : settings.businessName;
  const heroHeadline =
    lang === 'kn' && settings.heroHeadlineKn
      ? settings.heroHeadlineKn
      : settings.heroHeadline || 'Elegance in Every Thread';
  const heroSubtitle =
    lang === 'kn' && settings.heroSubtitleKn
      ? settings.heroSubtitleKn
      : settings.heroSubtitle || 'Discover beautiful collections, handpicked with love.';

  // Available filter options derived strictly from live products
  const filterOptions = useMemo(() => {
    const colors = new Set<string>();
    const sizes = new Set<string>();
    const fabrics = new Set<string>();
    products.forEach((p) => {
      p.colors?.forEach((c) => colors.add(c));
      p.sizes?.forEach((s) => sizes.add(s));
      if (p.fabric) fabrics.add(p.fabric);
    });
    return {
      colors: Array.from(colors),
      sizes: Array.from(sizes),
      fabrics: Array.from(fabrics),
    };
  }, [products]);

  const priceCeiling = useMemo(() => {
    const highest = products.reduce((m, p) => Math.max(m, p.sellingPrice || 0), 3000);
    return Math.max(5000, Math.ceil(highest / 500) * 500);
  }, [products]);
  const effectiveMaxPrice = maxPrice ?? priceCeiling;

  const filteredProducts = useMemo(() => {
    return products
      .filter((p) => {
        if (onlyNew && !p.isNewArrival) return false;
        if (selectedCategory !== 'all') {
          const matchesGroup = p.categoryGroup === selectedCategory;
          const matchesId = p.categoryId === selectedCategory;
          if (!matchesGroup && !matchesId) return false;
        }
        if (selectedColor !== 'all' && !p.colors?.includes(selectedColor)) return false;
        if (selectedSize !== 'all' && !p.sizes?.includes(selectedSize)) return false;
        if (selectedFabric !== 'all' && p.fabric !== selectedFabric) return false;
        if (p.sellingPrice > effectiveMaxPrice) return false;
        if (debouncedQuery.trim()) {
          const q = debouncedQuery.toLowerCase();
          const hit =
            p.name.toLowerCase().includes(q) ||
            (p.nameKn || '').toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            (p.categoryName || '').toLowerCase().includes(q) ||
            (p.fabric || '').toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'low') return a.sellingPrice - b.sellingPrice;
        if (sortBy === 'high') return b.sellingPrice - a.sellingPrice;
        if (sortBy === 'newest') return Number(b.isNewArrival) - Number(a.isNewArrival);
        return Number(b.isFeatured) - Number(a.isFeatured);
      });
  }, [products, onlyNew, selectedCategory, selectedColor, selectedSize, selectedFabric, effectiveMaxPrice, debouncedQuery, sortBy]);

  const newArrivals = useMemo(() => products.filter((p) => p.isNewArrival).slice(0, 4), [products]);
  const mostViewed = useMemo(
    () =>
      [...products]
        .filter((p) => (p.viewCount || 0) > 0 || (p.whatsappClicks || 0) > 0)
        .sort((a, b) => (b.viewCount || 0) + (b.whatsappClicks || 0) * 2 - ((a.viewCount || 0) + (a.whatsappClicks || 0) * 2))
        .slice(0, 4),
    [products],
  );
  const recentProducts = useMemo(
    () =>
      recentIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is PublicProduct => Boolean(p))
        .slice(0, 4),
    [recentIds, products],
  );
  const wishlistProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds],
  );

  const openProduct = (p: PublicProduct) => {
    setSelectedProduct(p);
    trackAnonymousEvent('productView', p.id);
    const updated = [p.id, ...recentIds.filter((id) => id !== p.id)].slice(0, 8);
    setRecentIds(updated);
    localStorage.setItem('ww_recent', JSON.stringify(updated));
  };

  const toggleWishlist = (p: PublicProduct) => {
    const exists = wishlistIds.includes(p.id);
    const next = exists ? wishlistIds.filter((id) => id !== p.id) : [...wishlistIds, p.id];
    setWishlistIds(next);
    localStorage.setItem('ww_wishlist', JSON.stringify(next));
    if (!exists) {
      trackAnonymousEvent('wishlist', p.id);
      toast(lang === 'kn' ? 'ಇಷ್ಟಪಟ್ಟಿಗೆ ಸೇರಿಸಲಾಗಿದೆ' : 'Added to wishlist');
    }
  };

  const handleShare = async (p: PublicProduct) => {
    const url = `${window.location.origin}/?product=${encodeURIComponent(p.id)}`;
    trackAnonymousEvent('share', p.id);
    if (navigator.share) {
      try {
        await navigator.share({ title: p.name, text: `${p.name} — ${formatINR(p.sellingPrice)}`, url });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast(t(lang, 'copied'));
    } catch {
      toast(url);
    }
  };

  const jumpToCollection = (cat: string, filterNew = false) => {
    setSelectedCategory(cat);
    setOnlyNew(filterNew);
    setMobileMenuOpen(false);
    document.getElementById('collections')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertConsent) {
      toast(lang === 'kn' ? 'ದಯವಿಟ್ಟು ಒಪ್ಪಿಗೆಯನ್ನು ಗುರುತಿಸಿ' : 'Please confirm your consent first.');
      return;
    }
    if (alertChannel === 'email' && !alertContact.includes('@')) {
      toast('Please enter a valid email address.');
      return;
    }
    setAlertBusy(true);
    try {
      const subId = await subscribeStockAlerts({
        channel: alertChannel,
        contactValue: alertContact.trim(),
        preferences: alertPrefs,
        language: lang,
      });
      setSubscribedId(subId);
      localStorage.setItem('ww_alert_sub_id', subId);
      setAlertContact('');
      toast(lang === 'kn' ? 'ನೀವು ಸೂಚನೆಗಳಿಗೆ ನೋಂದಾಯಿಸಿದ್ದೀರಿ' : 'Subscribed to stock alerts.');
    } catch {
      toast('Subscription could not be saved right now. Please try again.');
    } finally {
      setAlertBusy(false);
    }
  };

  const togglePref = (key: string) => {
    setAlertPrefs((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const clearFilters = () => {
    setSelectedCategory('all');
    setSelectedColor('all');
    setSelectedSize('all');
    setSelectedFabric('all');
    setMaxPrice(null);
    setSearchQuery('');
    setOnlyNew(false);
    setSortBy('featured');
  };

  const waBaseUrl = getWhatsAppBaseUrl(settings.whatsappNumber || '919900358149');
  const generalWaUrl = `${waBaseUrl}?text=${encodeURIComponent(`Hello ${settings.businessName}, I would like to see your latest collection.`)}`;
  const mapsUrl = settings.mapsUrl || 'https://maps.app.goo.gl/NdFJgX8qUdAcqDBM9';
  const primaryTel = getTelHref(settings.contactPhone || '9900358149');
  const secondaryTel = getTelHref(settings.secondaryPhone || '8105234810');

  const brandPrimary = settings.primaryColor || '#722F37';
  const brandAccent = settings.accentColor || '#C6A75E';

  const activeSlide = HERO_SLIDES[heroIndex] || HERO_SLIDES[0];
  const slideImg = heroIndex === 0 ? settings.heroImageUrl || HERO_IMAGE_URL : activeSlide.image;
  const slideHeadline =
    heroIndex === 0 ? heroHeadline : lang === 'kn' ? activeSlide.headlineKn : activeSlide.headline;
  const slideSubtitle =
    heroIndex === 0 ? heroSubtitle : lang === 'kn' ? activeSlide.subtitleKn : activeSlide.subtitle;

  return (
    <div
      className={`min-h-screen bg-[#FFFDF7] text-[#242424] pb-20 lg:pb-0 overflow-x-hidden ${lang === 'kn' ? 'lang-kn' : ''}`}
      style={{ '--brand-primary': brandPrimary, '--brand-accent': brandAccent } as React.CSSProperties}
    >
      {/* Slim optional announcement strip (<=36px) */}
      {settings.announcementEnabled && settings.announcementText && !bannerDismissed && (
        <div
          className="text-[#FFFDF7] text-xs px-4 py-2 flex items-center justify-center relative min-h-[34px]"
          style={{ backgroundColor: brandPrimary }}
        >
          <p className="truncate pr-7 text-center">
            {lang === 'kn' && settings.announcementTextKn
              ? settings.announcementTextKn
              : settings.announcementText}
          </p>
          <button
            type="button"
            aria-label="Dismiss announcement"
            onClick={() => setBannerDismissed(true)}
            className="absolute right-3 p-1 text-[#FFFDF7]/75 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Clean Top Bar Contract: Brand wordmark — Nav links — Compact Utility Action */}
      <header className="sticky top-0 z-40 bg-[#FFFDF7]/95 backdrop-blur-md border-b border-[#242424]/8">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-6">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink">
            <button
              type="button"
              className="lg:hidden p-2 -ml-1.5 text-[#242424] cursor-pointer shrink-0"
              aria-label="Open menu"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="w-5 h-5" />
            </button>
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-2 font-serif text-base sm:text-xl lg:text-2xl tracking-tight whitespace-nowrap min-w-0"
              style={{ color: brandPrimary }}
            >
              {settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={businessName}
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover border border-[#C6A75E]/50 shrink-0"
                />
              ) : (
                <span
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-[10px] sm:text-[11px] font-sans font-semibold tracking-wider text-[#FFFDF7] border border-[#C6A75E]/60 shrink-0"
                  style={{ backgroundColor: brandPrimary }}
                >
                  {(settings.logoText || 'WW').slice(0, 3).toUpperCase()}
                </span>
              )}
              <span className="truncate max-w-[130px] sm:max-w-none">{businessName}</span>
            </a>
          </div>

          <nav className="hidden lg:flex items-center gap-7 text-sm text-[#242424]/75">
            <a href="#top" className="hover:text-[#722F37] transition-colors whitespace-nowrap shrink-0">
              {t(lang, 'home')}
            </a>
            <button
              type="button"
              onClick={() => jumpToCollection('all', true)}
              className="hover:text-[#722F37] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t(lang, 'newArrivals')}
            </button>
            <button
              type="button"
              onClick={() => jumpToCollection('sarees')}
              className="hover:text-[#722F37] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t(lang, 'sarees')}
            </button>
            <button
              type="button"
              onClick={() => jumpToCollection('kurtis')}
              className="hover:text-[#722F37] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t(lang, 'kurtis')}
            </button>
            <button
              type="button"
              onClick={() => jumpToCollection('dresses')}
              className="hover:text-[#722F37] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t(lang, 'dresses')}
            </button>
          </nav>

          <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={t(lang, 'search')}
              className="p-2 text-[#242424]/75 hover:text-[#722F37] transition-colors cursor-pointer"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setWishlistOpen(true)}
              aria-label={t(lang, 'wishlist')}
              className="hidden sm:inline-flex relative p-2 text-[#242424]/75 hover:text-[#722F37] transition-colors cursor-pointer"
            >
              <Heart className="w-5 h-5" />
              {wishlistIds.length > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#722F37] text-[#FFFDF7] text-[10px] flex items-center justify-center tabular-nums">
                  {wishlistIds.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setAlertsOpen(true)}
              aria-label={t(lang, 'alerts')}
              className="p-2 text-[#242424]/75 hover:text-[#722F37] transition-colors cursor-pointer"
            >
              <Bell className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => onChangeLang(lang === 'en' ? 'kn' : 'en')}
              className="px-2 py-1.5 text-xs font-medium text-[#722F37] hover:bg-[#F8E8E8] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="Switch language"
            >
              {lang === 'en' ? 'ಕನ್ನಡ' : 'EN'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Image Carousel */}
      <section id="top" className="relative bg-[#242424] text-[#FFFDF7] overflow-hidden">
        <div className="absolute inset-0">
          <img
            key={slideImg}
            src={slideImg}
            alt={slideHeadline}
            fetchPriority={heroIndex === 0 ? 'high' : 'auto'}
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center opacity-85 transition-opacity duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#242424]/90 via-[#242424]/62 to-[#242424]/25" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 lg:py-32">
          <motion.div
            key={heroIndex}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-xl"
          >
            <p className="text-[11px] sm:text-xs tracking-[0.18em] uppercase text-[#E5CFA0] mb-3">
              {settings.tagline || 'Elegance in Every Thread'}
            </p>
            <h1 className="font-serif text-3xl sm:text-5xl lg:text-6xl leading-[1.1] tracking-tight text-[#FFFDF7] mb-4">
              {slideHeadline}
            </h1>
            <p className="text-sm sm:text-lg text-[#FFFDF7]/85 leading-relaxed mb-7 max-w-md font-light">
              {slideSubtitle}
            </p>
            <div className="flex flex-wrap gap-2.5 sm:gap-3">
              <Button variant="gold" size="lg" onClick={() => jumpToCollection('all')} className="min-h-[44px]">
                {t(lang, 'exploreCollection')}
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => jumpToCollection('all', true)}
                className="min-h-[44px] border-[#FFFDF7]/45 text-[#FFFDF7] hover:bg-[#FFFDF7]/10 hover:text-white hover:border-[#FFFDF7]"
              >
                {t(lang, 'viewNewArrivals')}
              </Button>
              <Button
                variant="ghost"
                size="lg"
                onClick={() => document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' })}
                className="min-h-[44px] text-[#FFFDF7] hover:bg-[#FFFDF7]/12 hover:text-white"
              >
                {t(lang, 'contactUs')}
              </Button>
            </div>
          </motion.div>

          {/* Carousel Controls */}
          <div className="mt-8 flex items-center gap-3">
            <button
              type="button"
              aria-label="Previous slide"
              onClick={() => setHeroIndex((i) => (i - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
              className="w-9 h-9 rounded-full border border-white/30 bg-black/20 flex items-center justify-center text-white hover:bg-black/40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2">
              {HERO_SLIDES.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Slide ${i + 1}`}
                  onClick={() => setHeroIndex(i)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    i === heroIndex ? 'w-7 bg-[#C6A75E]' : 'w-2 bg-white/45'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              aria-label="Next slide"
              onClick={() => setHeroIndex((i) => (i + 1) % HERO_SLIDES.length)}
              className="w-9 h-9 rounded-full border border-white/30 bg-black/20 flex items-center justify-center text-white hover:bg-black/40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Main Collection & Filters */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-20">
        {isDemoFallback && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 px-5 bg-[#F8E8E8]/70 rounded-xl border border-[#722F37]/15 text-xs text-[#722F37]">
            <span>
              {t(lang, 'demoLabel')} — {lang === 'kn'
                ? '12 ಮಾದರಿ ಉಡುಪುಗಳನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ. ಮಾಲೀಕರು ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನಲ್ಲಿ ಇವುಗಳನ್ನು ನಿರ್ವಹಿಸಬಹುದು.'
                : 'Displaying 12 curated sample pieces. Owners can load or remove demo products in the dashboard.'}
            </span>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="underline font-medium whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
            >
              {t(lang, 'dashboard')}
            </button>
          </div>
        )}

        {/* Editorial Curated Collections Band */}
        {!loading && products.length > 0 && (
          <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                group: 'sarees',
                title: lang === 'kn' ? 'ರೇಷ್ಮೆ ಮತ್ತು ಹತ್ತಿ ಸೀರೆಗಳು' : 'Silk & Cotton Sarees',
                subtitle: lang === 'kn' ? 'ಪಾರಂಪರಿಕ ಜರಿ ನೇಯ್ಗೆಗಳು' : 'Kanjivaram, Mysore & Handloom weaves',
                img: '/src/assets/images/prod_mysore_silk_saree_1798431131927.jpg',
              },
              {
                group: 'dresses',
                title: lang === 'kn' ? 'ಅನಾರ್ಕಲಿ ಮತ್ತು ಉಡುಪುಗಳು' : 'Anarkali & Dresses',
                subtitle: lang === 'kn' ? 'ಹಬ್ಬದ ಮತ್ತು ಸಮಾರಂಭದ ಉಡುಗೆ' : 'Festive silhouettes & evening elegance',
                img: '/src/assets/images/prod_emerald_anarkali_1798431132949.jpg',
              },
              {
                group: 'kurtis',
                title: lang === 'kn' ? 'ಕುರ್ತಿಗಳು ಮತ್ತು ಚೂಡಿದಾರ್' : 'Kurtis & Churidars',
                subtitle: lang === 'kn' ? 'ಆರಾಮದಾಯಕ ದೈನಂದಿನ ಶೈಲಿ' : 'Breathable cotton & embroidered sets',
                img: '/src/assets/images/prod_pink_cotton_saree_1798431132724.jpg',
              },
            ].map((col) => {
              const count = products.filter((p) => p.categoryGroup === col.group).length;
              return (
                <button
                  key={col.group}
                  type="button"
                  onClick={() => jumpToCollection(col.group)}
                  className="group relative aspect-[4/3] rounded-2xl overflow-hidden text-left cursor-pointer border border-[#242424]/8"
                >
                  <img
                    src={col.img}
                    alt={col.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#242424]/82 via-[#242424]/30 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-6 text-[#FFFDF7]">
                    <p className="text-[11px] tracking-[0.14em] uppercase text-[#E5CFA0] mb-1 tabular-nums">
                      {count} {lang === 'kn' ? 'ಉತ್ಪನ್ನಗಳು' : 'pieces'}
                    </p>
                    <h3 className="font-serif text-2xl leading-snug mb-1">{col.title}</h3>
                    <p className="text-xs text-[#FFFDF7]/80">{col.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </section>
        )}

        {/* New Arrivals Row */}
        {!loading && newArrivals.length > 0 && (
          <section>
            <div className="flex items-end justify-between gap-4 mb-8 pb-4 border-b border-[#242424]/8">
              <div>
                <h2 className="font-serif text-3xl text-[#242424]">{t(lang, 'newArrivals')}</h2>
              </div>
              <button
                type="button"
                onClick={() => jumpToCollection('all', true)}
                className="text-xs font-medium text-[#722F37] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lang === 'kn' ? 'ಎಲ್ಲವನ್ನೂ ನೋಡಿ →' : 'View all →'}
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
              {newArrivals.map((p) => (
                <ProductCard
                  key={`new-${p.id}`}
                  product={p}
                  settings={settings}
                  lang={lang}
                  isWishlisted={wishlistIds.includes(p.id)}
                  onOpen={openProduct}
                  onToggleWishlist={toggleWishlist}
                  onWhatsAppClick={(item) => trackAnonymousEvent('whatsappClick', item.id)}
                  onShare={handleShare}
                />
              ))}
            </div>
          </section>
        )}

        {/* Shop by Category & Full Filterable Catalogue */}
        <section id="collections">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-serif text-3xl text-[#242424] mb-1">
                {t(lang, 'shopByCategory')}
              </h2>
              <p className="text-sm text-[#242424]/60 tabular-nums">
                {filteredProducts.length} {lang === 'kn' ? 'ಲಭ್ಯವಿರುವ ಉಡುಪುಗಳು' : 'available pieces'}
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setFiltersOpen((f) => !f)}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>{lang === 'kn' ? 'ಫಿಲ್ಟರ್' : 'Filters'}</span>
              </Button>
              <Select
                aria-label={t(lang, 'sortBy')}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="w-auto min-h-[38px] py-1.5 text-xs"
              >
                <option value="featured">{t(lang, 'sortFeatured')}</option>
                <option value="newest">{t(lang, 'sortNewest')}</option>
                <option value="low">{t(lang, 'sortPriceLow')}</option>
                <option value="high">{t(lang, 'sortPriceHigh')}</option>
              </Select>
            </div>
          </div>

          {/* Interactive Category Segmented Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-6">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setOnlyNew(false);
              }}
              className={`px-4 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === 'all' && !onlyNew
                  ? 'bg-[#722F37] text-[#FFFDF7]'
                  : 'bg-[#F3ECE2] text-[#242424]/80 hover:bg-[#F8E8E8]'
              }`}
            >
              {t(lang, 'allProducts')}
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setOnlyNew(false);
                }}
                className={`px-4 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-[#722F37] text-[#FFFDF7]'
                    : 'bg-[#F3ECE2] text-[#242424]/80 hover:bg-[#F8E8E8]'
                }`}
              >
                {lang === 'kn' && cat.nameKn ? cat.nameKn : cat.name}
              </button>
            ))}
          </div>

          {/* Collapsible Filter Panel */}
          {filtersOpen && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 p-5 mb-8 rounded-xl bg-white border border-[#242424]/8">
              <div>
                <label className="block text-xs text-[#242424]/60 mb-1.5">{t(lang, 'filterColor')}</label>
                <Select value={selectedColor} onChange={(e) => setSelectedColor(e.target.value)}>
                  <option value="all">{lang === 'kn' ? 'ಎಲ್ಲಾ ಬಣ್ಣಗಳು' : 'All colours'}</option>
                  {filterOptions.colors.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="block text-xs text-[#242424]/60 mb-1.5">{t(lang, 'filterSize')}</label>
                <Select value={selectedSize} onChange={(e) => setSelectedSize(e.target.value)}>
                  <option value="all">{lang === 'kn' ? 'ಎಲ್ಲಾ ಅಳತೆಗಳು' : 'All sizes'}</option>
                  {filterOptions.sizes.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="block text-xs text-[#242424]/60 mb-1.5">{t(lang, 'filterFabric')}</label>
                <Select value={selectedFabric} onChange={(e) => setSelectedFabric(e.target.value)}>
                  <option value="all">{lang === 'kn' ? 'ಎಲ್ಲಾ ಬಟ್ಟೆಗಳು' : 'All fabrics'}</option>
                  {filterOptions.fabrics.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="block text-xs text-[#242424]/60 mb-1.5 tabular-nums">
                  {t(lang, 'filterPrice')}: {lang === 'kn' ? 'ಗರಿಷ್ಠ' : 'up to'} {formatINR(effectiveMaxPrice)}
                </label>
                <input
                  type="range"
                  min={500}
                  max={priceCeiling}
                  step={100}
                  value={effectiveMaxPrice}
                  onChange={(e) => setMaxPrice(Number(e.target.value))}
                  className="w-full accent-[#722F37] mt-3"
                />
              </div>
              <div className="flex items-end">
                <Button variant="ghost" size="sm" onClick={clearFilters} className="w-full">
                  {t(lang, 'clearFilters')}
                </Button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="space-y-3">
                  <Skeleton className="aspect-[3/4] w-full" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-5 w-1/3" />
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="py-16 px-5 text-center bg-white rounded-2xl border border-[#242424]/8 space-y-4">
              <h3 className="font-serif text-2xl text-[#722F37]">
                {lang === 'kn' ? 'ಹೊಸ ಸಂಗ್ರಹ ಶೀಘ್ರದಲ್ಲೇ ಬರುತ್ತಿದೆ' : 'New Collection Arriving Soon'}
              </h3>
              <p className="text-sm text-[#242424]/65 max-w-md mx-auto">
                {lang === 'kn'
                  ? 'ನಮ್ಮ ಇತ್ತೀಚಿನ ಸೀರೆಗಳು, ಕುರ್ತಿಗಳು ಮತ್ತು ಉಡುಪುಗಳನ್ನು ನೋಡಲು WhatsApp ನಲ್ಲಿ ನೇರವಾಗಿ ಸಂದೇಶ ಕಳುಹಿಸಿ.'
                  : 'Our latest sarees, kurtis, and festive dresses are being updated. Chat with us directly on WhatsApp to see what is ready in stock!'}
              </p>
              <a
                href={generalWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B8A47] hover:bg-[#157039] text-white text-sm font-medium px-6 py-3 min-h-[44px] transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t(lang, 'chatWhatsApp')}</span>
              </a>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="py-20 text-center bg-white rounded-2xl border border-[#242424]/8">
              <p className="text-sm text-[#242424]/65 mb-4">{t(lang, 'noProductsFound')}</p>
              <Button variant="outline" size="sm" onClick={clearFilters}>
                {t(lang, 'clearFilters')}
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
              {filteredProducts.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  settings={settings}
                  lang={lang}
                  isWishlisted={wishlistIds.includes(p.id)}
                  onOpen={openProduct}
                  onToggleWishlist={toggleWishlist}
                  onWhatsAppClick={(item) => trackAnonymousEvent('whatsappClick', item.id)}
                  onShare={handleShare}
                />
              ))}
            </div>
          )}
        </section>

        {/* Most Viewed / Trending (strictly real interaction data only) */}
        {mostViewed.length > 0 && (
          <section>
            <h2 className="font-serif text-3xl text-[#242424] mb-8 pb-4 border-b border-[#242424]/8">
              {t(lang, 'mostViewed')}
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
              {mostViewed.map((p) => (
                <ProductCard
                  key={`mv-${p.id}`}
                  product={p}
                  settings={settings}
                  lang={lang}
                  isWishlisted={wishlistIds.includes(p.id)}
                  onOpen={openProduct}
                  onToggleWishlist={toggleWishlist}
                  onWhatsAppClick={(item) => trackAnonymousEvent('whatsappClick', item.id)}
                  onShare={handleShare}
                />
              ))}
            </div>
          </section>
        )}

        {/* Recently Viewed */}
        {recentProducts.length > 0 && (
          <section>
            <h2 className="font-serif text-3xl text-[#242424] mb-8 pb-4 border-b border-[#242424]/8">
              {t(lang, 'recentlyViewed')}
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
              {recentProducts.map((p) => (
                <ProductCard
                  key={`rv-${p.id}`}
                  product={p}
                  settings={settings}
                  lang={lang}
                  isWishlisted={wishlistIds.includes(p.id)}
                  onOpen={openProduct}
                  onToggleWishlist={toggleWishlist}
                  onWhatsAppClick={(item) => trackAnonymousEvent('whatsappClick', item.id)}
                  onShare={handleShare}
                />
              ))}
            </div>
          </section>
        )}

        {/* About Our Business & Stock Alerts Split */}
        <section id="about" className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          <div className="bg-white border border-[#242424]/8 rounded-2xl p-6 sm:p-10 flex flex-col justify-between">
            <div>
              <h2 className="font-serif text-3xl text-[#722F37] mb-4">{t(lang, 'aboutBusiness')}</h2>
              <p className="text-sm sm:text-base text-[#242424]/75 leading-relaxed mb-6">
                {lang === 'kn'
                  ? `${businessName} ಕರ್ನಾಟಕದ ಜನಕಲ್ (ಹೊಸದುರ್ಗ ತಾಲ್ಲೂಕು) ನಲ್ಲಿರುವ ಗೃಹಾಧಾರಿತ ಮಹಿಳೆಯರ ವಸ್ತ್ರ ಸಂಗ್ರಹವಾಗಿದೆ. ಪ್ರತಿಯೊಂದು ಸೀರೆ, ಕುರ್ತಿ ಮತ್ತು ಉಡುಪನ್ನು ಗುಣಮಟ್ಟ, ಆರಾಮ ಮತ್ತು ನ್ಯಾಯಯುತ ಬೆಲೆಗಾಗಿ ಪ್ರೀತಿಯಿಂದ ಆಯ್ಕೆ ಮಾಡಲಾಗಿದೆ.`
                  : `${businessName} is a home-based women's clothing boutique in Janakal, Hosadurga Taluk, Karnataka. Every saree, kurti, and festive dress is personally selected for fabric comfort, timeless drape, and honest pricing.`}
              </p>
              <div className="space-y-3 text-sm text-[#242424]/75">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#C6A75E] mt-0.5 shrink-0" />
                  <span>{lang === 'kn' && settings.locationKn ? settings.locationKn : settings.location}</span>
                </div>
                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[#C6A75E] mt-0.5 shrink-0" />
                  <span>{settings.openingHours || 'Mon – Sun: 10:00 AM – 8:00 PM'}</span>
                </div>
              </div>
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href={generalWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-[#1B8A47] hover:bg-[#157039] text-white text-sm font-medium px-5 py-2.5 min-h-[44px] transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t(lang, 'chatWhatsApp')}</span>
              </a>
              <PWAInstallButton label={t(lang, 'installApp')} />
            </div>
          </div>

          <div className="bg-[#F8E8E8]/55 border border-[#722F37]/12 rounded-2xl p-6 sm:p-10">
            <h2 className="font-serif text-3xl text-[#242424] mb-2">{t(lang, 'stockAlertsTitle')}</h2>
            <p className="text-sm text-[#242424]/70 leading-relaxed mb-6">
              {t(lang, 'stockAlertsSubtitle')}
            </p>

            {subscribedId ? (
              <div className="bg-white border border-[#242424]/8 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-medium text-[#1D6F42]">
                  <Check className="w-4 h-4" />
                  <span>You are subscribed to boutique stock alerts.</span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    localStorage.removeItem('ww_alert_sub_id');
                    setSubscribedId(null);
                    toast(
                      lang === 'kn'
                        ? 'ಈ ಸಾಧನದಲ್ಲಿ ಸೂಚನೆ ಆದ್ಯತೆಯನ್ನು ತೆರವುಗೊಳಿಸಲಾಗಿದೆ.'
                        : 'Stock alert preference cleared on this device.',
                    );
                  }}
                >
                  {t(lang, 'unsubscribe')}
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubscribe} className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {[
                    ['all', 'All New Arrivals'],
                    ['sarees', 'Sarees'],
                    ['kurtis', 'Kurtis'],
                    ['dresses', 'Dresses'],
                    ['restocked', 'Restocks'],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => togglePref(key)}
                      className={`px-3 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer min-h-[36px] ${
                        alertPrefs.includes(key)
                          ? 'bg-[#722F37] text-[#FFFDF7] border-[#722F37]'
                          : 'bg-white text-[#242424]/75 border-[#242424]/15'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Select
                    value={alertChannel}
                    onChange={(e) => setAlertChannel(e.target.value as NotificationChannel)}
                  >
                    <option value="email">Email</option>
                    <option value="whatsapp_opt_in">WhatsApp Opt-in</option>
                    <option value="web_push">Browser Alerts</option>
                  </Select>
                  <div className="sm:col-span-2">
                    <Input
                      type={alertChannel === 'email' ? 'email' : 'text'}
                      placeholder={
                        alertChannel === 'email'
                          ? 'yourname@example.com'
                          : alertChannel === 'whatsapp_opt_in'
                            ? 'WhatsApp number (optional)'
                            : 'Browser nickname (optional)'
                      }
                      value={alertContact}
                      onChange={(e) => setAlertContact(e.target.value)}
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#242424]/75 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alertConsent}
                    onChange={(e) => setAlertConsent(e.target.checked)}
                    className="mt-0.5 accent-[#722F37]"
                  />
                  <span>
                    I consent to receive optional stock and new-arrival alerts from {businessName}. I can unsubscribe anytime.
                  </span>
                </label>

                <Button type="submit" disabled={alertBusy} className="min-h-[44px]">
                  {alertBusy ? 'Saving...' : t(lang, 'subscribe')}
                </Button>
              </form>
            )}
          </div>
        </section>

        {/* Contact Us & Real Scannable QR Codes Section */}
        <section id="contact" className="space-y-8">
          <div className="bg-white border border-[#242424]/10 rounded-2xl p-6 sm:p-10 space-y-6">
            <div>
              <h2 className="font-serif text-3xl text-[#722F37] mb-2">{t(lang, 'contactUs')}</h2>
              <p className="text-sm text-[#242424]/70">
                {lang === 'kn' && settings.locationKn ? settings.locationKn : settings.location}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              <a
                href={primaryTel}
                className="flex items-center gap-3 p-4 rounded-xl bg-[#FAF6EE] border border-[#C6A75E]/25 hover:border-[#722F37]/40 transition-colors min-h-[56px]"
              >
                <Phone className="w-5 h-5 text-[#722F37] shrink-0" />
                <div>
                  <p className="text-[11px] text-[#242424]/55">Call {settings.contactPhone || '9900358149'}</p>
                  <p className="font-semibold tabular-nums text-[#242424]">{settings.contactPhone || '9900358149'}</p>
                </div>
              </a>
              {settings.secondaryPhone && (
                <a
                  href={secondaryTel}
                  className="flex items-center gap-3 p-4 rounded-xl bg-[#FAF6EE] border border-[#C6A75E]/25 hover:border-[#722F37]/40 transition-colors min-h-[56px]"
                >
                  <Phone className="w-5 h-5 text-[#722F37] shrink-0" />
                  <div>
                    <p className="text-[11px] text-[#242424]/55">Call {settings.secondaryPhone}</p>
                    <p className="font-semibold tabular-nums text-[#242424]">{settings.secondaryPhone}</p>
                  </div>
                </a>
              )}
              <a
                href={waBaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackAnonymousEvent('whatsappClick')}
                className="flex items-center gap-3 p-4 rounded-xl bg-[#1B8A47] hover:bg-[#157039] text-white transition-colors min-h-[56px]"
              >
                <MessageCircle className="w-5 h-5 shrink-0" />
                <div>
                  <p className="text-[11px] text-white/80">{t(lang, 'chatWhatsApp')}</p>
                  <p className="font-semibold tabular-nums">{settings.contactPhone || '9900358149'}</p>
                </div>
              </a>
            </div>

            <div className="flex flex-wrap gap-3">
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-[#722F37] hover:bg-[#4A1925] text-[#FFFDF7] text-sm font-medium px-5 py-3 min-h-[44px] transition-colors"
              >
                <Navigation className="w-4 h-4" />
                <span>{t(lang, 'getDirections')}</span>
              </a>
              <Button
                variant="outline"
                size="md"
                className="min-h-[44px]"
                onClick={async () => {
                  if (navigator.share) {
                    try {
                      await navigator.share({
                        title: `${settings.businessName} Location`,
                        text: `${settings.businessName} — ${settings.location}`,
                        url: mapsUrl,
                      });
                      return;
                    } catch {
                      // fallback copy
                    }
                  }
                  await navigator.clipboard.writeText(mapsUrl).catch(() => {});
                  toast(t(lang, 'copied'));
                }}
              >
                <Share2 className="w-4 h-4" />
                <span>{t(lang, 'shareLocation')}</span>
              </Button>
            </div>
          </div>

          <QrCodeCards settings={settings} lang={lang} toast={toast} />
        </section>
      </main>

      {/* Editorial Footer */}
      <footer className="border-t border-[#242424]/10 bg-[#FAF6EE] mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div>
            <p className="font-serif text-2xl text-[#722F37] mb-1">{businessName}</p>
            <p className="text-xs text-[#242424]/60 max-w-md">
              {settings.location} · {settings.openingHours || 'Mon – Sun: 10 AM – 8 PM'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs text-[#242424]/70">
            {settings.instagramUrl && (
              <a
                href={settings.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-[#722F37]"
              >
                <Instagram className="w-4 h-4" />
                <span>Instagram</span>
              </a>
            )}
            <a href={waBaseUrl} target="_blank" rel="noopener noreferrer" className="hover:text-[#722F37]">
              WhatsApp
            </a>
            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              className="hover:text-[#722F37] cursor-pointer"
            >
              {t(lang, 'privacyPolicy')}
            </button>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 hover:text-[#722F37] cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>{t(lang, 'ownerLogin')}</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp Button */}
      <a
        href={generalWaUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp"
        onClick={() => trackAnonymousEvent('whatsappClick')}
        className="fixed right-4 bottom-20 lg:bottom-6 z-40 w-14 h-14 rounded-full bg-[#1B8A47] hover:bg-[#157039] text-white shadow-lg flex items-center justify-center transition-transform hover:scale-105"
      >
        <MessageCircle className="w-7 h-7" />
      </a>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-[#FFFDF7]/98 backdrop-blur-md border-t border-[#242424]/10 grid grid-cols-5 h-16"
      >
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] text-[#722F37] font-medium min-h-[44px] cursor-pointer"
        >
          <Home className="w-5 h-5" />
          <span className="truncate max-w-[64px]">{t(lang, 'home')}</span>
        </button>
        <button
          type="button"
          onClick={() => document.getElementById('collections')?.scrollIntoView({ behavior: 'smooth' })}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] text-[#242424]/70 min-h-[44px] cursor-pointer"
        >
          <LayoutGrid className="w-5 h-5" />
          <span className="truncate max-w-[64px]">{t(lang, 'categories')}</span>
        </button>
        <button
          type="button"
          onClick={() => jumpToCollection('all', true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] text-[#242424]/70 min-h-[44px] cursor-pointer"
        >
          <Sparkles className="w-5 h-5" />
          <span className="truncate max-w-[64px]">{t(lang, 'newArrivals')}</span>
        </button>
        <button
          type="button"
          onClick={() => setWishlistOpen(true)}
          className="relative flex flex-col items-center justify-center gap-0.5 text-[10px] text-[#242424]/70 min-h-[44px] cursor-pointer"
        >
          <Heart className="w-5 h-5" />
          <span className="truncate max-w-[64px]">{t(lang, 'wishlist')}</span>
          {wishlistIds.length > 0 && (
            <span className="absolute top-1.5 right-3.5 w-4 h-4 rounded-full bg-[#722F37] text-white text-[9px] flex items-center justify-center">
              {wishlistIds.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' })}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] text-[#242424]/70 min-h-[44px] cursor-pointer"
        >
          <Phone className="w-5 h-5" />
          <span className="truncate max-w-[64px]">{lang === 'kn' ? 'ಸಂಪರ್ಕ' : 'Contact'}</span>
        </button>
      </nav>

      {/* Privacy Policy Modal */}
      <Modal open={privacyOpen} onClose={() => setPrivacyOpen(false)} title={t(lang, 'privacyPolicy')}>
        <div className="space-y-3 text-xs sm:text-sm text-[#242424]/75 leading-relaxed">
          <p>
            <strong>{businessName}</strong> respects your privacy. You can browse our entire clothing catalogue without registering or sharing personal details.
          </p>
          <p>
            We record anonymous aggregate visit and product-view counts so the boutique owner knows which sarees and kurtis customers love most. Your wishlist and recently viewed items stay only on your device.
          </p>
          <p>
            If you choose to subscribe to stock alerts, your preference is stored only after your explicit consent and you can unsubscribe anytime. WhatsApp enquiries open WhatsApp directly — you always decide whether to send the message.
          </p>
        </div>
      </Modal>

      {/* Mobile Navigation Drawer */}
      <Modal open={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} title={businessName} maxWidth="max-w-sm">
        <div className="flex flex-col gap-1">
          {[
            ['all', t(lang, 'allProducts'), false],
            ['all', t(lang, 'newArrivals'), true],
            ['sarees', t(lang, 'sarees'), false],
            ['kurtis', t(lang, 'kurtis'), false],
            ['dresses', t(lang, 'dresses'), false],
          ].map(([cat, label, isNew]) => (
            <button
              key={String(label)}
              type="button"
              onClick={() => jumpToCollection(String(cat), Boolean(isNew))}
              className="text-left px-3 py-3 rounded-lg text-sm hover:bg-[#F8E8E8] text-[#242424] cursor-pointer"
            >
              {label}
            </button>
          ))}
          <div className="pt-4 mt-2 border-t border-[#242424]/10 flex flex-col gap-2">
            <PWAInstallButton label={t(lang, 'installApp')} className="w-full" />
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAdmin();
              }}
              className="inline-flex items-center justify-center gap-1.5 text-xs text-[#242424]/55 hover:text-[#722F37] py-2 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>{t(lang, 'ownerLogin')}</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Search Modal */}
      <Modal open={searchOpen} onClose={() => setSearchOpen(false)} title={t(lang, 'search')}>
        <div className="space-y-4">
          <Input
            autoFocus
            placeholder="Search sarees, kurtis, Kanjivaram, WW001..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[55vh] overflow-y-auto">
            {filteredProducts.slice(0, 9).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  openProduct(p);
                }}
                className="text-left p-2 rounded-lg hover:bg-[#F8E8E8]/60 cursor-pointer"
              >
                <p className="font-serif text-sm text-[#242424] line-clamp-1">
                  {lang === 'kn' && p.nameKn ? p.nameKn : p.name}
                </p>
                <p className="text-xs text-[#722F37] tabular-nums">{formatINR(p.sellingPrice)}</p>
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* Wishlist Modal */}
      <Modal open={wishlistOpen} onClose={() => setWishlistOpen(false)} title={t(lang, 'wishlist')}>
        {wishlistProducts.length === 0 ? (
          <p className="text-sm text-[#242424]/60 py-8 text-center">
            {lang === 'kn' ? 'ಇನ್ನೂ ಯಾವುದೇ ಉಡುಪುಗಳನ್ನು ಉಳಿಸಲಾಗಿಲ್ಲ.' : 'No saved items yet.'}
          </p>
        ) : (
          <div className="space-y-3">
            {wishlistProducts.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white border border-[#242424]/8"
              >
                <button
                  type="button"
                  onClick={() => {
                    setWishlistOpen(false);
                    openProduct(p);
                  }}
                  className="text-left cursor-pointer"
                >
                  <p className="font-serif text-sm text-[#242424]">
                    {lang === 'kn' && p.nameKn ? p.nameKn : p.name}
                  </p>
                  <p className="text-xs text-[#722F37] tabular-nums">{formatINR(p.sellingPrice)}</p>
                </button>
                <Button variant="ghost" size="sm" onClick={() => toggleWishlist(p)}>
                  {lang === 'kn' ? 'ತೆಗೆದುಹಾಕಿ' : 'Remove'}
                </Button>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Alerts / Bell Drawer */}
      <Modal open={alertsOpen} onClose={() => setAlertsOpen(false)} title={t(lang, 'alerts')}>
        <div className="space-y-3">
          {announcements.length === 0 ? (
            <p className="text-sm text-[#242424]/60 py-4 text-center">
              No recent broadcast alerts yet. Subscribe below to hear about new weaves.
            </p>
          ) : (
            announcements.map((a) => (
              <div key={a.id} className="p-4 rounded-xl bg-white border border-[#242424]/8">
                <p className="font-medium text-sm text-[#722F37]">
                  {lang === 'kn' && a.titleKn ? a.titleKn : a.title}
                </p>
                <p className="text-xs text-[#242424]/70 mt-1">
                  {lang === 'kn' && a.messageKn ? a.messageKn : a.message}
                </p>
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* Product Detail Modal */}
      <ProductDetailModal
        product={selectedProduct}
        related={products.filter(
          (p) => p.id !== selectedProduct?.id && p.categoryGroup === selectedProduct?.categoryGroup,
        )}
        settings={settings}
        lang={lang}
        isWishlisted={selectedProduct ? wishlistIds.includes(selectedProduct.id) : false}
        onClose={() => setSelectedProduct(null)}
        onSelectProduct={openProduct}
        onToggleWishlist={toggleWishlist}
        onWhatsAppClick={(item) => trackAnonymousEvent('whatsappClick', item.id)}
        onShare={handleShare}
      />

      <OfflineBanner text={t(lang, 'offlineNotice')} />
    </div>
  );
};
