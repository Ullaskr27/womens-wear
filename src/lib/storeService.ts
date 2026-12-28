import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  increment,
  Timestamp,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from './firebase';
import {
  Category,
  DailyAnalytics,
  Expense,
  InventoryHistory,
  InventoryRecord,
  Language,
  NotificationAudience,
  NotificationCampaign,
  NotificationChannel,
  NotificationSubscriber,
  PrivateProductCost,
  PublicProduct,
  Reservation,
  Sale,
  SaleChannel,
  StoreSettings,
} from './types';
import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS, DEMO_PRODUCTS } from './seedData';
import { getISTDateKey, sanitizeId } from './utils';

export function generateProductSku(existingCount: number): string {
  const num = existingCount + 1;
  return `WW${String(num).padStart(3, '0')}`;
}

export function generateNextSku(products: Pick<PublicProduct, 'sku'>[]): string {
  let maxNum = 0;
  for (const p of products) {
    const match = /(\d+)$/.exec(p.sku || '');
    if (match) {
      const n = parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `WW${String(maxNum + 1).padStart(3, '0')}`;
}

export async function fetchStoreSettings(): Promise<StoreSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'));
    if (snap.exists()) {
      return { ...DEFAULT_SETTINGS, ...(snap.data() as StoreSettings) };
    }
    return DEFAULT_SETTINGS;
  } catch (err) {
    console.warn('Using default settings (Firestore not seeded yet):', err);
    return DEFAULT_SETTINGS;
  }
}

export async function saveStoreSettings(settings: StoreSettings): Promise<void> {
  try {
    const clean: StoreSettings = {
      businessName: settings.businessName.slice(0, 100),
      businessNameKn: (settings.businessNameKn || '').slice(0, 120),
      tagline: (settings.tagline || '').slice(0, 200),
      taglineKn: (settings.taglineKn || '').slice(0, 240),
      logoText: (settings.logoText || 'WW').slice(0, 20),
      logoUrl: (settings.logoUrl || '').slice(0, 2000),
      heroImageUrl: (settings.heroImageUrl || DEFAULT_SETTINGS.heroImageUrl || '').slice(0, 2000),
      heroHeadline: (settings.heroHeadline || DEFAULT_SETTINGS.heroHeadline || '').slice(0, 120),
      heroHeadlineKn: (settings.heroHeadlineKn || '').slice(0, 160),
      heroSubtitle: (settings.heroSubtitle || DEFAULT_SETTINGS.heroSubtitle || '').slice(0, 240),
      heroSubtitleKn: (settings.heroSubtitleKn || '').slice(0, 280),
      whatsappNumber: settings.whatsappNumber.slice(0, 20),
      contactPhone: (settings.contactPhone || '').slice(0, 25),
      secondaryPhone: (settings.secondaryPhone || '').slice(0, 25),
      mapsUrl: (settings.mapsUrl || '').slice(0, 500),
      instagramUrl: (settings.instagramUrl || '').slice(0, 300),
      facebookUrl: (settings.facebookUrl || '').slice(0, 300),
      location: (settings.location || '').slice(0, 240),
      locationKn: (settings.locationKn || '').slice(0, 260),
      openingHours: (settings.openingHours || '').slice(0, 120),
      announcementText: (settings.announcementText || '').slice(0, 200),
      announcementTextKn: (settings.announcementTextKn || '').slice(0, 240),
      announcementEnabled: Boolean(settings.announcementEnabled),
      primaryColor: (settings.primaryColor || '#722F37').slice(0, 20),
      accentColor: (settings.accentColor || '#C6A75E').slice(0, 20),
      lowStockThreshold: Math.max(0, Math.min(100, Number(settings.lowStockThreshold || 2))),
      defaultLanguage: settings.defaultLanguage === 'kn' ? 'kn' : 'en',
      demoMode: Boolean(settings.demoMode),
      whatsappApiEnabled: Boolean(settings.whatsappApiEnabled),
      emailAlertsEnabled: Boolean(settings.emailAlertsEnabled),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'settings', 'store'), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/store');
  }
}

export async function fetchCategories(includeInactive = false): Promise<Category[]> {
  try {
    const q = includeInactive
      ? query(collection(db, 'categories'), orderBy('sortOrder', 'asc'), limit(100))
      : query(collection(db, 'categories'), where('isActive', '==', true), limit(100));
    const snap = await getDocs(q);
    if (snap.empty) return [];
    const list = snap.docs.map((d) => d.data() as Category);
    return list.sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (err) {
    console.warn('Categories fetch fallback:', err);
    return [];
  }
}

export async function fetchPublicProducts(): Promise<PublicProduct[]> {
  try {
    const q = query(
      collection(db, 'publicProducts'),
      where('status', '==', 'published'),
      where('availableQty', '>', 0),
      limit(120),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicProduct);
  } catch (err) {
    console.warn('Public products fetch fallback:', err);
    return [];
  }
}

/**
 * REAL-TIME listener for the public customer storefront.
 * Automatically adds, updates quantities, or removes sold-out / hidden products instantly.
 */
export function subscribePublicProducts(
  onData: (products: PublicProduct[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const q = query(
    collection(db, 'publicProducts'),
    where('status', '==', 'published'),
    where('availableQty', '>', 0),
    limit(120),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as PublicProduct));
    },
    (err) => {
      console.warn('Real-time products listener error:', err);
      onError?.(err);
    },
  );
}

export async function fetchAllAdminProducts(): Promise<{
  products: PublicProduct[];
  costs: Record<string, PrivateProductCost>;
  inventory: Record<string, InventoryRecord>;
}> {
  try {
    const [prodSnap, costSnap, invSnap] = await Promise.all([
      getDocs(query(collection(db, 'publicProducts'), limit(200))),
      getDocs(query(collection(db, 'privateProductCosts'), limit(200))),
      getDocs(query(collection(db, 'inventory'), limit(200))),
    ]);
    const costs: Record<string, PrivateProductCost> = {};
    costSnap.docs.forEach((d) => {
      costs[d.id] = d.data() as PrivateProductCost;
    });
    const inventory: Record<string, InventoryRecord> = {};
    invSnap.docs.forEach((d) => {
      inventory[d.id] = d.data() as InventoryRecord;
    });
    return {
      products: prodSnap.docs.map((d) => d.data() as PublicProduct),
      costs,
      inventory,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'publicProducts');
  }
}

export async function fetchAdminOperationsData() {
  try {
    const [salesSnap, expSnap, histSnap, resSnap, analyticsSnap, subSnap, notifSnap] = await Promise.all([
      getDocs(query(collection(db, 'sales'), orderBy('createdAt', 'desc'), limit(300))),
      getDocs(query(collection(db, 'expenses'), orderBy('createdAt', 'desc'), limit(200))),
      getDocs(query(collection(db, 'inventoryHistory'), orderBy('createdAt', 'desc'), limit(200))),
      getDocs(query(collection(db, 'reservations'), orderBy('createdAt', 'desc'), limit(100))),
      getDocs(query(collection(db, 'analytics'), limit(120))),
      getDocs(query(collection(db, 'notificationSubscribers'), limit(200))),
      getDocs(query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(100))),
    ]);

    return {
      sales: salesSnap.docs.map((d) => d.data() as Sale),
      expenses: expSnap.docs.map((d) => d.data() as Expense),
      history: histSnap.docs.map((d) => d.data() as InventoryHistory),
      reservations: resSnap.docs.map((d) => d.data() as Reservation),
      analytics: analyticsSnap.docs
        .map((d) => d.data() as DailyAnalytics)
        .sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
      subscribers: subSnap.docs.map((d) => d.data() as NotificationSubscriber),
      notifications: notifSnap.docs.map((d) => d.data() as NotificationCampaign),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin-operations');
  }
}

export async function fetchSentNotifications(): Promise<NotificationCampaign[]> {
  try {
    const q = query(
      collection(db, 'notifications'),
      where('status', '==', 'sent'),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as NotificationCampaign);
  } catch {
    return [];
  }
}

/**
 * Seeds default categories + settings + 12 demo products via owner batch write.
 * Safe to re-run after clearing demo products: skips already-existing categories/products
 * to respect immutable createdAt rules and uses unique inventoryHistory IDs.
 */
export async function seedDemoCatalogue(uid: string): Promise<void> {
  const actorUid = auth.currentUser?.uid || uid;
  if (!actorUid) throw new Error('Owner authentication required');

  const ALLOWED_SETTINGS_KEYS = new Set([
    'businessName', 'businessNameKn', 'tagline', 'taglineKn', 'logoText', 'logoUrl',
    'heroImageUrl', 'heroHeadline', 'heroHeadlineKn', 'heroSubtitle', 'heroSubtitleKn',
    'whatsappNumber', 'contactPhone', 'secondaryPhone', 'mapsUrl', 'instagramUrl', 'facebookUrl', 'location',
    'locationKn', 'openingHours', 'announcementText', 'announcementTextKn',
    'announcementEnabled', 'primaryColor', 'accentColor', 'lowStockThreshold',
    'defaultLanguage', 'demoMode', 'whatsappApiEnabled', 'emailAlertsEnabled',
  ]);

  try {
    const settingsRef = doc(db, 'settings', 'store');
    const demoIds = DEMO_PRODUCTS.map((p) => p.id);
    const [settingsSnap, existingCatsSnap, existingDemoSnap] = await Promise.all([
      getDoc(settingsRef),
      getDocs(query(collection(db, 'categories'), limit(100))),
      getDocs(query(collection(db, 'publicProducts'), where('id', 'in', demoIds))),
    ]);

    const existingCatIds = new Set(existingCatsSnap.docs.map((d) => d.id));
    const existingProdIds = new Set(existingDemoSnap.docs.map((d) => d.id));

    const batch = writeBatch(db);

    // Settings: preserve owner customizations and strip any legacy unknown fields
    const existingSettingsClean: Record<string, unknown> = {};
    if (settingsSnap.exists()) {
      const raw = settingsSnap.data() as Record<string, unknown>;
      for (const [k, v] of Object.entries(raw)) {
        if (ALLOWED_SETTINGS_KEYS.has(k) && v !== undefined) {
          existingSettingsClean[k] = v;
        }
      }
    }
    batch.set(settingsRef, {
      ...DEFAULT_SETTINGS,
      ...existingSettingsClean,
      demoMode: true,
      updatedAt: serverTimestamp(),
    });

    // Categories: only create missing categories (existing docs have immutable createdAt)
    DEFAULT_CATEGORIES.forEach((cat) => {
      if (existingCatIds.has(cat.id)) return;
      batch.set(doc(db, 'categories', cat.id), {
        ...cat,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // 12 Demo products split cleanly into publicProducts, privateProductCosts, inventory
    const ts = Date.now();
    DEMO_PRODUCTS.forEach((item) => {
      const { purchasePrice, ...pub } = item;
      if (existingProdIds.has(pub.id)) return;

      batch.set(doc(db, 'publicProducts', pub.id), {
        ...pub,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'privateProductCosts', pub.id), {
        productId: pub.id,
        purchasePrice,
        supplierName: 'Demo Supplier',
        internalNotes: 'Sample product — replace or remove before launch.',
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'inventory', pub.id), {
        productId: pub.id,
        sku: pub.sku,
        availableQty: pub.availableQty,
        reservedQty: 0,
        damagedQty: 0,
        soldTotalQty: 0,
        lowStockThreshold: pub.lowStockThreshold ?? 2,
        updatedAt: serverTimestamp(),
      });
      const historyId = `init_${pub.id}_${ts}`;
      batch.set(doc(db, 'inventoryHistory', historyId), {
        id: historyId,
        productId: pub.id,
        productName: pub.name,
        sku: pub.sku,
        action: 'initial',
        delta: pub.availableQty,
        previousQty: 0,
        newQty: pub.availableQty,
        note: 'Initial demo stock loaded',
        actorUid,
        createdAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seedDemoCatalogue');
  }
}

export async function clearDemoCatalogue(): Promise<number> {
  try {
    const q = query(collection(db, 'publicProducts'), where('isDemo', '==', true), limit(100));
    const snap = await getDocs(q);
    if (snap.empty) return 0;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => {
      batch.delete(doc(db, 'publicProducts', d.id));
      batch.delete(doc(db, 'privateProductCosts', d.id));
      batch.delete(doc(db, 'inventory', d.id));
    });
    await batch.commit();
    await updateDoc(doc(db, 'settings', 'store'), {
      demoMode: false,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    return snap.size;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'publicProducts');
  }
}

export interface SaveProductInput {
  id?: string;
  sku: string;
  name: string;
  nameKn?: string;
  categoryId: string;
  categoryName: string;
  categoryGroup: 'sarees' | 'kurtis' | 'dresses' | 'other';
  description?: string;
  descriptionKn?: string;
  fabric?: string;
  purchasePrice: number;
  sellingPrice: number;
  originalPrice?: number;
  availableQty: number;
  lowStockThreshold: number;
  colors: string[];
  sizes: string[];
  images: string[];
  swatchPalette?: string;
  weavePattern?: string;
  supplierName?: string;
  internalNotes?: string;
  isNewArrival: boolean;
  isFeatured: boolean;
  status: 'published' | 'draft' | 'out_of_stock' | 'archived';
  notifyCustomers?: boolean;
  recipientEstimate?: number;
}

export async function saveProductRecord(input: SaveProductInput, isEdit = false): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Owner authentication required');

  const productId = sanitizeId(input.id || input.sku || `WW-${Date.now()}`);
  const effectiveStatus =
    input.status === 'draft' || input.status === 'archived'
      ? input.status
      : input.availableQty <= 0
        ? 'out_of_stock'
        : 'published';

  try {
    const pubRef = doc(db, 'publicProducts', productId);
    const existingSnap = isEdit ? await getDoc(pubRef) : null;
    const prevData = existingSnap?.exists() ? (existingSnap.data() as PublicProduct) : null;

    const batch = writeBatch(db);
    const publicPayload: Record<string, unknown> = {
      id: productId,
      sku: input.sku.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
      name: input.name.slice(0, 160),
      nameKn: (input.nameKn || '').slice(0, 180),
      categoryId: sanitizeId(input.categoryId),
      categoryName: input.categoryName.slice(0, 80),
      categoryGroup: input.categoryGroup,
      description: (input.description || '').slice(0, 2000),
      descriptionKn: (input.descriptionKn || '').slice(0, 2000),
      fabric: (input.fabric || '').slice(0, 80),
      sellingPrice: Math.max(0, Number(input.sellingPrice)),
      availableQty: Math.max(0, Math.round(Number(input.availableQty))),
      reservedQty: prevData?.reservedQty ?? 0,
      lowStockThreshold: Math.max(0, Math.min(100, Number(input.lowStockThreshold || 2))),
      colors: input.colors.slice(0, 12),
      sizes: input.sizes.slice(0, 12),
      images: input.images.slice(0, 4),
      swatchPalette: (input.swatchPalette || 'maroon').slice(0, 40),
      weavePattern: (input.weavePattern || 'zari').slice(0, 40),
      isNewArrival: Boolean(input.isNewArrival),
      isFeatured: Boolean(input.isFeatured),
      isDemo: prevData?.isDemo ?? false,
      status: effectiveStatus,
      viewCount: prevData?.viewCount ?? 0,
      whatsappClicks: prevData?.whatsappClicks ?? 0,
      shareCount: prevData?.shareCount ?? 0,
      wishlistCount: prevData?.wishlistCount ?? 0,
      createdAt: prevData?.createdAt ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.originalPrice && input.originalPrice > input.sellingPrice) {
      publicPayload.originalPrice = Number(input.originalPrice);
    }

    batch.set(pubRef, publicPayload);
    batch.set(doc(db, 'privateProductCosts', productId), {
      productId,
      purchasePrice: Math.max(0, Number(input.purchasePrice)),
      supplierName: (input.supplierName || '').slice(0, 120),
      internalNotes: (input.internalNotes || '').slice(0, 500),
      updatedAt: serverTimestamp(),
    });
    if (isEdit) {
      const invRef = doc(db, 'inventory', productId);
      const invSnap = await getDoc(invRef);
      if (invSnap.exists()) {
        batch.update(invRef, {
          sku: publicPayload.sku,
          availableQty: publicPayload.availableQty,
          lowStockThreshold: publicPayload.lowStockThreshold,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(invRef, {
          productId,
          sku: publicPayload.sku,
          availableQty: publicPayload.availableQty,
          reservedQty: prevData?.reservedQty ?? 0,
          damagedQty: 0,
          soldTotalQty: 0,
          lowStockThreshold: publicPayload.lowStockThreshold,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      batch.set(doc(db, 'inventory', productId), {
        productId,
        sku: publicPayload.sku,
        availableQty: publicPayload.availableQty,
        reservedQty: 0,
        damagedQty: 0,
        soldTotalQty: 0,
        lowStockThreshold: publicPayload.lowStockThreshold,
        updatedAt: serverTimestamp(),
      });
    }

    if (!isEdit) {
      const hid = `hist_${Date.now()}`;
      batch.set(doc(db, 'inventoryHistory', hid), {
        id: hid,
        productId,
        productName: publicPayload.name,
        sku: publicPayload.sku,
        action: 'initial',
        delta: publicPayload.availableQty,
        previousQty: 0,
        newQty: publicPayload.availableQty,
        note: 'Product created',
        actorUid: uid,
        createdAt: serverTimestamp(),
      });
    }

    if (input.notifyCustomers && effectiveStatus === 'published') {
      const nid = `notif_${Date.now()}`;
      const audience: NotificationAudience =
        input.categoryGroup === 'sarees'
          ? 'sarees'
          : input.categoryGroup === 'kurtis'
            ? 'kurtis'
            : input.categoryGroup === 'dresses'
              ? 'dresses'
              : 'all';
      batch.set(doc(db, 'notifications', nid), {
        id: nid,
        title: `New Arrival: ${input.name}`,
        titleKn: `ಹೊಸ ಸಂಗ್ರಹ: ${input.nameKn || input.name}`,
        message: `Now available at ₹${input.sellingPrice}. Enquire on WhatsApp to reserve yours.`,
        messageKn: `ಈಗ ₹${input.sellingPrice} ಕ್ಕೆ ಲಭ್ಯವಿದೆ. ಕಾಯ್ದಿರಿಸಲು WhatsApp ನಲ್ಲಿ ಸಂದೇಶ ಕಳುಹಿಸಿ.`,
        audience,
        targetUrl: `/?product=${productId}`,
        status: 'sent',
        recipientEstimate: Math.max(0, Math.round(input.recipientEstimate ?? 0)),
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return productId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `publicProducts/${productId}`);
  }
}

export async function deleteProductRecord(productId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'publicProducts', productId));
    batch.delete(doc(db, 'privateProductCosts', productId));
    batch.delete(doc(db, 'inventory', productId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `publicProducts/${productId}`);
  }
}

/**
 * TRANSACTIONAL: Mark product sold, prevent negative stock, auto-hide when qty reaches 0,
 * preserve purchase & selling price snapshots inside sales ledger.
 */
export async function markProductSoldTx(params: {
  productId: string;
  quantity: number;
  sellingPriceOverride?: number;
  color?: string;
  size?: string;
  channel: SaleChannel;
  customerLabel?: string;
  note?: string;
}): Promise<Sale> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Owner authentication required');
  if (!Number.isFinite(params.quantity) || params.quantity <= 0) {
    throw new Error('Quantity must be at least 1');
  }

  const qty = Math.round(params.quantity);
  const saleId = `sale_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const historyId = `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  try {
    return await runTransaction(db, async (tx) => {
      const pubRef = doc(db, 'publicProducts', params.productId);
      const costRef = doc(db, 'privateProductCosts', params.productId);
      const invRef = doc(db, 'inventory', params.productId);

      const [pubSnap, costSnap, invSnap] = await Promise.all([
        tx.get(pubRef),
        tx.get(costRef),
        tx.get(invRef),
      ]);

      if (!pubSnap.exists()) throw new Error('Product not found');
      const product = pubSnap.data() as PublicProduct;
      const costData = costSnap.exists() ? (costSnap.data() as PrivateProductCost) : { purchasePrice: 0 };
      const invData = invSnap.exists()
        ? (invSnap.data() as InventoryRecord)
        : {
            productId: product.id,
            sku: product.sku,
            availableQty: product.availableQty,
            reservedQty: product.reservedQty ?? 0,
            damagedQty: 0,
            soldTotalQty: 0,
            lowStockThreshold: product.lowStockThreshold ?? 2,
          };

      if (invData.availableQty < qty) {
        throw new Error(`Insufficient stock. Only ${invData.availableQty} available.`);
      }

      const newQty = invData.availableQty - qty;
      const newStatus = newQty === 0 ? 'out_of_stock' : product.status === 'out_of_stock' ? 'published' : product.status;
      const sellingPriceAtSale = Number(params.sellingPriceOverride ?? product.sellingPrice);
      const purchasePriceAtSale = Number(costData.purchasePrice ?? 0);
      const revenue = sellingPriceAtSale * qty;
      const cost = purchasePriceAtSale * qty;
      const grossProfit = revenue - cost;
      const dateKey = getISTDateKey();

      tx.update(pubRef, {
        availableQty: newQty,
        status: newStatus,
        ...(newQty === 0 ? { isBackInStock: false } : {}),
        updatedAt: serverTimestamp(),
      });

      tx.set(invRef, {
        ...invData,
        availableQty: newQty,
        soldTotalQty: (invData.soldTotalQty || 0) + qty,
        updatedAt: serverTimestamp(),
      });

      const saleRecord: Sale = {
        id: saleId,
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        categoryName: product.categoryName || '',
        quantity: qty,
        color: params.color || product.colors[0] || '',
        size: params.size || product.sizes[0] || '',
        purchasePriceAtSale,
        sellingPriceAtSale,
        revenue,
        cost,
        grossProfit,
        channel: params.channel,
        status: 'completed',
        customerLabel: (params.customerLabel || '').slice(0, 100),
        note: (params.note || '').slice(0, 300),
        dateKey,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(doc(db, 'sales', saleId), saleRecord);
      tx.set(doc(db, 'inventoryHistory', historyId), {
        id: historyId,
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        action: 'sale',
        delta: -qty,
        previousQty: invData.availableQty,
        newQty,
        note: params.note || `Sold via ${params.channel}`,
        actorUid: uid,
        createdAt: serverTimestamp(),
      });

      return saleRecord;
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('Insufficient stock')) throw err;
    handleFirestoreError(err, OperationType.WRITE, `sales/${saleId}`);
  }
}

/**
 * TRANSACTIONAL: Restock, damage, or return adjustment.
 */
export async function adjustInventoryTx(params: {
  productId: string;
  action: 'restock' | 'damage' | 'return' | 'bulk_update';
  quantity: number;
  newSellingPrice?: number;
  note?: string;
  notifySubscribers?: boolean;
  recipientEstimate?: number;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Owner authentication required');
  const qty = Math.round(params.quantity);
  if (params.action === 'bulk_update' ? qty < 0 : qty <= 0) {
    throw new Error(params.action === 'bulk_update' ? 'Quantity cannot be negative' : 'Quantity must be at least 1');
  }

  const historyId = `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  let restockedName = '';
  try {
    await runTransaction(db, async (tx) => {
      const pubRef = doc(db, 'publicProducts', params.productId);
      const invRef = doc(db, 'inventory', params.productId);
      const [pubSnap, invSnap] = await Promise.all([tx.get(pubRef), tx.get(invRef)]);
      if (!pubSnap.exists()) throw new Error('Product not found');
      const product = pubSnap.data() as PublicProduct;
      restockedName = product.name;
      const invData = invSnap.exists()
        ? (invSnap.data() as InventoryRecord)
        : {
            productId: product.id,
            sku: product.sku,
            availableQty: product.availableQty,
            reservedQty: 0,
            damagedQty: 0,
            soldTotalQty: 0,
            lowStockThreshold: product.lowStockThreshold ?? 2,
          };

      let newQty = invData.availableQty;
      let delta = 0;
      let damagedQty = invData.damagedQty || 0;

      if (params.action === 'restock' || params.action === 'return') {
        newQty += qty;
        delta = qty;
      } else if (params.action === 'damage') {
        if (invData.availableQty < qty) throw new Error('Damaged quantity exceeds available stock.');
        newQty -= qty;
        delta = -qty;
        damagedQty += qty;
      } else if (params.action === 'bulk_update') {
        delta = qty - invData.availableQty;
        newQty = qty;
      }

      const newStatus =
        newQty === 0
          ? 'out_of_stock'
          : params.action === 'restock' || product.status === 'out_of_stock'
            ? 'published'
            : product.status;

      const pubPatch: Record<string, unknown> = {
        availableQty: newQty,
        status: newStatus,
        updatedAt: serverTimestamp(),
      };
      if (params.action === 'restock') {
        pubPatch.isBackInStock = true;
        pubPatch.restockedAt = serverTimestamp();
        if (params.newSellingPrice && Number.isFinite(params.newSellingPrice) && params.newSellingPrice > 0) {
          pubPatch.sellingPrice = Number(params.newSellingPrice);
        }
      } else if (newQty === 0) {
        pubPatch.isBackInStock = false;
      }

      tx.update(pubRef, pubPatch);
      tx.set(invRef, {
        ...invData,
        availableQty: newQty,
        damagedQty,
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, 'inventoryHistory', historyId), {
        id: historyId,
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        action: params.action,
        delta,
        previousQty: invData.availableQty,
        newQty,
        note:
          params.note ||
          (params.action === 'restock' && params.newSellingPrice
            ? `Restocked at ₹${params.newSellingPrice}`
            : params.action),
        actorUid: uid,
        createdAt: serverTimestamp(),
      });
    });

    if (params.notifySubscribers && params.action === 'restock') {
      const nid = `notif_${Date.now()}`;
      await setDoc(doc(db, 'notifications', nid), {
        id: nid,
        title: restockedName ? `Back in Stock: ${restockedName}` : 'Back in Stock!',
        titleKn: restockedName ? `ಮತ್ತೆ ಲಭ್ಯವಿದೆ: ${restockedName}` : 'ಮತ್ತೆ ದಾಸ್ತಾನಿನಲ್ಲಿದೆ!',
        message: restockedName
          ? `${restockedName} has just been restocked. Enquire on WhatsApp before it sells out.`
          : 'A popular piece has just been restocked. Enquire on WhatsApp before it sells out.',
        messageKn: 'ಜನಪ್ರಿಯ ಉಡುಪು ಮತ್ತೆ ಲಭ್ಯವಿದೆ. WhatsApp ನಲ್ಲಿ ಈಗಲೇ ವಿಚಾರಿಸಿ.',
        audience: 'restocked',
        targetUrl: `/?product=${params.productId}`,
        status: 'sent',
        recipientEstimate: Math.max(0, Math.round(params.recipientEstimate ?? 0)),
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('exceeds available stock')) throw err;
    handleFirestoreError(err, OperationType.WRITE, `inventory/${params.productId}`);
  }
}

/**
 * Toggle product visibility on the public storefront (Hide -> archived, Show -> published or out_of_stock).
 */
export async function toggleProductVisibilityTx(productId: string, hide: boolean): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Owner authentication required');
  try {
    await runTransaction(db, async (tx) => {
      const pubRef = doc(db, 'publicProducts', productId);
      const snap = await tx.get(pubRef);
      if (!snap.exists()) throw new Error('Product not found');
      const product = snap.data() as PublicProduct;
      const nextStatus = hide
        ? 'archived'
        : product.availableQty > 0
          ? 'published'
          : 'out_of_stock';
      tx.update(pubRef, {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `publicProducts/${productId}`);
  }
}

/**
 * TRANSACTIONAL: Cancel or return a completed sale and restore stock.
 */
export async function reverseSaleTx(sale: Sale, newStatus: 'cancelled' | 'returned'): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Owner authentication required');

  const historyId = `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await runTransaction(db, async (tx) => {
      const saleRef = doc(db, 'sales', sale.id);
      const pubRef = doc(db, 'publicProducts', sale.productId);
      const invRef = doc(db, 'inventory', sale.productId);

      const [saleSnap, pubSnap, invSnap] = await Promise.all([
        tx.get(saleRef),
        tx.get(pubRef),
        tx.get(invRef),
      ]);
      if (!saleSnap.exists()) throw new Error('Sale record not found');
      if (saleSnap.data().status !== 'completed') throw new Error('Sale was already reversed');

      tx.update(saleRef, {
        status: newStatus,
        note: `${sale.note ? sale.note + ' · ' : ''}Marked ${newStatus}`,
        updatedAt: serverTimestamp(),
      });

      if (pubSnap.exists() && invSnap.exists()) {
        const product = pubSnap.data() as PublicProduct;
        const inv = invSnap.data() as InventoryRecord;
        const newQty = inv.availableQty + sale.quantity;
        tx.update(pubRef, {
          availableQty: newQty,
          status: product.status === 'out_of_stock' ? 'published' : product.status,
          updatedAt: serverTimestamp(),
        });
        tx.update(invRef, {
          availableQty: newQty,
          soldTotalQty: Math.max(0, (inv.soldTotalQty || 0) - sale.quantity),
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'inventoryHistory', historyId), {
          id: historyId,
          productId: sale.productId,
          productName: sale.productName,
          sku: sale.sku,
          action: newStatus === 'cancelled' ? 'cancel_sale' : 'return',
          delta: sale.quantity,
          previousQty: inv.availableQty,
          newQty,
          note: `Sale ${sale.id} ${newStatus}`,
          actorUid: uid,
          createdAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `sales/${sale.id}`);
  }
}

export async function createReservation(params: {
  product: PublicProduct;
  quantity: number;
  customerLabel: string;
  hoursValid: number;
  note?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Owner authentication required');
  const id = `res_${Date.now()}`;
  const expiresAt = Timestamp.fromDate(new Date(Date.now() + params.hoursValid * 3600 * 1000));
  try {
    await setDoc(doc(db, 'reservations', id), {
      id,
      productId: params.product.id,
      productName: params.product.name,
      quantity: Math.max(1, Math.round(params.quantity)),
      customerLabel: params.customerLabel.slice(0, 100),
      note: (params.note || '').slice(0, 240),
      status: 'active',
      expiresAt,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reservations/${id}`);
  }
}

export async function updateReservationStatus(
  id: string,
  status: Reservation['status'],
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reservations', id), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reservations/${id}`);
  }
}

export async function deleteReservation(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'reservations', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `reservations/${id}`);
  }
}

export async function saveExpense(input: {
  title: string;
  category: Expense['category'];
  amount: number;
  note?: string;
  dateKey?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Owner authentication required');
  const id = `exp_${Date.now()}`;
  try {
    await setDoc(doc(db, 'expenses', id), {
      id,
      title: input.title.slice(0, 140),
      category: input.category,
      amount: Math.max(1, Number(input.amount)),
      note: (input.note || '').slice(0, 300),
      dateKey: input.dateKey || getISTDateKey(),
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `expenses/${id}`);
  }
}

export async function deleteExpense(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'expenses', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `expenses/${id}`);
  }
}

export async function saveCategory(cat: Partial<Category> & { name: string; group: Category['group'] }): Promise<void> {
  const id = sanitizeId(cat.id || cat.name.toLowerCase().replace(/\s+/g, '-'));
  const slug = id.toLowerCase();
  try {
    const ref = doc(db, 'categories', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: cat.name.slice(0, 80),
        nameKn: (cat.nameKn || '').slice(0, 100),
        slug,
        description: (cat.description || '').slice(0, 300),
        sortOrder: Number(cat.sortOrder ?? snap.data().sortOrder ?? 10),
        group: cat.group,
        isActive: cat.isActive ?? true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        name: cat.name.slice(0, 80),
        nameKn: (cat.nameKn || '').slice(0, 100),
        slug,
        description: (cat.description || '').slice(0, 300),
        sortOrder: Number(cat.sortOrder ?? 20),
        group: cat.group,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `categories/${id}`);
  }
}

export async function deleteCategory(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `categories/${id}`);
  }
}

export async function subscribeStockAlerts(params: {
  channel: NotificationChannel;
  contactValue?: string;
  preferences: string[];
  language: Language;
}): Promise<string> {
  const id = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'notificationSubscribers', id), {
      id,
      consentGiven: true,
      channel: params.channel,
      contactValue: (params.contactValue || '').slice(0, 200),
      preferences: params.preferences.length > 0 ? params.preferences.slice(0, 8) : ['all'],
      language: params.language,
      active: true,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notificationSubscribers/${id}`);
  }
}

export async function createNotificationCampaign(params: {
  title: string;
  titleKn?: string;
  message: string;
  messageKn?: string;
  audience: NotificationAudience;
  status: 'draft' | 'scheduled' | 'sent';
  scheduledFor?: string;
  recipientEstimate: number;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Owner authentication required');
  const id = `notif_${Date.now()}`;
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      title: params.title.slice(0, 140),
      titleKn: (params.titleKn || '').slice(0, 160),
      message: params.message.slice(0, 500),
      messageKn: (params.messageKn || '').slice(0, 500),
      audience: params.audience,
      targetUrl: '/',
      status: params.status,
      scheduledFor: (params.scheduledFor || '').slice(0, 40),
      recipientEstimate: Math.max(0, Math.round(params.recipientEstimate)),
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function deleteNotificationCampaign(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `notifications/${id}`);
  }
}

export async function markNotificationSent(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { status: 'sent' });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function deleteSubscriber(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notificationSubscribers', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `notificationSubscribers/${id}`);
  }
}

export async function toggleSubscriberActive(id: string, active: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'notificationSubscribers', id), { active });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notificationSubscribers/${id}`);
  }
}

/**
 * Privacy-conscious anonymous event logger (no PII, never blocks UI).
 */
export async function trackAnonymousEvent(
  type: 'visit' | 'productView' | 'whatsappClick' | 'share' | 'wishlist',
  productId?: string,
): Promise<void> {
  const dateKey = getISTDateKey();
  let isReturning = false;
  try {
    isReturning = localStorage.getItem('ww_visitor_seen') === '1';
    if (type === 'visit') {
      if (!localStorage.getItem('ww_anon_id')) {
        localStorage.setItem('ww_anon_id', `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`);
      }
      localStorage.setItem('ww_visitor_seen', '1');
    }
  } catch {
    isReturning = false;
  }
  const refSource =
    document.referrer.toLowerCase().includes('instagram')
      ? 'instagramReferrals'
      : document.referrer.toLowerCase().includes('whatsapp') || window.location.search.includes('ref=wa')
        ? 'whatsappReferrals'
        : 'directReferrals';

  // Update public product counter strictly by +1 if published & persisted
  if (productId && type !== 'visit') {
    const fieldMap = {
      productView: 'viewCount',
      whatsappClick: 'whatsappClicks',
      share: 'shareCount',
      wishlist: 'wishlistCount',
    } as const;
    const field = fieldMap[type];
    updateDoc(doc(db, 'publicProducts', productId), {
      [field]: increment(1),
      updatedAt: serverTimestamp(),
    }).catch(() => {});

    const pvRef = doc(db, 'productViews', productId);
    const pvField =
      type === 'productView'
        ? 'views'
        : type === 'whatsappClick'
          ? 'whatsappClicks'
          : type === 'share'
            ? 'shares'
            : 'wishlistAdds';
    updateDoc(pvRef, {
      [pvField]: increment(1),
      updatedAt: serverTimestamp(),
    }).catch(() => {
      setDoc(pvRef, {
        productId,
        views: type === 'productView' ? 1 : 0,
        whatsappClicks: type === 'whatsappClick' ? 1 : 0,
        shares: type === 'share' ? 1 : 0,
        wishlistAdds: type === 'wishlist' ? 1 : 0,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    });
  }

  // Update daily analytics aggregate safely
  const dayRef = doc(db, 'analytics', dateKey);
  const deltaPayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (type === 'visit') {
    deltaPayload.visitors = increment(1);
    deltaPayload.pageViews = increment(1);
    if (isReturning) deltaPayload.returningVisitors = increment(1);
    deltaPayload[refSource] = increment(1);
  } else if (type === 'productView') {
    deltaPayload.productViews = increment(1);
    deltaPayload.pageViews = increment(1);
  } else if (type === 'whatsappClick') {
    deltaPayload.whatsappClicks = increment(1);
  } else if (type === 'share') {
    deltaPayload.shares = increment(1);
  } else if (type === 'wishlist') {
    deltaPayload.wishlistAdds = increment(1);
  }

  updateDoc(dayRef, deltaPayload).catch(() => {
    setDoc(dayRef, {
      dateKey,
      visitors: type === 'visit' ? 1 : 0,
      returningVisitors: type === 'visit' && isReturning ? 1 : 0,
      pageViews: type === 'visit' || type === 'productView' ? 1 : 0,
      productViews: type === 'productView' ? 1 : 0,
      whatsappClicks: type === 'whatsappClick' ? 1 : 0,
      shares: type === 'share' ? 1 : 0,
      wishlistAdds: type === 'wishlist' ? 1 : 0,
      instagramReferrals: type === 'visit' && refSource === 'instagramReferrals' ? 1 : 0,
      whatsappReferrals: type === 'visit' && refSource === 'whatsappReferrals' ? 1 : 0,
      directReferrals: type === 'visit' && refSource === 'directReferrals' ? 1 : 0,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  });
}
