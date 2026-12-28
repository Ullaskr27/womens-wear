import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { signOut, User } from 'firebase/auth';
import {
  LayoutDashboard,
  Package,
  PlusCircle,
  Boxes,
  Tags,
  IndianRupee,
  Receipt,
  BarChart3,
  Bell,
  FileSpreadsheet,
  Settings,
  LogOut,
  Menu,
  X,
  ExternalLink,
  RefreshCw,
  Trash2,
  Edit3,
  Copy,
  CheckCircle2,
  RotateCcw,
  QrCode,
  EyeOff,
  Eye,
  PackageX,
  Zap,
} from 'lucide-react';
import { doc, getDoc, getDocFromServer, runTransaction, serverTimestamp } from 'firebase/firestore';
import { auth, db, BOOTSTRAPPED_OWNER_EMAILS } from '../../lib/firebase';
import {
  Category,
  DailyAnalytics,
  Expense,
  ExpenseCategory,
  InventoryHistory,
  InventoryRecord,
  Language,
  NotificationAudience,
  NotificationCampaign,
  NotificationSubscriber,
  OwnerSection,
  PrivateProductCost,
  PublicProduct,
  Reservation,
  Sale,
  SaleChannel,
  StoreSettings,
} from '../../lib/types';
import { t } from '../../lib/i18n';
import {
  adjustInventoryTx,
  clearDemoCatalogue,
  createNotificationCampaign,
  createReservation,
  deleteCategory,
  deleteExpense,
  deleteNotificationCampaign,
  deleteProductRecord,
  deleteReservation,
  deleteSubscriber,
  fetchAdminOperationsData,
  fetchAllAdminProducts,
  fetchCategories,
  generateNextSku,
  markNotificationSent,
  markProductSoldTx,
  reverseSaleTx,
  saveCategory,
  saveExpense,
  saveProductRecord,
  saveStoreSettings,
  seedDemoCatalogue,
  toggleProductVisibilityTx,
  toggleSubscriberActive,
  updateReservationStatus,
} from '../../lib/storeService';
import {
  downloadCSV,
  downloadPDFReport,
  formatINR,
  formatISTDateTime,
  getISTDateKey,
} from '../../lib/utils';
import { DEFAULT_CATEGORIES } from '../../lib/seedData';
import { Button, Input, Modal, Select, Textarea } from '../ui';
import { ProductForm } from './ProductForm';
import { AdminCharts } from './AdminAnalyticsPanel';
import { QrCodeCards } from '../QrCodeCards';

interface AdminDashboardProps {
  user: User;
  settings: StoreSettings;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  onSettingsUpdated: (s: StoreSettings) => void;
  onStorefrontDataChanged: () => void;
  onViewStorefront: () => void;
  onSignedOut: () => void;
  toast: (msg: string) => void;
}

type DateFilter = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'year' | 'all' | 'custom';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  settings,
  lang,
  onChangeLang,
  onSettingsUpdated,
  onStorefrontDataChanged,
  onViewStorefront,
  onSignedOut,
  toast,
}) => {
  const [section, setSection] = useState<OwnerSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState<DateFilter>('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  // Database state
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [costs, setCosts] = useState<Record<string, PrivateProductCost>>({});
  const [inventoryMap, setInventoryMap] = useState<Record<string, InventoryRecord>>({});
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [sales, setSales] = useState<Sale[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [history, setHistory] = useState<InventoryHistory[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [analytics, setAnalytics] = useState<DailyAnalytics[]>([]);
  const [subscribers, setSubscribers] = useState<NotificationSubscriber[]>([]);
  const [notifications, setNotifications] = useState<NotificationCampaign[]>([]);
  const [integrations, setIntegrations] = useState<Record<string, boolean>>({});

  // Action modal state
  const [editingProduct, setEditingProduct] = useState<PublicProduct | null>(null);
  const [sellTarget, setSellTarget] = useState<PublicProduct | null>(null);
  const [sellQty, setSellQty] = useState('1');
  const [sellChannel, setSellChannel] = useState<SaleChannel>('whatsapp');
  const [sellCustomer, setSellCustomer] = useState('');
  const [sellPriceOverride, setSellPriceOverride] = useState('');

  const [adjustTarget, setAdjustTarget] = useState<{ product: PublicProduct; action: 'restock' | 'damage' | 'return' | 'bulk_update' } | null>(null);
  const [adjustQty, setAdjustQty] = useState('1');
  const [adjustPrice, setAdjustPrice] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  const [adjustNotify, setAdjustNotify] = useState(false);

  const [quickSaleTarget, setQuickSaleTarget] = useState<PublicProduct | null>(null);
  const [undoSaleTarget, setUndoSaleTarget] = useState<Sale | null>(null);

  const [reserveTarget, setReserveTarget] = useState<PublicProduct | null>(null);
  const [reserveQty, setReserveQty] = useState('1');
  const [reserveName, setReserveName] = useState('');
  const [reserveHours, setReserveHours] = useState('24');

  const [deleteTarget, setDeleteTarget] = useState<PublicProduct | null>(null);
  const [prodSearch, setProdSearch] = useState('');
  const [prodTab, setProdTab] = useState<'all' | 'available' | 'low' | 'sold_out' | 'hidden' | 'sales'>('all');
  const [invTab, setInvTab] = useState<'all' | 'low' | 'out' | 'reservations' | 'history'>('all');

  // Forms for categories / expenses / manual sales / notifications / settings
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catNameKn, setCatNameKn] = useState('');
  const [catGroup, setCatGroup] = useState<Category['group']>('sarees');
  const [expTitle, setExpTitle] = useState('');
  const [expCat, setExpCat] = useState<ExpenseCategory>('packaging');
  const [expAmount, setExpAmount] = useState('');
  const [expNote, setExpNote] = useState('');

  const [manualProductId, setManualProductId] = useState('');
  const [manualQty, setManualQty] = useState('1');
  const [manualPrice, setManualPrice] = useState('');
  const [manualChannel, setManualChannel] = useState<SaleChannel>('whatsapp');
  const [manualCustomer, setManualCustomer] = useState('');

  const [notifTitle, setNotifTitle] = useState('');
  const [notifTitleKn, setNotifTitleKn] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifAudience, setNotifAudience] = useState<NotificationAudience>('all');
  const [notifSchedule, setNotifSchedule] = useState('');
  const [settingsDraft, setSettingsDraft] = useState<StoreSettings>(settings);
  const [busy, setBusy] = useState(false);

  const [ownerDocAllowed, setOwnerDocAllowed] = useState<boolean | null>(null);
  const isBootstrappedOwner =
    user.emailVerified && BOOTSTRAPPED_OWNER_EMAILS.includes(user.email?.toLowerCase() ?? '');
  const isAuthorizedOwner = isBootstrappedOwner || (user.emailVerified && ownerDocAllowed === true);

  useEffect(() => {
    if (isBootstrappedOwner) {
      setOwnerDocAllowed(true);
      return;
    }
    if (!user.emailVerified) {
      setOwnerDocAllowed(false);
      return;
    }
    let active = true;
    getDoc(doc(db, 'owners', user.uid))
      .then((snap) => {
        if (active) setOwnerDocAllowed(snap.exists());
      })
      .catch(() => {
        if (active) setOwnerDocAllowed(false);
      });
    return () => {
      active = false;
    };
  }, [isBootstrappedOwner, user.emailVerified, user.uid]);

  useEffect(() => {
    setSettingsDraft(settings);
  }, [settings]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [prodData, opsData, cats] = await Promise.all([
        fetchAllAdminProducts(),
        fetchAdminOperationsData(),
        fetchCategories(true),
      ]);
      setProducts(prodData.products);
      setCosts(prodData.costs);
      setInventoryMap(prodData.inventory);
      setCategories(cats.length > 0 ? cats : DEFAULT_CATEGORIES);
      setSales(opsData.sales);
      setExpenses(opsData.expenses);
      setHistory(opsData.history);
      setReservations(opsData.reservations);
      setAnalytics(opsData.analytics);
      setSubscribers(opsData.subscribers);
      setNotifications(opsData.notifications);
    } catch (err) {
      console.error(err);
      toast('Could not load dashboard data. Verify owner permissions.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (!isAuthorizedOwner) return;
    loadAll();
    fetch('/api/integrations/status')
      .then((r) => r.json())
      .then((data) => setIntegrations(data))
      .catch(() => {});
  }, [isAuthorizedOwner, loadAll]);

  // Date window helper
  const todayKey = getISTDateKey();
  const inDateWindow = useCallback(
    (dateKey: string) => {
      if (dateFilter === 'all') return true;
      const now = new Date();
      if (dateFilter === 'today') return dateKey === todayKey;
      if (dateFilter === 'yesterday') {
        const y = new Date(now.getTime() - 86400000);
        return dateKey === getISTDateKey(y);
      }
      if (dateFilter === '7d') {
        const d = new Date(now.getTime() - 7 * 86400000);
        return dateKey >= getISTDateKey(d);
      }
      if (dateFilter === '30d') {
        const d = new Date(now.getTime() - 30 * 86400000);
        return dateKey >= getISTDateKey(d);
      }
      if (dateFilter === 'month') return dateKey.slice(0, 7) === todayKey.slice(0, 7);
      if (dateFilter === 'year') return dateKey.slice(0, 4) === todayKey.slice(0, 4);
      if (dateFilter === 'custom') {
        if (customFrom && dateKey < customFrom) return false;
        if (customTo && dateKey > customTo) return false;
        return true;
      }
      return true;
    },
    [dateFilter, todayKey, customFrom, customTo],
  );

  const countMatchingSubscribers = useCallback(
    (audience: NotificationAudience | Category['group']) => {
      const target = audience === 'other' ? 'all' : audience;
      return subscribers.filter((s) => {
        if (!s.active) return false;
        if (target === 'all') return true;
        return s.preferences.includes('all') || s.preferences.includes(target);
      }).length;
    },
    [subscribers],
  );

  // Real calculated KPIs
  const kpis = useMemo(() => {
    const completedSales = sales.filter((s) => s.status === 'completed');
    const activeSales = completedSales.filter((s) => inDateWindow(s.dateKey));
    const filteredExpenses = expenses.filter((e) => inDateWindow(e.dateKey));
    const filteredAnalytics = analytics.filter((a) => inDateWindow(a.dateKey));
    const todayAnalytics = analytics.find((a) => a.dateKey === todayKey);

    const sevenDaysAgo = getISTDateKey(new Date(Date.now() - 7 * 86400000));
    const monthPrefix = todayKey.slice(0, 7);
    const weeklySalesRevenue = completedSales
      .filter((s) => s.dateKey >= sevenDaysAgo)
      .reduce((acc, s) => acc + s.revenue, 0);
    const monthlySalesRevenue = completedSales
      .filter((s) => s.dateKey.slice(0, 7) === monthPrefix)
      .reduce((acc, s) => acc + s.revenue, 0);

    const revenue = activeSales.reduce((acc, s) => acc + s.revenue, 0);
    const grossProfit = activeSales.reduce((acc, s) => acc + s.grossProfit, 0);
    const totalExpenses = filteredExpenses.reduce((acc, e) => acc + e.amount, 0);
    const netProfit = grossProfit - totalExpenses;
    const unitsSold = activeSales.reduce((acc, s) => acc + s.quantity, 0);
    const soldToday = completedSales
      .filter((s) => s.dateKey === todayKey)
      .reduce((acc, s) => acc + s.quantity, 0);

    const totalStockQty = products.reduce((acc, p) => acc + (p.availableQty || 0), 0);
    const availableProducts = products.filter((p) => p.status === 'published' && p.availableQty > 0);
    const availableCount = availableProducts.length;
    const lowStockProducts = products.filter((p) => {
      const th = p.lowStockThreshold ?? settings.lowStockThreshold ?? 2;
      return p.availableQty > 0 && p.availableQty <= th;
    });
    const outOfStockProducts = products.filter((p) => p.availableQty === 0 || p.status === 'out_of_stock');
    const hiddenProducts = products.filter((p) => p.status === 'archived' || p.status === 'draft');

    const totalVisitors = filteredAnalytics.reduce((acc, a) => acc + (a.visitors || 0), 0);
    const returningVisitors = filteredAnalytics.reduce((acc, a) => acc + (a.returningVisitors || 0), 0);
    const whatsappClicks = filteredAnalytics.reduce((acc, a) => acc + (a.whatsappClicks || 0), 0);
    const instagramReferrals = filteredAnalytics.reduce((acc, a) => acc + (a.instagramReferrals || 0), 0);
    const whatsappReferrals = filteredAnalytics.reduce((acc, a) => acc + (a.whatsappReferrals || 0), 0);

    const mostViewedList = [...products]
      .filter((p) => (p.viewCount || 0) > 0 || (p.whatsappClicks || 0) > 0)
      .sort((a, b) => (b.viewCount || 0) + (b.whatsappClicks || 0) * 2 - ((a.viewCount || 0) + (a.whatsappClicks || 0) * 2))
      .slice(0, 6);

    const bestSellingMap = new Map<string, { name: string; sku: string; qty: number; revenue: number; profit: number }>();
    completedSales.forEach((s) => {
      const prev = bestSellingMap.get(s.productId) || {
        name: s.productName,
        sku: s.sku,
        qty: 0,
        revenue: 0,
        profit: 0,
      };
      prev.qty += s.quantity;
      prev.revenue += s.revenue;
      prev.profit += s.grossProfit;
      bestSellingMap.set(s.productId, prev);
    });
    const bestSellingList = Array.from(bestSellingMap.entries())
      .map(([id, data]) => ({ id, ...data }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 6);

    return {
      todayVisitors: todayAnalytics?.visitors || 0,
      totalVisitors,
      returningVisitors,
      totalProducts: products.length,
      availableProducts,
      availableCount,
      totalStockQty,
      soldToday,
      unitsSold,
      weeklySalesRevenue,
      monthlySalesRevenue,
      revenue,
      grossProfit,
      totalExpenses,
      netProfit,
      lowStockProducts,
      outOfStockProducts,
      hiddenProducts,
      subscribersCount: subscribers.filter((s) => s.active).length,
      whatsappClicks,
      instagramReferrals,
      whatsappReferrals,
      mostViewedList,
      bestSellingList,
    };
  }, [sales, expenses, analytics, products, subscribers, settings.lowStockThreshold, todayKey, inDateWindow]);

  const salesByProductId = useMemo(() => {
    const map = new Map<string, Sale[]>();
    sales.forEach((s) => {
      const arr = map.get(s.productId) || [];
      arr.push(s);
      map.set(s.productId, arr);
    });
    return map;
  }, [sales]);

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return products
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.categoryName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.sku.localeCompare(b.sku));
  }, [products, prodSearch]);

  const tabFilteredProducts = useMemo(() => {
    return filteredProducts.filter((p) => {
      if (prodTab === 'available') return p.status === 'published' && p.availableQty > 0;
      if (prodTab === 'low') {
        const th = p.lowStockThreshold ?? settings.lowStockThreshold ?? 2;
        return p.availableQty > 0 && p.availableQty <= th;
      }
      if (prodTab === 'sold_out') return p.availableQty === 0 || p.status === 'out_of_stock';
      if (prodTab === 'hidden') return p.status === 'archived' || p.status === 'draft';
      return true;
    });
  }, [filteredProducts, prodTab, settings.lowStockThreshold]);

  const handleSeedDemo = async () => {
    setBusy(true);
    try {
      await seedDemoCatalogue(user.uid);
      toast('12 demo products, categories, and settings loaded into Firestore.');
      await loadAll();
      onStorefrontDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Seed failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearDemo = async () => {
    setBusy(true);
    try {
      const removed = await clearDemoCatalogue();
      toast(`Removed ${removed} demo product(s).`);
      await loadAll();
      onStorefrontDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not remove demo products.');
    } finally {
      setBusy(false);
    }
  };

  const submitSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellTarget || busy) return;
    const qty = Math.round(Number(sellQty));
    if (!Number.isFinite(qty) || qty < 1 || qty > sellTarget.availableQty) {
      toast(`Please enter a quantity between 1 and ${sellTarget.availableQty}.`);
      return;
    }
    const willSellOut = sellTarget.availableQty - qty === 0;
    setBusy(true);
    try {
      const sale = await markProductSoldTx({
        productId: sellTarget.id,
        quantity: qty,
        sellingPriceOverride: sellPriceOverride ? Number(sellPriceOverride) : undefined,
        channel: sellChannel,
        customerLabel: sellCustomer.trim(),
      });
      toast(
        willSellOut
          ? `Sold out! Removed from storefront. Profit: ${formatINR(sale.grossProfit)}`
          : `Sale recorded: ${formatINR(sale.revenue)} (Profit ${formatINR(sale.grossProfit)})`,
      );
      setSellTarget(null);
      setSellCustomer('');
      await loadAll();
      onStorefrontDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not record sale.');
    } finally {
      setBusy(false);
    }
  };

  const confirmQuickSale = async () => {
    if (!quickSaleTarget || busy) return;
    setBusy(true);
    try {
      const sale = await markProductSoldTx({
        productId: quickSaleTarget.id,
        quantity: 1,
        channel: 'whatsapp',
      });
      toast(`Marked sold & removed from storefront! Profit: ${formatINR(sale.grossProfit)}`);
      setQuickSaleTarget(null);
      await loadAll();
      onStorefrontDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not mark item as sold.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleVisibility = async (p: PublicProduct) => {
    if (busy) return;
    const isCurrentlyVisible = p.status === 'published';
    setBusy(true);
    try {
      await toggleProductVisibilityTx(p.id, isCurrentlyVisible);
      toast(
        isCurrentlyVisible
          ? 'Product hidden from customer website.'
          : p.availableQty > 0
            ? 'Product is now visible to customers.'
            : 'Restock quantity above 0 to show on storefront.',
      );
      await loadAll();
      onStorefrontDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update visibility.');
    } finally {
      setBusy(false);
    }
  };

  const confirmUndoSale = async () => {
    if (!undoSaleTarget || busy) return;
    setBusy(true);
    try {
      await reverseSaleTx(undoSaleTarget, 'cancelled');
      toast('Sale undone. Stock restored and revenue updated.');
      setUndoSaleTarget(null);
      await loadAll();
      onStorefrontDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not undo sale.');
    } finally {
      setBusy(false);
    }
  };

  const submitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget || busy) return;
    setBusy(true);
    try {
      const parsedPrice = adjustTarget.action === 'restock' && adjustPrice.trim() ? Number(adjustPrice) : undefined;
      await adjustInventoryTx({
        productId: adjustTarget.product.id,
        action: adjustTarget.action,
        quantity: Number(adjustQty),
        newSellingPrice: parsedPrice && parsedPrice > 0 ? parsedPrice : undefined,
        note: adjustNote.trim(),
        notifySubscribers: adjustNotify,
        recipientEstimate: countMatchingSubscribers('restocked'),
      });
      toast(
        adjustTarget.action === 'restock'
          ? 'Product restocked & published as Back in Stock!'
          : 'Inventory updated transactionally.',
      );
      setAdjustTarget(null);
      setAdjustPrice('');
      setAdjustNote('');
      setAdjustNotify(false);
      await loadAll();
      onStorefrontDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update inventory.');
    } finally {
      setBusy(false);
    }
  };

  const submitReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reserveTarget || !reserveName.trim()) return;
    setBusy(true);
    try {
      await createReservation({
        product: reserveTarget,
        quantity: Number(reserveQty),
        customerLabel: reserveName.trim(),
        hoursValid: Number(reserveHours || 24),
      });
      toast('Product reserved.');
      setReserveTarget(null);
      setReserveName('');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not reserve product.');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteProductRecord(deleteTarget.id);
      toast('Product permanently removed.');
      setDeleteTarget(null);
      await loadAll();
      onStorefrontDataChanged();
    } catch {
      toast('Delete failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async (p: PublicProduct) => {
    setBusy(true);
    try {
      const nextSku = generateNextSku(products);
      await saveProductRecord({
        sku: nextSku,
        name: `${p.name} (Copy)`,
        nameKn: p.nameKn,
        categoryId: p.categoryId,
        categoryName: p.categoryName || 'Other Collections',
        categoryGroup: p.categoryGroup,
        description: p.description,
        descriptionKn: p.descriptionKn,
        fabric: p.fabric,
        purchasePrice: costs[p.id]?.purchasePrice || 0,
        sellingPrice: p.sellingPrice,
        originalPrice: p.originalPrice,
        availableQty: p.availableQty,
        lowStockThreshold: p.lowStockThreshold ?? settings.lowStockThreshold,
        colors: p.colors,
        sizes: p.sizes,
        images: p.images,
        swatchPalette: p.swatchPalette,
        weavePattern: p.weavePattern,
        isNewArrival: true,
        isFeatured: false,
        status: 'draft',
      });
      toast(`Duplicated as ${nextSku} (Draft).`);
      await loadAll();
    } catch {
      toast('Could not duplicate product.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setBusy(true);
    try {
      await saveCategory({
        id: editingCategoryId || undefined,
        name: catName.trim(),
        nameKn: catNameKn.trim(),
        group: catGroup,
      });
      setEditingCategoryId(null);
      setCatName('');
      setCatNameKn('');
      toast(editingCategoryId ? 'Category updated.' : 'Category saved.');
      await loadAll();
      onStorefrontDataChanged();
    } catch {
      toast('Could not save category.');
    } finally {
      setBusy(false);
    }
  };

  const handleManualSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualProductId) return;
    setBusy(true);
    try {
      const sale = await markProductSoldTx({
        productId: manualProductId,
        quantity: Number(manualQty),
        sellingPriceOverride: manualPrice ? Number(manualPrice) : undefined,
        channel: manualChannel,
        customerLabel: manualCustomer.trim(),
      });
      toast(`Sale recorded: ${formatINR(sale.revenue)} (Profit ${formatINR(sale.grossProfit)})`);
      setManualQty('1');
      setManualPrice('');
      setManualCustomer('');
      await loadAll();
      onStorefrontDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not record manual sale.');
    } finally {
      setBusy(false);
    }
  };

  const handleConvertReservation = async (r: Reservation) => {
    setBusy(true);
    try {
      const sale = await markProductSoldTx({
        productId: r.productId,
        quantity: r.quantity,
        channel: 'whatsapp',
        customerLabel: r.customerLabel,
        note: `Converted from reservation ${r.id}`,
      });
      await updateReservationStatus(r.id, 'converted');
      toast(`Reservation converted to sale: ${formatINR(sale.revenue)}`);
      await loadAll();
      onStorefrontDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not convert reservation.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim() || !expAmount) return;
    setBusy(true);
    try {
      await saveExpense({ title: expTitle.trim(), category: expCat, amount: Number(expAmount), note: expNote.trim() });
      setExpTitle('');
      setExpAmount('');
      setExpNote('');
      toast('Expense logged.');
      await loadAll();
    } catch {
      toast('Could not log expense.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifMessage.trim()) return;
    setBusy(true);
    try {
      const status = notifSchedule ? 'scheduled' : 'sent';
      const audienceCount = countMatchingSubscribers(notifAudience);
      await createNotificationCampaign({
        title: notifTitle.trim(),
        titleKn: notifTitleKn.trim(),
        message: notifMessage.trim(),
        audience: notifAudience,
        status,
        scheduledFor: notifSchedule,
        recipientEstimate: audienceCount,
      });
      const res = await fetch('/api/notifications/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: notifTitle.trim(),
          message: notifMessage.trim(),
          audience: notifAudience,
          channel: 'web_push',
        }),
      });
      const data = await res.json();
      toast(data.message || 'Notification saved.');
      setNotifTitle('');
      setNotifTitleKn('');
      setNotifMessage('');
      setNotifSchedule('');
      await loadAll();
      onStorefrontDataChanged();
    } catch {
      toast('Could not create notification.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveStoreSettings(settingsDraft);
      onSettingsUpdated(settingsDraft);
      onStorefrontDataChanged();
      toast('Store settings saved.');
    } catch {
      toast('Could not save settings.');
    } finally {
      setBusy(false);
    }
  };

  const exportSalesCSV = () => {
    downloadCSV(
      `womens-wear-sales-${todayKey}.csv`,
      ['Date', 'SKU', 'Product', 'Qty', 'Channel', 'Purchase Cost', 'Selling Price', 'Revenue', 'Cost Total', 'Gross Profit', 'Status'],
      sales.map((s) => [
        s.dateKey, s.sku, s.productName, s.quantity, s.channel || 'whatsapp',
        s.purchasePriceAtSale, s.sellingPriceAtSale, s.revenue, s.cost, s.grossProfit, s.status,
      ]),
    );
  };

  const exportSalesPDF = () => {
    downloadPDFReport(
      `womens-wear-sales-${todayKey}.pdf`,
      `${settings.businessName} — Sales Report`,
      `Generated ${formatISTDateTime(new Date())} (Asia/Kolkata)`,
      ['Date', 'SKU', 'Product', 'Qty', 'Revenue', 'Profit', 'Status'],
      sales.slice(0, 60).map((s) => [
        s.dateKey, s.sku, s.productName.slice(0, 18), s.quantity,
        formatINR(s.revenue), formatINR(s.grossProfit), s.status,
      ]),
      [
        `Total Revenue (${dateFilter}): ${formatINR(kpis.revenue)}`,
        `Gross Profit: ${formatINR(kpis.grossProfit)} · Expenses: ${formatINR(kpis.totalExpenses)} · Net Profit: ${formatINR(kpis.netProfit)}`,
      ],
    );
  };

  const exportInventoryCSV = () => {
    downloadCSV(
      `womens-wear-inventory-${todayKey}.csv`,
      ['SKU', 'Product', 'Category', 'Available Qty', 'Selling Price', 'Purchase Cost', 'Sold Total', 'Status'],
      products.map((p) => [
        p.sku, p.name, p.categoryName || '', p.availableQty,
        p.sellingPrice, costs[p.id]?.purchasePrice ?? 0, inventoryMap[p.id]?.soldTotalQty ?? 0, p.status,
      ]),
    );
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } finally {
      onSignedOut();
    }
  };

  if (ownerDocAllowed === null && !isBootstrappedOwner) {
    return (
      <div className="min-h-screen bg-[#FFFDF7] flex items-center justify-center p-6 text-sm text-[#722F37]">
        Verifying owner access...
      </div>
    );
  }

  if (!isAuthorizedOwner) {
    return (
      <div className="min-h-screen bg-[#FFFDF7] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#242424]/10 rounded-2xl p-8 text-center space-y-4">
          <h1 className="font-serif text-2xl text-[#722F37]">Access Restricted</h1>
          <p className="text-sm text-[#242424]/70">
            Signed in as <strong>{user.email}</strong>, which is not authorized as an owner.
          </p>
          <div className="flex gap-3 justify-center">
            <Button variant="outline" onClick={onViewStorefront}>Back to Store</Button>
            <Button onClick={handleSignOut}>Sign Out</Button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: { id: OwnerSection; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: t(lang, 'overview'), icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'products', label: t(lang, 'products'), icon: <Package className="w-4 h-4" /> },
    { id: 'sold-out', label: t(lang, 'soldOutProducts'), icon: <PackageX className="w-4 h-4" />, badge: kpis.outOfStockProducts.length },
    { id: 'add-product', label: t(lang, 'addProduct'), icon: <PlusCircle className="w-4 h-4" /> },
    { id: 'inventory', label: t(lang, 'inventory'), icon: <Boxes className="w-4 h-4" /> },
    { id: 'categories', label: t(lang, 'categories'), icon: <Tags className="w-4 h-4" /> },
    { id: 'sales', label: t(lang, 'sales'), icon: <IndianRupee className="w-4 h-4" /> },
    { id: 'expenses', label: t(lang, 'expenses'), icon: <Receipt className="w-4 h-4" /> },
    { id: 'analytics', label: t(lang, 'customers'), icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'notifications', label: t(lang, 'notifications'), icon: <Bell className="w-4 h-4" /> },
    { id: 'qrcodes', label: t(lang, 'qrCodes'), icon: <QrCode className="w-4 h-4" /> },
    { id: 'reports', label: t(lang, 'reports'), icon: <FileSpreadsheet className="w-4 h-4" /> },
    { id: 'settings', label: t(lang, 'settings'), icon: <Settings className="w-4 h-4" /> },
  ];

  const openSection = (id: OwnerSection) => {
    setSection(id);
    if (id !== 'add-product') setEditingProduct(null);
    setSidebarOpen(false);
  };

  return (
    <div className={`min-h-screen bg-[#F7F4EE] text-[#242424] flex pb-20 lg:pb-0 ${lang === 'kn' ? 'lang-kn' : ''}`}>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-white border-r border-[#242424]/8 sticky top-0 h-screen">
        <div className="px-6 py-5 border-b border-[#242424]/8">
          <p className="font-serif text-xl text-[#722F37] truncate">{settings.businessName}</p>
          <p className="text-[11px] text-[#242424]/50 mt-0.5">{t(lang, 'dashboard')}</p>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openSection(item.id)}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-sm transition-colors cursor-pointer ${
                section === item.id
                  ? 'bg-[#722F37] text-[#FFFDF7] font-medium'
                  : 'text-[#242424]/75 hover:bg-[#F8E8E8]/70 hover:text-[#722F37]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span
                  className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums shrink-0 ${
                    section === item.id ? 'bg-white/20 text-white' : 'bg-[#9E2A2B]/12 text-[#9E2A2B]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t border-[#242424]/8 space-y-1.5">
          <button
            type="button"
            onClick={onViewStorefront}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs text-[#242424]/70 hover:bg-[#F8E8E8]/60 cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" />
            <span>{t(lang, 'viewStorefront')}</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs text-[#9E2A2B] hover:bg-[#9E2A2B]/8 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t(lang, 'signOut')}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white border-b border-[#242424]/8 px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-1.5 text-[#242424] cursor-pointer shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-serif text-lg sm:text-xl text-[#242424] truncate">
              {navItems.find((i) => i.id === section)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onChangeLang(lang === 'en' ? 'kn' : 'en')}
              className="px-2 py-1.5 text-xs font-medium text-[#722F37] hover:bg-[#F8E8E8] rounded-md cursor-pointer"
            >
              {lang === 'en' ? 'ಕನ್ನಡ' : 'EN'}
            </button>
            <Button variant="outline" size="sm" onClick={loadAll} aria-label="Refresh">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Button size="sm" onClick={() => openSection('add-product')} aria-label={t(lang, 'addProduct')}>
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">{t(lang, 'addProduct')}</span>
            </Button>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {section === 'overview' && <OwnerAccess key={user.uid} user={user} />}
          {/* OVERVIEW */}
          {section === 'overview' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 bg-white p-1 rounded-lg border border-[#242424]/8">
                  {(
                    [
                      ['today', 'Today'],
                      ['yesterday', 'Yesterday'],
                      ['7d', '7 Days'],
                      ['30d', '30 Days'],
                      ['month', 'This Month'],
                      ['year', 'Year'],
                      ['all', 'All'],
                      ['custom', 'Custom'],
                    ] as [DateFilter, string][]
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setDateFilter(k)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        dateFilter === k ? 'bg-[#722F37] text-white' : 'text-[#242424]/70 hover:bg-[#F8E8E8]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {dateFilter === 'custom' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="w-auto min-h-[36px] text-xs" aria-label="From date" />
                    <span className="text-xs text-[#242424]/50">to</span>
                    <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="w-auto min-h-[36px] text-xs" aria-label="To date" />
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {products.length === 0 && (
                    <Button size="sm" variant="gold" onClick={handleSeedDemo} disabled={busy}>
                      {t(lang, 'loadDemoData')}
                    </Button>
                  )}
                  {products.some((p) => p.isDemo) && (
                    <Button size="sm" variant="outline" onClick={handleClearDemo} disabled={busy}>
                      {t(lang, 'clearDemoData')}
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
                {[
                  [t(lang, 'todayVisitors'), kpis.todayVisitors],
                  [t(lang, 'totalVisitors'), kpis.totalVisitors],
                  [t(lang, 'totalProducts'), kpis.totalProducts],
                  [t(lang, 'availableStock'), `${kpis.totalStockQty} pcs`],
                  ['Sold Today', `${kpis.soldToday} pcs`],
                  ['Weekly Sales (7d)', formatINR(kpis.weeklySalesRevenue)],
                  ['Monthly Sales', formatINR(kpis.monthlySalesRevenue)],
                  [t(lang, 'revenue'), formatINR(kpis.revenue)],
                  [t(lang, 'grossProfit'), formatINR(kpis.grossProfit)],
                  [t(lang, 'netProfit'), formatINR(kpis.netProfit)],
                  [t(lang, 'lowStockAlerts'), kpis.lowStockProducts.length],
                  [t(lang, 'outOfStock'), kpis.outOfStockProducts.length],
                  [t(lang, 'whatsappClicks'), kpis.whatsappClicks],
                  [t(lang, 'subscribers'), kpis.subscribersCount],
                ].map(([label, val]) => (
                  <div key={String(label)} className="bg-white border border-[#242424]/8 rounded-xl p-4 sm:p-5">
                    <p className="text-xs text-[#242424]/55 mb-1.5">{label}</p>
                    <p className="font-serif text-2xl text-[#242424] tabular-nums">{val}</p>
                  </div>
                ))}
              </div>

              <AdminCharts analytics={analytics} sales={sales} expenses={expenses} products={products} />
            </>
          )}

          {/* PRODUCTS LIST */}
          {section === 'products' && (
            <div className="space-y-4">
              {/* Filter Tabs with Live Counts */}
              <div className="flex items-center gap-1.5 overflow-x-auto bg-white p-1.5 rounded-xl border border-[#242424]/8">
                {(
                  [
                    ['all', `${t(lang, 'allProducts')} (${products.length})`],
                    ['available', `${t(lang, 'availableProductsTab')} (${kpis.availableCount})`],
                    ['low', `${t(lang, 'lowStock')} (${kpis.lowStockProducts.length})`],
                    ['sold_out', `${t(lang, 'outOfStock')} (${kpis.outOfStockProducts.length})`],
                    ['hidden', `${t(lang, 'hiddenProducts')} (${kpis.hiddenProducts.length})`],
                    ['sales', `${t(lang, 'salesHistory')} (${sales.length})`],
                  ] as [typeof prodTab, string][]
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setProdTab(k)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 min-h-[38px] transition-colors cursor-pointer ${
                      prodTab === k
                        ? 'bg-[#722F37] text-[#FFFDF7]'
                        : 'text-[#242424]/70 hover:bg-[#F8E8E8]/70'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {prodTab !== 'sales' && (
                <div className="flex flex-col sm:flex-row gap-3 justify-between">
                  <Input
                    placeholder="Search by product name, SKU, or category..."
                    value={prodSearch}
                    onChange={(e) => setProdSearch(e.target.value)}
                    className="max-w-md"
                  />
                  {products.length === 0 && (
                    <Button variant="gold" onClick={handleSeedDemo} disabled={busy}>
                      {t(lang, 'loadDemoData')}
                    </Button>
                  )}
                </div>
              )}

              {prodTab === 'sales' ? (
                <div className="space-y-3">
                  <div className="md:hidden space-y-3">
                    {sales.length === 0 ? (
                      <div className="bg-white border border-[#242424]/10 rounded-xl p-8 text-center text-xs text-[#242424]/55">
                        No sales recorded yet.
                      </div>
                    ) : (
                      sales.map((s) => (
                        <div key={`ms-${s.id}`} className="bg-white border border-[#242424]/10 rounded-xl p-4 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-medium text-sm text-[#242424]">{s.productName}</p>
                              <p className="text-[11px] text-[#242424]/55 tabular-nums">{s.dateKey} · {s.sku} · Qty {s.quantity}</p>
                            </div>
                            <span className={`text-[11px] font-medium capitalize px-2 py-0.5 rounded-full ${s.status === 'completed' ? 'bg-[#1D6F42]/12 text-[#1D6F42]' : 'bg-[#242424]/8 text-[#242424]/60'}`}>
                              {s.status}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs tabular-nums pt-1">
                            <span>Sale: <strong>{formatINR(s.revenue)}</strong></span>
                            <span className="text-[#1D6F42] font-semibold">Profit: {formatINR(s.grossProfit)}</span>
                          </div>
                          {s.status === 'completed' && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="w-full min-h-[40px]"
                              disabled={busy}
                              onClick={() => setUndoSaleTarget(s)}
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>{t(lang, 'undoSale')}</span>
                            </Button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                  <div className="hidden md:block bg-white border border-[#242424]/10 rounded-xl overflow-x-auto">
                    <table className="w-full text-xs text-left min-w-[700px]">
                      <thead className="bg-[#FAF6EE] border-b border-[#242424]/8 text-[#242424]/60">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Product</th>
                          <th className="px-4 py-3 text-right">Qty</th>
                          <th className="px-4 py-3 text-right">Revenue</th>
                          <th className="px-4 py-3 text-right">Profit</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#242424]/6">
                        {sales.map((s) => (
                          <tr key={s.id}>
                            <td className="px-4 py-3 tabular-nums">{s.dateKey}</td>
                            <td className="px-4 py-3 font-medium">{s.productName} <span className="text-[#242424]/45 font-normal">({s.sku})</span></td>
                            <td className="px-4 py-3 text-right tabular-nums">{s.quantity}</td>
                            <td className="px-4 py-3 text-right tabular-nums font-medium">{formatINR(s.revenue)}</td>
                            <td className="px-4 py-3 text-right tabular-nums font-semibold text-[#1D6F42]">{formatINR(s.grossProfit)}</td>
                            <td className="px-4 py-3 capitalize">{s.status}</td>
                            <td className="px-4 py-3 text-right">
                              {s.status === 'completed' && (
                                <Button variant="ghost" size="sm" disabled={busy} onClick={() => setUndoSaleTarget(s)}>
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>{t(lang, 'undoSale')}</span>
                                </Button>
                              )}
                            </td>
                          </tr>
                        ))}
                        {sales.length === 0 && (
                          <tr><td colSpan={7} className="px-4 py-10 text-center text-[#242424]/55">No sales recorded yet.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <>
                  {/* Mobile-First Touch Cards (320px–767px) */}
                  <div className="md:hidden space-y-3">
                    {tabFilteredProducts.map((p) => {
                      const cost = costs[p.id]?.purchasePrice ?? 0;
                      const isLow = p.availableQty > 0 && p.availableQty <= (p.lowStockThreshold ?? settings.lowStockThreshold);
                      const isVisible = p.status === 'published';
                      const isSoldOut = p.availableQty === 0 || p.status === 'out_of_stock';
                      return (
                        <div key={`m-${p.id}`} className="bg-white border border-[#242424]/10 rounded-xl p-4 space-y-3">
                          <div className="flex items-start gap-3">
                            <div className="w-16 h-20 rounded-lg bg-[#F5EFE6] overflow-hidden shrink-0">
                              {p.images?.[0] ? (
                                <img src={p.images[0]} alt={p.name} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[10px] text-[#242424]/40">{p.sku}</div>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-[11px] text-[#242424]/55 tabular-nums truncate">{p.sku} · {p.categoryName}</p>
                                <span className={`text-sm font-bold tabular-nums shrink-0 ${isSoldOut ? 'text-[#9E2A2B]' : isLow ? 'text-[#9A5B13]' : 'text-[#1D6F42]'}`}>
                                  {p.availableQty} pcs
                                </span>
                              </div>
                              <p className="font-serif text-base text-[#242424] leading-snug line-clamp-2">{p.name}</p>
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs mt-1 tabular-nums">
                                <span className="font-semibold text-[#722F37]">Sell: {formatINR(p.sellingPrice)}</span>
                                <span className="text-[#242424]/55">Cost: {formatINR(cost)}</span>
                                <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                                  isSoldOut ? 'bg-[#9E2A2B]/12 text-[#9E2A2B]' :
                                  !isVisible ? 'bg-[#242424]/10 text-[#242424]/70' :
                                  p.isBackInStock ? 'bg-[#1D6F42]/12 text-[#1D6F42]' :
                                  isLow ? 'bg-[#C6A75E]/20 text-[#7A5612]' :
                                  'bg-[#1D6F42]/10 text-[#1D6F42]'
                                }`}>
                                  {isSoldOut ? t(lang, 'outOfStock') : !isVisible ? t(lang, 'hiddenProducts') : p.isBackInStock ? t(lang, 'backInStock') : isLow ? t(lang, 'lowStock') : t(lang, 'inStock')}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Primary Large Touch Action Buttons */}
                          <div className="grid grid-cols-2 gap-2">
                            {p.availableQty === 1 && (
                              <Button
                                size="sm"
                                className="min-h-[44px] bg-[#9E2A2B] hover:bg-[#7D2021] text-white col-span-2"
                                disabled={busy}
                                onClick={() => setQuickSaleTarget(p)}
                              >
                                <Zap className="w-4 h-4" />
                                <span>{t(lang, 'sold')} (1 pc left)</span>
                              </Button>
                            )}
                            {p.availableQty > 0 && (
                              <Button
                                size="sm"
                                className="min-h-[44px]"
                                disabled={busy}
                                onClick={() => {
                                  setSellTarget(p);
                                  setSellQty('1');
                                  setSellPriceOverride(String(p.sellingPrice));
                                  setSellCustomer('');
                                }}
                              >
                                {t(lang, 'markAsSold')}
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="secondary"
                              className={`min-h-[44px] ${p.availableQty === 0 ? 'col-span-2' : ''}`}
                              disabled={busy}
                              onClick={() => {
                                setAdjustTarget({ product: p, action: 'restock' });
                                setAdjustQty('1');
                                setAdjustPrice(String(p.sellingPrice));
                                setAdjustNotify(true);
                              }}
                            >
                              {t(lang, 'restock')}
                            </Button>
                          </div>

                          {/* Secondary Action Row: Edit, Hide/Show, Copy, Delete */}
                          <div className="grid grid-cols-4 gap-1 pt-2 border-t border-[#242424]/8">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProduct(p);
                                setSection('add-product');
                              }}
                              className="flex flex-col items-center justify-center gap-0.5 py-2 rounded-lg text-[11px] text-[#242424]/80 hover:bg-[#FAF6EE] min-h-[44px] cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                              <span>{t(lang, 'edit')}</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleToggleVisibility(p)}
                              className="flex flex-col items-center justify-center gap-0.5 py-2 rounded-lg text-[11px] text-[#242424]/80 hover:bg-[#FAF6EE] min-h-[44px] cursor-pointer"
                            >
                              {isVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4 text-[#1D6F42]" />}
                              <span className="truncate max-w-full">{isVisible ? t(lang, 'hideProduct') : t(lang, 'showProduct')}</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDuplicate(p)}
                              className="flex flex-col items-center justify-center gap-0.5 py-2 rounded-lg text-[11px] text-[#242424]/80 hover:bg-[#FAF6EE] min-h-[44px] cursor-pointer"
                            >
                              <Copy className="w-4 h-4" />
                              <span>Copy</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setDeleteTarget(p)}
                              className="flex flex-col items-center justify-center gap-0.5 py-2 rounded-lg text-[11px] text-[#9E2A2B] hover:bg-[#9E2A2B]/8 min-h-[44px] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                              <span>{t(lang, 'delete')}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {tabFilteredProducts.length === 0 && (
                      <div className="bg-white border border-[#242424]/10 rounded-xl p-8 text-center text-xs text-[#242424]/55">
                        No products in this filter yet.
                      </div>
                    )}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block bg-white border border-[#242424]/10 rounded-xl overflow-x-auto">
                    <table className="w-full text-sm text-left min-w-[900px]">
                      <thead className="bg-[#FAF6EE] border-b border-[#242424]/8 text-xs text-[#242424]/60">
                        <tr>
                          <th className="px-4 py-3 font-medium">SKU</th>
                          <th className="px-4 py-3 font-medium">Product</th>
                          <th className="px-4 py-3 font-medium text-right">Cost</th>
                          <th className="px-4 py-3 font-medium text-right">Price</th>
                          <th className="px-4 py-3 font-medium text-right">Stock</th>
                          <th className="px-4 py-3 font-medium">Status</th>
                          <th className="px-4 py-3 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#242424]/6">
                        {tabFilteredProducts.map((p) => {
                          const cost = costs[p.id]?.purchasePrice ?? 0;
                          const isLow = p.availableQty > 0 && p.availableQty <= (p.lowStockThreshold ?? settings.lowStockThreshold);
                          const isVisible = p.status === 'published';
                          const isSoldOut = p.availableQty === 0 || p.status === 'out_of_stock';
                          return (
                            <tr key={p.id} className="hover:bg-[#FAF6EE]/60">
                              <td className="px-4 py-3 tabular-nums text-xs text-[#242424]/65">{p.sku}</td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-12 rounded bg-[#F5EFE6] overflow-hidden shrink-0">
                                    {p.images?.[0] && (
                                      <img src={p.images[0]} alt={p.name} loading="lazy" className="w-full h-full object-cover" />
                                    )}
                                  </div>
                                  <div>
                                    <p className="font-medium text-[#242424]">{p.name}</p>
                                    <p className="text-xs text-[#242424]/50">{p.categoryName}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right tabular-nums text-[#242424]/65">{formatINR(cost)}</td>
                              <td className="px-4 py-3 text-right tabular-nums font-medium">{formatINR(p.sellingPrice)}</td>
                              <td className={`px-4 py-3 text-right tabular-nums font-semibold ${isSoldOut ? 'text-[#9E2A2B]' : isLow ? 'text-[#9A5B13]' : 'text-[#1D6F42]'}`}>
                                {p.availableQty}
                              </td>
                              <td className="px-4 py-3">
                                <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap ${
                                  isSoldOut ? 'bg-[#9E2A2B]/12 text-[#9E2A2B]' :
                                  !isVisible ? 'bg-[#242424]/10 text-[#242424]/70' :
                                  p.isBackInStock ? 'bg-[#1D6F42]/12 text-[#1D6F42]' :
                                  isLow ? 'bg-[#C6A75E]/20 text-[#7A5612]' :
                                  'bg-[#1D6F42]/10 text-[#1D6F42]'
                                }`}>
                                  {isSoldOut ? t(lang, 'outOfStock') : !isVisible ? t(lang, 'hiddenProducts') : p.isBackInStock ? t(lang, 'backInStock') : isLow ? t(lang, 'lowStock') : t(lang, 'inStock')}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center justify-end gap-1.5">
                                  {p.availableQty === 1 && (
                                    <Button
                                      size="sm"
                                      className="bg-[#9E2A2B] hover:bg-[#7D2021] text-white"
                                      disabled={busy}
                                      onClick={() => setQuickSaleTarget(p)}
                                    >
                                      <Zap className="w-3.5 h-3.5" />
                                      <span>{t(lang, 'sold')}</span>
                                    </Button>
                                  )}
                                  {p.availableQty > 0 && (
                                    <Button
                                      size="sm"
                                      disabled={busy}
                                      onClick={() => {
                                        setSellTarget(p);
                                        setSellQty('1');
                                        setSellPriceOverride(String(p.sellingPrice));
                                        setSellCustomer('');
                                      }}
                                    >
                                      {t(lang, 'markAsSold')}
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    disabled={busy}
                                    onClick={() => {
                                      setAdjustTarget({ product: p, action: 'restock' });
                                      setAdjustQty('1');
                                      setAdjustPrice(String(p.sellingPrice));
                                      setAdjustNotify(true);
                                    }}
                                  >
                                    {t(lang, 'restock')}
                                  </Button>
                                  <button
                                    type="button"
                                    aria-label={isVisible ? t(lang, 'hideProduct') : t(lang, 'showProduct')}
                                    title={isVisible ? t(lang, 'hideProduct') : t(lang, 'showProduct')}
                                    disabled={busy}
                                    onClick={() => handleToggleVisibility(p)}
                                    className="p-2 text-[#242424]/65 hover:text-[#722F37] cursor-pointer"
                                  >
                                    {isVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4 text-[#1D6F42]" />}
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Edit"
                                    title="Edit Product"
                                    onClick={() => {
                                      setEditingProduct(p);
                                      setSection('add-product');
                                    }}
                                    className="p-2 text-[#242424]/65 hover:text-[#722F37] cursor-pointer"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Duplicate"
                                    title="Duplicate Product"
                                    onClick={() => handleDuplicate(p)}
                                    className="p-2 text-[#242424]/65 hover:text-[#722F37] cursor-pointer"
                                  >
                                    <Copy className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Delete"
                                    title="Delete Product"
                                    onClick={() => setDeleteTarget(p)}
                                    className="p-2 text-[#9E2A2B]/75 hover:text-[#9E2A2B] cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        {tabFilteredProducts.length === 0 && (
                          <tr>
                            <td colSpan={7} className="px-4 py-12 text-center text-xs text-[#242424]/55">
                              No products found in this view.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* DEDICATED SOLD OUT PRODUCTS SECTION */}
          {section === 'sold-out' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div className="bg-white border border-[#242424]/8 rounded-xl p-4">
                  <p className="text-xs text-[#242424]/55 mb-1">{t(lang, 'soldOutProducts')}</p>
                  <p className="font-serif text-2xl text-[#9E2A2B] tabular-nums">{kpis.outOfStockProducts.length}</p>
                </div>
                <div className="bg-white border border-[#242424]/8 rounded-xl p-4">
                  <p className="text-xs text-[#242424]/55 mb-1">Total Units Sold (All Time)</p>
                  <p className="font-serif text-2xl text-[#242424] tabular-nums">
                    {sales.filter((s) => s.status === 'completed').reduce((acc, s) => acc + s.quantity, 0)} pcs
                  </p>
                </div>
                <div className="bg-white border border-[#242424]/8 rounded-xl p-4 col-span-2 sm:col-span-1">
                  <p className="text-xs text-[#242424]/55 mb-1">Sold-Out Profit Earned</p>
                  <p className="font-serif text-2xl text-[#1D6F42] tabular-nums">
                    {formatINR(
                      kpis.outOfStockProducts.reduce((sum, p) => {
                        const prodSales = (salesByProductId.get(p.id) || []).filter((s) => s.status === 'completed');
                        return sum + prodSales.reduce((acc, s) => acc + s.grossProfit, 0);
                      }, 0),
                    )}
                  </p>
                </div>
              </div>

              {kpis.outOfStockProducts.length === 0 ? (
                <div className="bg-white border border-[#242424]/10 rounded-2xl p-10 text-center space-y-2">
                  <PackageX className="w-8 h-8 text-[#242424]/30 mx-auto" />
                  <p className="font-serif text-lg text-[#242424]">No Sold Out Products</p>
                  <p className="text-xs text-[#242424]/55">
                    When any item reaches 0 stock after a sale, it automatically disappears from the customer website and moves here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {kpis.outOfStockProducts.map((p) => {
                    const itemSales = salesByProductId.get(p.id) || [];
                    const completedItemSales = itemSales.filter((s) => s.status === 'completed');
                    const totalQtySold = completedItemSales.reduce((acc, s) => acc + s.quantity, 0);
                    const totalProfit = completedItemSales.reduce((acc, s) => acc + s.grossProfit, 0);
                    const lastSale = completedItemSales[0];
                    return (
                      <div key={`so-${p.id}`} className="bg-white border border-[#242424]/10 rounded-2xl p-4 sm:p-5 space-y-4">
                        <div className="flex items-start gap-3.5">
                          <div className="w-20 h-24 rounded-xl bg-[#F5EFE6] overflow-hidden shrink-0">
                            {p.images?.[0] ? (
                              <img src={p.images[0]} alt={p.name} loading="lazy" className="w-full h-full object-cover opacity-85" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[10px] text-[#242424]/40">{p.sku}</div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-[#242424]/55 tabular-nums">{p.sku}</span>
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#9E2A2B]/12 text-[#9E2A2B]">
                                {t(lang, 'outOfStock')}
                              </span>
                            </div>
                            <p className="font-serif text-lg text-[#242424] leading-snug">{p.name}</p>
                            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums">
                              <span>Price: <strong>{formatINR(p.sellingPrice)}</strong></span>
                              <span>Sold: <strong>{totalQtySold} pcs</strong></span>
                              <span className="text-[#1D6F42] font-semibold">Profit: {formatINR(totalProfit)}</span>
                            </div>
                            {lastSale && (
                              <p className="text-[11px] text-[#242424]/55">
                                Last sold: {formatISTDateTime(lastSale.createdAt as never)}
                              </p>
                            )}
                          </div>
                        </div>

                        {p.images && p.images.length > 1 && (
                          <div className="flex gap-2 overflow-x-auto pb-1">
                            {p.images.slice(0, 4).map((img, i) => (
                              <img key={i} src={img} alt={`${p.name} ${i + 1}`} className="w-12 h-14 rounded-md object-cover border border-[#242424]/10 shrink-0" />
                            ))}
                          </div>
                        )}

                        {itemSales.length > 0 && (
                          <div className="bg-[#FAF6EE] rounded-xl p-3 space-y-2">
                            <p className="text-[11px] font-medium text-[#242424]/65 uppercase tracking-wide">{t(lang, 'salesHistory')}</p>
                            <div className="space-y-1.5 max-h-36 overflow-y-auto">
                              {itemSales.slice(0, 5).map((s) => (
                                <div key={s.id} className="flex items-center justify-between gap-2 text-xs">
                                  <div className="min-w-0 truncate tabular-nums">
                                    <span>{s.dateKey} · Qty {s.quantity} · {formatINR(s.revenue)}</span>
                                    {s.status !== 'completed' && (
                                      <span className="ml-1.5 text-[#242424]/45 capitalize">({s.status})</span>
                                    )}
                                  </div>
                                  {s.status === 'completed' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => setUndoSaleTarget(s)}
                                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#722F37] hover:underline shrink-0 cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>{t(lang, 'undoSale')}</span>
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2.5">
                          <Button
                            size="sm"
                            className="min-h-[44px]"
                            disabled={busy}
                            onClick={() => {
                              setAdjustTarget({ product: p, action: 'restock' });
                              setAdjustQty('2');
                              setAdjustPrice(String(p.sellingPrice));
                              setAdjustNotify(true);
                            }}
                          >
                            {t(lang, 'restock')}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="min-h-[44px] border-[#9E2A2B]/30 text-[#9E2A2B] hover:bg-[#9E2A2B]/8"
                            disabled={busy}
                            onClick={() => setDeleteTarget(p)}
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>{t(lang, 'deletePermanently')}</span>
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ADD / EDIT PRODUCT */}
          {section === 'add-product' && (
            <ProductForm
              categories={categories}
              existingProducts={products}
              initialProduct={editingProduct}
              initialPurchasePrice={editingProduct ? costs[editingProduct.id]?.purchasePrice : 0}
              lang={lang}
              defaultLowStock={settings.lowStockThreshold}
              getSubscriberCount={countMatchingSubscribers}
              onSaved={async () => {
                setEditingProduct(null);
                setSection('products');
                await loadAll();
                onStorefrontDataChanged();
              }}
              onCancel={editingProduct ? () => { setEditingProduct(null); setSection('products'); } : undefined}
              toast={toast}
            />
          )}

          {/* SMART INVENTORY */}
          {section === 'inventory' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5 bg-white p-1 rounded-lg border border-[#242424]/8 w-fit">
                {(
                  [
                    ['all', `All (${products.length})`],
                    ['low', `Low Stock (${kpis.lowStockProducts.length})`],
                    ['out', `Out of Stock (${kpis.outOfStockProducts.length})`],
                    ['reservations', `Reservations (${reservations.length})`],
                    ['history', `Stock History (${history.length})`],
                  ] as [typeof invTab, string][]
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setInvTab(k)}
                    className={`px-3.5 py-2 rounded-md text-xs font-medium cursor-pointer ${
                      invTab === k ? 'bg-[#722F37] text-white' : 'text-[#242424]/70 hover:bg-[#F8E8E8]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {invTab === 'history' ? (
                <div className="bg-white border border-[#242424]/10 rounded-xl overflow-x-auto">
                  <table className="w-full text-xs text-left min-w-[640px]">
                    <thead className="bg-[#FAF6EE] border-b border-[#242424]/8 text-[#242424]/60">
                      <tr>
                        <th className="px-4 py-3">Time (IST)</th>
                        <th className="px-4 py-3">Product</th>
                        <th className="px-4 py-3">Action</th>
                        <th className="px-4 py-3 text-right">Change</th>
                        <th className="px-4 py-3 text-right">Stock</th>
                        <th className="px-4 py-3">Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#242424]/6">
                      {history.map((h) => (
                        <tr key={h.id}>
                          <td className="px-4 py-3 tabular-nums text-[#242424]/60">{formatISTDateTime(h.createdAt as never)}</td>
                          <td className="px-4 py-3 font-medium">{h.productName || h.sku}</td>
                          <td className="px-4 py-3 capitalize">{h.action.replace('_', ' ')}</td>
                          <td className={`px-4 py-3 text-right tabular-nums font-medium ${h.delta >= 0 ? 'text-[#1D6F42]' : 'text-[#9E2A2B]'}`}>
                            {h.delta >= 0 ? `+${h.delta}` : h.delta}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">{h.previousQty} → {h.newQty}</td>
                          <td className="px-4 py-3 text-[#242424]/60">{h.note || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : invTab === 'reservations' ? (
                <div className="bg-white border border-[#242424]/10 rounded-xl divide-y divide-[#242424]/6">
                  {reservations.length === 0 ? (
                    <p className="p-8 text-center text-xs text-[#242424]/55">No active reservations.</p>
                  ) : (
                    reservations.map((r) => (
                      <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
                        <div>
                          <p className="font-medium">{r.productName || r.productId}</p>
                          <p className="text-xs text-[#242424]/60">
                            {r.customerLabel} · Qty {r.quantity} · Expires {formatISTDateTime(r.expiresAt as never)}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs capitalize font-medium text-[#722F37] mr-1">{r.status}</span>
                          {r.status === 'active' && (
                            <>
                              <Button size="sm" disabled={busy} onClick={() => handleConvertReservation(r)}>
                                Convert to Sale
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={async () => {
                                  await updateReservationStatus(r.id, 'released');
                                  toast('Reservation released.');
                                  await loadAll();
                                }}
                              >
                                Release
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                onClick={async () => {
                                  await updateReservationStatus(r.id, 'expired');
                                  toast('Marked expired.');
                                  await loadAll();
                                }}
                              >
                                Expire
                              </Button>
                            </>
                          )}
                          <button
                            type="button"
                            aria-label="Delete reservation"
                            onClick={async () => {
                              await deleteReservation(r.id);
                              toast('Reservation removed.');
                              await loadAll();
                            }}
                            className="p-1.5 text-[#9E2A2B]/70 hover:text-[#9E2A2B] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {(invTab === 'low'
                    ? kpis.lowStockProducts
                    : invTab === 'out'
                      ? kpis.outOfStockProducts
                      : products
                  ).map((p) => (
                    <div key={p.id} className="bg-white border border-[#242424]/10 rounded-xl p-5 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] text-[#242424]/50 tabular-nums">{p.sku} · {p.categoryName}</p>
                            <p className="font-serif text-lg text-[#242424]">{p.name}</p>
                          </div>
                          <span className={`font-serif text-2xl tabular-nums ${p.availableQty === 0 ? 'text-[#9E2A2B]' : p.availableQty <= (p.lowStockThreshold ?? settings.lowStockThreshold) ? 'text-[#9A5B13]' : 'text-[#1D6F42]'}`}>
                            {p.availableQty}
                          </span>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          size="sm"
                          disabled={p.availableQty === 0}
                          onClick={() => {
                            setSellTarget(p);
                            setSellQty('1');
                            setSellPriceOverride(String(p.sellingPrice));
                          }}
                        >
                          {t(lang, 'markAsSold')}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setAdjustTarget({ product: p, action: 'restock' });
                            setAdjustQty('2');
                          }}
                        >
                          {t(lang, 'restock')}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setAdjustTarget({ product: p, action: 'damage' });
                            setAdjustQty('1');
                          }}
                        >
                          {t(lang, 'recordDamage')}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setReserveTarget(p);
                            setReserveQty('1');
                          }}
                        >
                          {t(lang, 'reserve')}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="col-span-2"
                          onClick={() => {
                            setAdjustTarget({ product: p, action: 'bulk_update' });
                            setAdjustQty(String(p.availableQty));
                          }}
                        >
                          Set Exact Stock Count
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* CATEGORIES */}
          {section === 'categories' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form onSubmit={handleSaveCategory} className="bg-white border border-[#242424]/10 rounded-xl p-5 space-y-4 h-fit">
                <h2 className="font-serif text-xl">{editingCategoryId ? 'Edit Category' : 'Add Category'}</h2>
                <Input placeholder="Name (English)" required value={catName} onChange={(e) => setCatName(e.target.value)} />
                <Input placeholder="Name (Kannada)" value={catNameKn} onChange={(e) => setCatNameKn(e.target.value)} />
                <Select value={catGroup} onChange={(e) => setCatGroup(e.target.value as Category['group'])}>
                  <option value="sarees">Sarees</option>
                  <option value="kurtis">Kurtis</option>
                  <option value="dresses">Dresses</option>
                  <option value="other">Other</option>
                </Select>
                <div className="flex gap-2">
                  <Button type="submit" disabled={busy} className="flex-1">
                    {editingCategoryId ? 'Update Category' : 'Save Category'}
                  </Button>
                  {editingCategoryId && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setEditingCategoryId(null);
                        setCatName('');
                        setCatNameKn('');
                        setCatGroup('sarees');
                      }}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
              <div className="lg:col-span-2 bg-white border border-[#242424]/10 rounded-xl divide-y divide-[#242424]/6">
                {categories.map((c) => (
                  <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-medium text-sm">{c.name}</p>
                      <p className="text-xs text-[#242424]/55">{c.nameKn || '—'} · {c.group}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Edit category"
                        onClick={() => {
                          setEditingCategoryId(c.id);
                          setCatName(c.name);
                          setCatNameKn(c.nameKn || '');
                          setCatGroup(c.group);
                        }}
                        className="p-2 text-[#242424]/65 hover:text-[#722F37] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete category"
                        onClick={async () => {
                          await deleteCategory(c.id);
                          toast('Category removed.');
                          await loadAll();
                          onStorefrontDataChanged();
                        }}
                        className="p-2 text-[#9E2A2B]/75 hover:text-[#9E2A2B] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SALES */}
          {section === 'sales' && (
            <div className="space-y-4">
              <form onSubmit={handleManualSale} className="bg-white border border-[#242424]/10 rounded-xl p-5 space-y-3">
                <h2 className="font-serif text-lg">Record Manual Sale</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <Select
                    required
                    value={manualProductId}
                    onChange={(e) => {
                      const pid = e.target.value;
                      setManualProductId(pid);
                      const prod = products.find((x) => x.id === pid);
                      setManualPrice(prod ? String(prod.sellingPrice) : '');
                    }}
                  >
                    <option value="">Select product...</option>
                    {products.filter((p) => p.availableQty > 0).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} · {p.name} ({p.availableQty} left)
                      </option>
                    ))}
                  </Select>
                  <Input type="number" min={1} required value={manualQty} onChange={(e) => setManualQty(e.target.value)} placeholder="Qty" />
                  <Input type="number" min={0} required value={manualPrice} onChange={(e) => setManualPrice(e.target.value)} placeholder="Selling price ₹" />
                  <Select value={manualChannel} onChange={(e) => setManualChannel(e.target.value as SaleChannel)}>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="walk_in">Walk-in</option>
                    <option value="instagram">Instagram</option>
                    <option value="offline">Offline</option>
                  </Select>
                  <Input value={manualCustomer} onChange={(e) => setManualCustomer(e.target.value)} placeholder="Customer note" />
                </div>
                <Button type="submit" disabled={busy || !manualProductId} size="sm">Record Sale</Button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm text-[#242424]/70 tabular-nums">
                  Revenue: <strong className="text-[#242424]">{formatINR(kpis.revenue)}</strong> · Gross Profit:{' '}
                  <strong className="text-[#1D6F42]">{formatINR(kpis.grossProfit)}</strong> · Net Profit:{' '}
                  <strong className="text-[#722F37]">{formatINR(kpis.netProfit)}</strong>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={exportSalesCSV}>{t(lang, 'exportCsv')}</Button>
                  <Button variant="outline" size="sm" onClick={exportSalesPDF}>{t(lang, 'exportPdf')}</Button>
                </div>
              </div>
              <div className="bg-white border border-[#242424]/10 rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left min-w-[740px]">
                  <thead className="bg-[#FAF6EE] border-b border-[#242424]/8 text-[#242424]/60">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Cost</th>
                      <th className="px-4 py-3 text-right">Revenue</th>
                      <th className="px-4 py-3 text-right">Profit</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#242424]/6">
                    {sales.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-3 tabular-nums">{s.dateKey}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#242424]">{s.productName}</p>
                          <p className="text-[#242424]/50">{s.channel} {s.customerLabel ? `· ${s.customerLabel}` : ''}</p>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{s.quantity}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-[#242424]/60">{formatINR(s.cost)}</td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium">{formatINR(s.revenue)}</td>
                        <td className="px-4 py-3 text-right tabular-nums font-semibold text-[#1D6F42]">{formatINR(s.grossProfit)}</td>
                        <td className="px-4 py-3 capitalize">{s.status}</td>
                        <td className="px-4 py-3 text-right">
                          {s.status === 'completed' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() => setUndoSaleTarget(s)}
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>{t(lang, 'undoSale')}</span>
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {sales.length === 0 && (
                      <tr><td colSpan={8} className="px-4 py-10 text-center text-[#242424]/55">No sales recorded yet. Use “Mark as Sold” on any product.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* EXPENSES */}
          {section === 'expenses' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form onSubmit={handleSaveExpense} className="bg-white border border-[#242424]/10 rounded-xl p-5 space-y-4 h-fit">
                <h2 className="font-serif text-xl">Record Expense</h2>
                <Input placeholder="e.g., Silk saree boxes" required value={expTitle} onChange={(e) => setExpTitle(e.target.value)} />
                <Select value={expCat} onChange={(e) => setExpCat(e.target.value as ExpenseCategory)}>
                  <option value="packaging">Packaging</option>
                  <option value="delivery">Delivery</option>
                  <option value="purchase">Purchase Cost</option>
                  <option value="marketing">Marketing</option>
                  <option value="other">Other</option>
                </Select>
                <Input type="number" min={1} required placeholder="Amount ₹" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} />
                <Textarea rows={2} placeholder="Notes (optional)" value={expNote} onChange={(e) => setExpNote(e.target.value)} />
                <Button type="submit" disabled={busy} className="w-full">Save Expense</Button>
              </form>
              <div className="lg:col-span-2 bg-white border border-[#242424]/10 rounded-xl divide-y divide-[#242424]/6">
                {expenses.length === 0 ? (
                  <p className="p-8 text-center text-xs text-[#242424]/55">No expenses recorded yet.</p>
                ) : (
                  expenses.map((ex) => (
                    <div key={ex.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-medium text-sm">{ex.title}</p>
                        <p className="text-xs text-[#242424]/55 capitalize">{ex.category} · {ex.dateKey}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold tabular-nums text-sm">{formatINR(ex.amount)}</span>
                        <button
                          type="button"
                          onClick={async () => { await deleteExpense(ex.id); await loadAll(); }}
                          className="p-1.5 text-[#9E2A2B]/70 hover:text-[#9E2A2B] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* CUSTOMERS & ANALYTICS */}
          {section === 'analytics' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  ['Total Visitors', kpis.totalVisitors],
                  ['Returning Visitors', kpis.returningVisitors],
                  ['WhatsApp Referrals', kpis.whatsappReferrals],
                  ['Instagram Referrals', kpis.instagramReferrals],
                ].map(([l, v]) => (
                  <div key={String(l)} className="bg-white border border-[#242424]/8 rounded-xl p-5">
                    <p className="text-xs text-[#242424]/55 mb-1">{l}</p>
                    <p className="font-serif text-2xl tabular-nums">{v}</p>
                  </div>
                ))}
              </div>
              <AdminCharts analytics={analytics} sales={sales} expenses={expenses} products={products} />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#242424]/10 rounded-xl p-5">
                  <h2 className="font-serif text-lg mb-3">Most Viewed Products</h2>
                  {kpis.mostViewedList.length === 0 ? (
                    <p className="text-xs text-[#242424]/55 py-4">No product view events logged yet.</p>
                  ) : (
                    <div className="divide-y divide-[#242424]/6 text-xs">
                      {kpis.mostViewedList.map((p) => (
                        <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div>
                            <p className="font-medium text-[#242424]">{p.name}</p>
                            <p className="text-[#242424]/50 tabular-nums">{p.sku}</p>
                          </div>
                          <div className="text-right tabular-nums text-[#242424]/75">
                            <p>{p.viewCount || 0} views</p>
                            <p className="text-[#1D6F42]">{p.whatsappClicks || 0} WA clicks</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-[#242424]/10 rounded-xl p-5">
                  <h2 className="font-serif text-lg mb-3">Best-Selling Products</h2>
                  {kpis.bestSellingList.length === 0 ? (
                    <p className="text-xs text-[#242424]/55 py-4">No completed sales recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-[#242424]/6 text-xs">
                      {kpis.bestSellingList.map((item) => (
                        <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div>
                            <p className="font-medium text-[#242424]">{item.name}</p>
                            <p className="text-[#242424]/50 tabular-nums">{item.sku} · {item.qty} sold</p>
                          </div>
                          <div className="text-right tabular-nums">
                            <p className="font-medium">{formatINR(item.revenue)}</p>
                            <p className="text-[#1D6F42]">+{formatINR(item.profit)}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* NOTIFICATIONS */}
          {section === 'notifications' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form onSubmit={handlePublishNotification} className="bg-white border border-[#242424]/10 rounded-xl p-6 space-y-4">
                  <h2 className="font-serif text-2xl">Send Stock Alert</h2>
                  <p className="text-xs text-[#242424]/60 tabular-nums">
                    {countMatchingSubscribers(notifAudience)} matching active subscriber(s) · {kpis.subscribersCount} total active. Live bell alerts update immediately.
                  </p>
                  <Input required placeholder="Alert Title (e.g., New Arrivals at Women's Wear!)" value={notifTitle} onChange={(e) => setNotifTitle(e.target.value)} />
                  <Input placeholder="Title in Kannada (optional)" value={notifTitleKn} onChange={(e) => setNotifTitleKn(e.target.value)} />
                  <Textarea required rows={3} placeholder="Message body..." value={notifMessage} onChange={(e) => setNotifMessage(e.target.value)} />
                  <Select value={notifAudience} onChange={(e) => setNotifAudience(e.target.value as NotificationAudience)}>
                    <option value="all">All Subscribers</option>
                    <option value="sarees">Sarees Only</option>
                    <option value="kurtis">Kurtis Only</option>
                    <option value="dresses">Dresses Only</option>
                    <option value="restocked">Restocked Items</option>
                    <option value="offers">Special Offers</option>
                  </Select>
                  <Input type="datetime-local" value={notifSchedule} onChange={(e) => setNotifSchedule(e.target.value)} />
                  {(notifTitle || notifMessage) && (
                    <div className="rounded-lg border border-[#C6A75E]/35 bg-[#FAF6EE] p-3.5 text-xs space-y-1">
                      <p className="uppercase tracking-wider text-[10px] text-[#722F37]/75">Live Alert Preview</p>
                      <p className="font-semibold text-[#722F37]">{notifTitle || 'Alert title'}</p>
                      <p className="text-[#242424]/75">{notifMessage || 'Message preview...'}</p>
                    </div>
                  )}
                  <Button type="submit" disabled={busy} className="w-full">
                    {notifSchedule ? 'Schedule Alert' : 'Publish Alert Now'}
                  </Button>
                </form>

                <div className="bg-white border border-[#242424]/10 rounded-xl p-6 space-y-4">
                  <h2 className="font-serif text-xl">Notification History</h2>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-[#242424]/55">No alerts sent yet.</p>
                  ) : (
                    <div className="divide-y divide-[#242424]/6 max-h-[420px] overflow-y-auto pr-1">
                      {notifications.map((n) => (
                        <div key={n.id} className="py-3 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-medium text-sm text-[#722F37]">{n.title}</p>
                            <span className="text-xs capitalize text-[#242424]/55 shrink-0">{n.status}</span>
                          </div>
                          <p className="text-xs text-[#242424]/70">{n.message}</p>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <p className="text-[11px] text-[#242424]/45 tabular-nums">
                              Audience: {n.audience} · Est. {n.recipientEstimate ?? 0}
                            </p>
                            <div className="flex items-center gap-2">
                              {n.status !== 'sent' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={async () => {
                                    await markNotificationSent(n.id);
                                    toast('Notification marked sent.');
                                    await loadAll();
                                    onStorefrontDataChanged();
                                  }}
                                >
                                  Mark Sent
                                </Button>
                              )}
                              <button
                                type="button"
                                aria-label="Delete notification"
                                onClick={async () => {
                                  await deleteNotificationCampaign(n.id);
                                  toast('Notification removed.');
                                  await loadAll();
                                  onStorefrontDataChanged();
                                }}
                                className="p-1.5 text-[#9E2A2B]/70 hover:text-[#9E2A2B] cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-white border border-[#242424]/10 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-xl">Subscribed Customers ({subscribers.length})</h2>
                  <span className="text-xs text-[#1D6F42] tabular-nums">{kpis.subscribersCount} active</span>
                </div>
                {subscribers.length === 0 ? (
                  <p className="text-xs text-[#242424]/55">No subscribers yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left min-w-[600px]">
                      <thead className="bg-[#FAF6EE] border-b border-[#242424]/8 text-[#242424]/60">
                        <tr>
                          <th className="px-3 py-2.5">Channel</th>
                          <th className="px-3 py-2.5">Contact</th>
                          <th className="px-3 py-2.5">Interests</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#242424]/6">
                        {subscribers.map((s) => (
                          <tr key={s.id}>
                            <td className="px-3 py-2.5 capitalize">{s.channel.replace('_', ' ')}</td>
                            <td className="px-3 py-2.5">{s.contactValue || 'Browser opt-in'}</td>
                            <td className="px-3 py-2.5">{s.preferences.join(', ')}</td>
                            <td className="px-3 py-2.5">
                              <span className={s.active ? 'text-[#1D6F42] font-medium' : 'text-[#242424]/45'}>
                                {s.active ? 'Active' : 'Paused'}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <div className="inline-flex items-center gap-2">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={async () => {
                                    await toggleSubscriberActive(s.id, !s.active);
                                    toast(s.active ? 'Subscriber paused.' : 'Subscriber activated.');
                                    await loadAll();
                                  }}
                                >
                                  {s.active ? 'Pause' : 'Activate'}
                                </Button>
                                <button
                                  type="button"
                                  aria-label="Delete subscriber"
                                  onClick={async () => {
                                    await deleteSubscriber(s.id);
                                    toast('Subscriber removed.');
                                    await loadAll();
                                  }}
                                  className="p-1.5 text-[#9E2A2B]/70 hover:text-[#9E2A2B] cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* QR CODES */}
          {section === 'qrcodes' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#242424]/10 rounded-xl p-5">
                <h2 className="font-serif text-2xl text-[#722F37]">{t(lang, 'qrCodes')}</h2>
                <p className="text-xs text-[#242424]/65 mt-1">
                  Automatically regenerates whenever you update your WhatsApp number or Google Maps link in Settings.
                </p>
              </div>
              <QrCodeCards settings={settingsDraft} lang={lang} toast={toast} />
            </div>
          )}

          {/* REPORTS */}
          {section === 'reports' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white border border-[#242424]/10 rounded-xl p-6 space-y-4">
                <h2 className="font-serif text-xl">Sales & Profit Report</h2>
                <p className="text-xs text-[#242424]/65 leading-relaxed">
                  Exports revenue, preserved purchase costs, gross profit, and expenses formatted in INR (Asia/Kolkata).
                </p>
                <div className="flex gap-3">
                  <Button onClick={exportSalesCSV}>{t(lang, 'exportCsv')}</Button>
                  <Button variant="outline" onClick={exportSalesPDF}>{t(lang, 'exportPdf')}</Button>
                </div>
              </div>
              <div className="bg-white border border-[#242424]/10 rounded-xl p-6 space-y-4">
                <h2 className="font-serif text-xl">Inventory Stock Report</h2>
                <p className="text-xs text-[#242424]/65 leading-relaxed">
                  Exports full SKU list, available quantities, sold totals, and private unit costs.
                </p>
                <Button onClick={exportInventoryCSV}>{t(lang, 'exportCsv')}</Button>
              </div>
            </div>
          )}

          {/* SETTINGS */}
          {section === 'settings' && (
            <form onSubmit={handleSaveSettings} className="bg-white border border-[#242424]/10 rounded-2xl p-6 sm:p-8 space-y-5">
              <h2 className="font-serif text-2xl">Boutique Settings</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Business Name (English)</label>
                  <Input value={settingsDraft.businessName} onChange={(e) => setSettingsDraft({ ...settingsDraft, businessName: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Business Name (Kannada)</label>
                  <Input value={settingsDraft.businessNameKn || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, businessNameKn: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Tagline (English)</label>
                  <Input value={settingsDraft.tagline || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, tagline: e.target.value })} placeholder="Elegance in Every Thread" />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Tagline (Kannada)</label>
                  <Input value={settingsDraft.taglineKn || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, taglineKn: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">WhatsApp Business Number</label>
                  <Input value={settingsDraft.whatsappNumber} onChange={(e) => setSettingsDraft({ ...settingsDraft, whatsappNumber: e.target.value })} placeholder="919900358149" />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Primary Contact Phone</label>
                  <Input value={settingsDraft.contactPhone || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, contactPhone: e.target.value })} placeholder="9900358149" />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Secondary Contact Phone</label>
                  <Input value={settingsDraft.secondaryPhone || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, secondaryPhone: e.target.value })} placeholder="8105234810" />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Google Maps Location Link</label>
                  <Input value={settingsDraft.mapsUrl || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, mapsUrl: e.target.value })} placeholder="https://maps.app.goo.gl/NdFJgX8qUdAcqDBM9" />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Hero Headline (English)</label>
                  <Input value={settingsDraft.heroHeadline || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, heroHeadline: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Hero Headline (Kannada)</label>
                  <Input value={settingsDraft.heroHeadlineKn || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, heroHeadlineKn: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Hero Subtitle (English)</label>
                  <Input value={settingsDraft.heroSubtitle || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, heroSubtitle: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Hero Subtitle (Kannada)</label>
                  <Input value={settingsDraft.heroSubtitleKn || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, heroSubtitleKn: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Hero Banner Image URL</label>
                  <Input value={settingsDraft.heroImageUrl || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, heroImageUrl: e.target.value })} placeholder="https://... or /src/assets/images/..." />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Logo Monogram</label>
                  <Input value={settingsDraft.logoText || 'WW'} maxLength={6} onChange={(e) => setSettingsDraft({ ...settingsDraft, logoText: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Logo Image URL (Optional)</label>
                  <Input value={settingsDraft.logoUrl || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, logoUrl: e.target.value })} placeholder="https://..." />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Opening Hours</label>
                  <Input value={settingsDraft.openingHours || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, openingHours: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Business Location (English)</label>
                  <Input value={settingsDraft.location || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, location: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Business Location (Kannada)</label>
                  <Input value={settingsDraft.locationKn || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, locationKn: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Instagram URL</label>
                  <Input value={settingsDraft.instagramUrl || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, instagramUrl: e.target.value })} placeholder="https://instagram.com/..." />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Facebook URL</label>
                  <Input value={settingsDraft.facebookUrl || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, facebookUrl: e.target.value })} placeholder="https://facebook.com/..." />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Default Language</label>
                  <Select value={settingsDraft.defaultLanguage} onChange={(e) => setSettingsDraft({ ...settingsDraft, defaultLanguage: e.target.value as Language })}>
                    <option value="en">English</option>
                    <option value="kn">ಕನ್ನಡ (Kannada)</option>
                  </Select>
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Primary Brand Color</label>
                  <div className="flex gap-2">
                    <input type="color" value={settingsDraft.primaryColor || '#722F37'} onChange={(e) => setSettingsDraft({ ...settingsDraft, primaryColor: e.target.value })} className="w-11 h-10 rounded border border-[#242424]/15 cursor-pointer" />
                    <Input value={settingsDraft.primaryColor || '#722F37'} onChange={(e) => setSettingsDraft({ ...settingsDraft, primaryColor: e.target.value })} />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Accent Gold Color</label>
                  <div className="flex gap-2">
                    <input type="color" value={settingsDraft.accentColor || '#C6A75E'} onChange={(e) => setSettingsDraft({ ...settingsDraft, accentColor: e.target.value })} className="w-11 h-10 rounded border border-[#242424]/15 cursor-pointer" />
                    <Input value={settingsDraft.accentColor || '#C6A75E'} onChange={(e) => setSettingsDraft({ ...settingsDraft, accentColor: e.target.value })} />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Low-Stock Alert Threshold</label>
                  <Input type="number" min={1} max={50} value={settingsDraft.lowStockThreshold} onChange={(e) => setSettingsDraft({ ...settingsDraft, lowStockThreshold: Number(e.target.value) })} />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input type="checkbox" checked={Boolean(settingsDraft.announcementEnabled)} onChange={(e) => setSettingsDraft({ ...settingsDraft, announcementEnabled: e.target.checked })} className="accent-[#722F37]" />
                    <span>Show announcement strip on storefront</span>
                  </label>
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Announcement Banner Text (English)</label>
                  <Input value={settingsDraft.announcementText || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, announcementText: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Announcement Banner Text (Kannada)</label>
                  <Input value={settingsDraft.announcementTextKn || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, announcementTextKn: e.target.value })} />
                </div>
              </div>

              <div className="pt-4 border-t border-[#242424]/8">
                <h3 className="font-serif text-lg mb-2">External Integrations</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#242424]/70">
                  {[
                    ['WhatsApp Business Cloud API', integrations.whatsappBusinessApi],
                    ['Automated Email Notifications', integrations.emailNotifications],
                    ['Web Push VAPID Key', integrations.webPushVapid],
                    ['Cloudinary Upload Preset', integrations.cloudinary],
                  ].map(([name, ok]) => (
                    <div key={String(name)} className="flex items-center justify-between p-3 rounded-lg bg-[#FAF6EE]">
                      <span>{name}</span>
                      <span className={ok ? 'text-[#1D6F42] font-medium' : 'text-[#242424]/50'}>
                        {ok ? 'Connected' : 'Optional / Not configured'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <Button type="submit" disabled={busy} size="lg">
                <CheckCircle2 className="w-4 h-4" />
                <span>{t(lang, 'saveSettings')}</span>
              </Button>
            </form>
          )}
        </main>
      </div>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-[#242424]/50" onClick={() => setSidebarOpen(false)}>
          <div className="w-72 h-full bg-white flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-[#242424]/8 flex items-center justify-between">
              <span className="font-serif text-lg text-[#722F37]">{settings.businessName}</span>
              <button type="button" onClick={() => setSidebarOpen(false)} className="p-2"><X className="w-5 h-5" /></button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openSection(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm ${
                    section === item.id ? 'bg-[#722F37] text-white' : 'text-[#242424]/80'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
            <div className="p-3 border-t border-[#242424]/8 flex flex-col gap-1">
              <Button variant="outline" size="sm" onClick={onViewStorefront}>{t(lang, 'viewStorefront')}</Button>
              <Button variant="ghost" size="sm" onClick={handleSignOut}>{t(lang, 'signOut')}</Button>
            </div>
          </div>
        </div>
      )}

      {/* Mark as Sold Modal */}
      <Modal open={Boolean(sellTarget)} onClose={() => setSellTarget(null)} title={t(lang, 'markAsSold')} maxWidth="max-w-md">
        {sellTarget && (() => {
          const parsedQty = Math.max(0, Math.round(Number(sellQty) || 0));
          const parsedPrice = Math.max(0, Number(sellPriceOverride) || 0);
          const remainingAfterSale = Math.max(0, sellTarget.availableQty - parsedQty);
          const totalRevenue = parsedQty * parsedPrice;
          return (
            <form onSubmit={submitSale} className="space-y-4">
              <div className="flex items-start gap-3 bg-[#FAF6EE] p-3 rounded-xl">
                <div className="w-16 h-20 rounded-lg bg-[#F0E8DC] overflow-hidden shrink-0">
                  {sellTarget.images?.[0] && (
                    <img src={sellTarget.images[0]} alt={sellTarget.name} className="w-full h-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5 text-xs">
                  <p className="font-serif text-base text-[#242424] leading-snug">{sellTarget.name}</p>
                  <p className="text-[#242424]/55 tabular-nums">ID: {sellTarget.sku}</p>
                  <p className="text-[#242424]/75 tabular-nums">
                    Available: <strong>{sellTarget.availableQty}</strong> · Listed: <strong>{formatINR(sellTarget.sellingPrice)}</strong>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Quantity Sold</label>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={sellTarget.availableQty}
                    value={sellQty}
                    onChange={(e) => setSellQty(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">Final Selling Price ₹</label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    value={sellPriceOverride}
                    onChange={(e) => setSellPriceOverride(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#242424]/10 p-3 text-xs space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#242424]/65">Sale Total</span>
                  <strong className="text-[#722F37]">{formatINR(totalRevenue)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#242424]/65">Remaining Stock After Sale</span>
                  <strong className={remainingAfterSale === 0 ? 'text-[#9E2A2B]' : 'text-[#1D6F42]'}>
                    {remainingAfterSale} pcs
                  </strong>
                </div>
                {remainingAfterSale === 0 && (
                  <p className="text-[11px] text-[#9E2A2B] pt-1">
                    This will automatically remove the product from the customer website and move it to Sold Out Products.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs text-[#242424]/70 mb-1">Channel</label>
                <Select value={sellChannel} onChange={(e) => setSellChannel(e.target.value as SaleChannel)}>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="walk_in">Walk-in</option>
                  <option value="instagram">Instagram</option>
                  <option value="offline">Offline</option>
                </Select>
              </div>
              <Input placeholder="Customer name / note (optional)" value={sellCustomer} onChange={(e) => setSellCustomer(e.target.value)} />
              <div className="flex gap-3">
                <Button type="button" variant="outline" className="flex-1 min-h-[44px]" onClick={() => setSellTarget(null)}>
                  {t(lang, 'cancel')}
                </Button>
                <Button type="submit" disabled={busy} className="flex-1 min-h-[44px]">
                  {busy ? 'Saving...' : t(lang, 'confirmSale')}
                </Button>
              </div>
            </form>
          );
        })()}
      </Modal>

      {/* One-Click Quick Sale Popup (availableQty === 1) */}
      <Modal open={Boolean(quickSaleTarget)} onClose={() => setQuickSaleTarget(null)} title={t(lang, 'quickSaleTitle')} maxWidth="max-w-sm">
        {quickSaleTarget && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 bg-[#FAF6EE] p-3 rounded-xl">
              <div className="w-14 h-18 rounded-lg bg-[#F0E8DC] overflow-hidden shrink-0">
                {quickSaleTarget.images?.[0] && (
                  <img src={quickSaleTarget.images[0]} alt={quickSaleTarget.name} className="w-full h-full object-cover" />
                )}
              </div>
              <div className="min-w-0 text-xs space-y-0.5">
                <p className="font-serif text-base text-[#242424] leading-snug">{quickSaleTarget.name}</p>
                <p className="text-[#242424]/55 tabular-nums">{quickSaleTarget.sku} · 1 piece left</p>
                <p className="font-semibold text-[#722F37] tabular-nums">{formatINR(quickSaleTarget.sellingPrice)}</p>
              </div>
            </div>
            <p className="text-xs text-[#242424]/70">
              Confirming will record 1 sale, calculate profit automatically, and immediately remove this item from the customer website.
            </p>
            <div className="flex gap-3">
              <Button variant="outline" className="flex-1 min-h-[44px]" onClick={() => setQuickSaleTarget(null)}>
                {t(lang, 'cancel')}
              </Button>
              <Button className="flex-1 min-h-[44px] bg-[#9E2A2B] hover:bg-[#7D2021] text-white" disabled={busy} onClick={confirmQuickSale}>
                {busy ? 'Saving...' : t(lang, 'yesMarkSold')}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Restock / Damage / Bulk Update Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={
          adjustTarget?.action === 'damage'
            ? 'Record Damaged Stock'
            : adjustTarget?.action === 'bulk_update'
              ? 'Set Exact Stock Count'
              : t(lang, 'restock')
        }
        maxWidth="max-w-md"
      >
        {adjustTarget && (
          <form onSubmit={submitAdjust} className="space-y-4">
            <div className="bg-[#FAF6EE] p-3 rounded-xl space-y-2">
              <p className="font-serif text-base text-[#242424]">{adjustTarget.product.name}</p>
              <p className="text-xs text-[#242424]/60 tabular-nums">
                ID: {adjustTarget.product.sku} · Current Stock: <strong>{adjustTarget.product.availableQty}</strong> · Previous Price: <strong>{formatINR(adjustTarget.product.sellingPrice)}</strong>
              </p>
              {adjustTarget.action === 'restock' && adjustTarget.product.images && adjustTarget.product.images.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pt-1">
                  {adjustTarget.product.images.slice(0, 4).map((img, i) => (
                    <img key={i} src={img} alt="" className="w-12 h-14 rounded object-cover border border-[#242424]/10 shrink-0" />
                  ))}
                </div>
              )}
            </div>

            {adjustTarget.action === 'restock' ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">New Stock Quantity</label>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={adjustQty}
                    onChange={(e) => setAdjustQty(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#242424]/70 mb-1">New Selling Price ₹</label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={1}
                    value={adjustPrice}
                    onChange={(e) => setAdjustPrice(e.target.value)}
                    required
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs text-[#242424]/70 mb-1">Quantity</label>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={adjustTarget.action === 'bulk_update' ? 0 : 1}
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  required
                />
              </div>
            )}

            <Input placeholder="Note (optional)" value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} />
            {adjustTarget.action === 'restock' && (
              <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                <input type="checkbox" checked={adjustNotify} onChange={(e) => setAdjustNotify(e.target.checked)} className="mt-0.5 accent-[#722F37]" />
                <span>
                  Notify subscribed customers ({countMatchingSubscribers('restocked')} active) & display <strong>{t(lang, 'backInStock')}</strong> badge
                </span>
              </label>
            )}
            <div className="flex gap-3">
              <Button type="button" variant="outline" className="flex-1 min-h-[44px]" onClick={() => setAdjustTarget(null)}>
                {t(lang, 'cancel')}
              </Button>
              <Button type="submit" disabled={busy} className="flex-1 min-h-[44px]">
                {busy ? 'Saving...' : adjustTarget.action === 'restock' ? t(lang, 'confirmRestock') : 'Save Stock Update'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Reserve Modal */}
      <Modal open={Boolean(reserveTarget)} onClose={() => setReserveTarget(null)} title="Reserve Product" maxWidth="max-w-md">
        {reserveTarget && (
          <form onSubmit={submitReserve} className="space-y-4">
            <p className="text-sm font-medium">{reserveTarget.name}</p>
            <Input required placeholder="Customer name / reference" value={reserveName} onChange={(e) => setReserveName(e.target.value)} />
            <div className="grid grid-cols-2 gap-3">
              <Input type="number" inputMode="numeric" min={1} value={reserveQty} onChange={(e) => setReserveQty(e.target.value)} placeholder="Qty" />
              <Input type="number" inputMode="numeric" min={1} max={168} value={reserveHours} onChange={(e) => setReserveHours(e.target.value)} placeholder="Hours" />
            </div>
            <Button type="submit" disabled={busy} className="w-full min-h-[44px]">Save Reservation</Button>
          </form>
        )}
      </Modal>

      {/* Confirm Permanent Delete */}
      <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title={t(lang, 'confirmDeleteTitle')} maxWidth="max-w-sm">
        <p className="text-sm text-[#242424]/75 mb-5">
          <strong>{deleteTarget?.name}</strong> ({deleteTarget?.sku}) will be permanently removed from the catalogue. Historical sales and financial records will be preserved.
        </p>
        <div className="flex gap-3">
          <Button variant="outline" className="flex-1 min-h-[44px]" onClick={() => setDeleteTarget(null)}>
            {t(lang, 'cancel')}
          </Button>
          <Button variant="danger" className="flex-1 min-h-[44px]" disabled={busy} onClick={confirmDelete}>
            {busy ? 'Deleting...' : 'Delete Product'}
          </Button>
        </div>
      </Modal>

      {/* Confirm Undo Sale */}
      <Modal open={Boolean(undoSaleTarget)} onClose={() => setUndoSaleTarget(null)} title={t(lang, 'undoSale')} maxWidth="max-w-sm">
        {undoSaleTarget && (
          <div className="space-y-4">
            <p className="text-sm text-[#242424]/75">
              Reverse sale of <strong>{undoSaleTarget.quantity} × {undoSaleTarget.productName}</strong> ({formatINR(undoSaleTarget.revenue)})?
              Stock will be restored automatically and revenue/profit adjusted.
            </p>
            <div className="flex gap-3">
              <Button variant="outline" className="flex-1 min-h-[44px]" onClick={() => setUndoSaleTarget(null)}>
                {t(lang, 'cancel')}
              </Button>
              <Button className="flex-1 min-h-[44px]" disabled={busy} onClick={confirmUndoSale}>
                {busy ? 'Reversing...' : t(lang, 'undoSale')}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Mobile Admin Bottom Navigation */}
      <nav
        aria-label="Owner quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#242424]/10 grid grid-cols-5 h-16 px-1"
      >
        {(
          [
            { id: 'overview', label: t(lang, 'overview'), icon: <LayoutDashboard className="w-5 h-5" /> },
            { id: 'products', label: t(lang, 'products'), icon: <Package className="w-5 h-5" /> },
            { id: 'add-product', label: t(lang, 'addProduct'), icon: <PlusCircle className="w-5 h-5" />, highlight: true },
            { id: 'sales', label: t(lang, 'sales'), icon: <IndianRupee className="w-5 h-5" /> },
            { id: 'settings', label: t(lang, 'settings'), icon: <Settings className="w-5 h-5" /> },
          ] as { id: OwnerSection; label: string; icon: React.ReactNode; highlight?: boolean }[]
        ).map((item) => {
          const active = section === item.id;
          if (item.highlight) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => openSection(item.id)}
                className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer"
              >
                <span className={`w-10 h-10 -mt-3 rounded-full flex items-center justify-center shadow-md transition-colors ${active ? 'bg-[#4A1925] text-[#FFFDF7]' : 'bg-[#722F37] text-[#FFFDF7]'}`}>
                  {item.icon}
                </span>
                <span className="truncate max-w-full px-0.5 text-[#722F37]">{item.label}</span>
              </button>
            );
          }
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => openSection(item.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[10px] transition-colors cursor-pointer ${
                active ? 'text-[#722F37] font-semibold' : 'text-[#242424]/60'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-full px-0.5">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};


function OwnerAccess({user}: {user: User}) {
  const [status, setStatus] = useState('Checking inventory access…');
  const [busy, setBusy] = useState(false);
  const [approved, setApproved] = useState(false);
  const [message, setMessage] = useState('');
  const original = user.emailVerified && user.email?.toLowerCase() === 'krullas2006@gmail.com';
  const second = user.emailVerified && user.email?.toLowerCase() === 'krullas27@gmail.com';

  useEffect(() => {
    let active = true;
    getDocFromServer(doc(db, 'inventory', 'WW001')).then(() => {
      if (active) setStatus('Inventory read access confirmed. This does not test writes.');
    }).catch(error => {
      if (active) setStatus(error.code === 'permission-denied'
        ? 'Firestore denied inventory access. Check the owner record and published rules.'
        : 'Could not check inventory. Reconnect and refresh.');
    });
    return () => { active = false; };
  }, [user.uid]);

  async function approve() {
    if (!original || auth.currentUser?.uid !== user.uid || busy) return;
    const uid = window.prompt('Paste the Firebase UID for krullas27@gmail.com')?.trim();
    if (!uid) return;
    setBusy(true);
    try {
      // Limit this approval to the specific verified account requested by the shop.
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(uid));
      const hex = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2,'0')).join('');
      if (hex !== '68019610fe4d048cef38e7c10f281ea46c81d7e7297212affc9e6b83e6640f15') {
        setMessage('UID does not match the requested account. No changes made.');
        return;
      }
      if (!window.confirm('Grant krullas27@gmail.com full shop owner access, including stock, sales and costs?')) return;
      const result = await runTransaction(db, async tx => {
        if (auth.currentUser?.uid !== user.uid) throw new Error('Session changed');
        const ref = doc(db, 'owners', uid);
        const existing = await tx.get(ref);
        if (existing.exists()) {
          const v = existing.data();
          return v.uid === uid && v.email === 'krullas27@gmail.com' && v.role === 'owner' ? 'exists' : 'conflict';
        }
        tx.set(ref, {uid, email:'krullas27@gmail.com', displayName:'Ullas', role:'owner', createdAt:serverTimestamp()});
        return 'created';
      });
      setApproved(result !== 'conflict');
      setMessage(result === 'created' ? 'Owner added. Sign in again with the second account.' :
        result === 'exists' ? 'Owner record already exists. Check published Firebase rules if saving still fails.' :
        'A different record exists. It was left unchanged.');
    } catch (err) {
      setMessage((err as {code?:string}).code === 'permission-denied'
        ? 'Firebase denied approval. The Firebase project administrator must check the published rules.'
        : 'Approval could not be confirmed. Check your connection and retry.');
    } finally { setBusy(false); }
  }
  return <section className="bg-white border border-[#722F37]/20 rounded-xl p-4 space-y-2 text-sm break-words">
    <h2 className="font-semibold text-[#722F37]">Owner access</h2>
    <p role="status">{status}</p>
    {second && <p>Firebase UID <code className="select-all break-all">{user.uid}</code></p>}
    {original && !approved && <button type="button" className="rounded-lg bg-[#722F37] text-white p-3" disabled={busy} onClick={approve}>
      {busy ? 'Checking…' : 'Approve second owner'}
    </button>}
    {message && <p role="status">{message}</p>}
  </section>;
}
