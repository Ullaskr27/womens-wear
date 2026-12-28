export type Language = 'en' | 'kn';
export type CategoryGroup = 'sarees' | 'kurtis' | 'dresses' | 'other';
export type ProductStatus = 'published' | 'draft' | 'out_of_stock' | 'archived';
export type SaleChannel = 'whatsapp' | 'walk_in' | 'instagram' | 'offline';
export type SaleStatus = 'completed' | 'cancelled' | 'returned';
export type ExpenseCategory = 'purchase' | 'packaging' | 'delivery' | 'marketing' | 'other';
export type NotificationAudience = 'all' | 'sarees' | 'dresses' | 'kurtis' | 'restocked' | 'offers';
export type NotificationChannel = 'web_push' | 'email' | 'whatsapp_opt_in';
export type InventoryAction =
  | 'initial'
  | 'sale'
  | 'restock'
  | 'damage'
  | 'return'
  | 'reserve'
  | 'release'
  | 'cancel_sale'
  | 'bulk_update';

export interface StoreSettings {
  businessName: string;
  businessNameKn?: string;
  tagline?: string;
  taglineKn?: string;
  logoText?: string;
  logoUrl?: string;
  heroImageUrl?: string;
  heroHeadline?: string;
  heroHeadlineKn?: string;
  heroSubtitle?: string;
  heroSubtitleKn?: string;
  whatsappNumber: string;
  contactPhone?: string;
  secondaryPhone?: string;
  mapsUrl?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  location?: string;
  locationKn?: string;
  openingHours?: string;
  announcementText?: string;
  announcementTextKn?: string;
  announcementEnabled?: boolean;
  primaryColor?: string;
  accentColor?: string;
  lowStockThreshold: number;
  defaultLanguage: Language;
  demoMode?: boolean;
  whatsappApiEnabled?: boolean;
  emailAlertsEnabled?: boolean;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  nameKn?: string;
  slug: string;
  description?: string;
  descriptionKn?: string;
  sortOrder: number;
  group: CategoryGroup;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicProduct {
  id: string;
  sku: string;
  name: string;
  nameKn?: string;
  categoryId: string;
  categoryName?: string;
  categoryGroup: CategoryGroup;
  description?: string;
  descriptionKn?: string;
  fabric?: string;
  sellingPrice: number;
  originalPrice?: number;
  availableQty: number;
  reservedQty?: number;
  lowStockThreshold?: number;
  colors: string[];
  sizes: string[];
  images: string[];
  swatchPalette?: string;
  weavePattern?: string;
  isNewArrival: boolean;
  isFeatured: boolean;
  isBackInStock?: boolean;
  restockedAt?: unknown;
  isDemo?: boolean;
  status: ProductStatus;
  viewCount: number;
  whatsappClicks: number;
  shareCount: number;
  wishlistCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivateProductCost {
  productId: string;
  purchasePrice: number;
  supplierName?: string;
  internalNotes?: string;
  updatedAt?: unknown;
}

export interface InventoryRecord {
  productId: string;
  sku: string;
  availableQty: number;
  reservedQty: number;
  damagedQty: number;
  soldTotalQty: number;
  lowStockThreshold: number;
  updatedAt?: unknown;
}

export interface InventoryHistory {
  id: string;
  productId: string;
  productName?: string;
  sku?: string;
  action: InventoryAction;
  delta: number;
  previousQty: number;
  newQty: number;
  note?: string;
  actorUid: string;
  createdAt?: unknown;
}

export interface Sale {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  categoryName?: string;
  quantity: number;
  color?: string;
  size?: string;
  purchasePriceAtSale: number;
  sellingPriceAtSale: number;
  revenue: number;
  cost: number;
  grossProfit: number;
  channel?: SaleChannel;
  status: SaleStatus;
  customerLabel?: string;
  note?: string;
  dateKey: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Expense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  note?: string;
  dateKey: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface Reservation {
  id: string;
  productId: string;
  productName?: string;
  quantity: number;
  customerLabel: string;
  note?: string;
  status: 'active' | 'expired' | 'converted' | 'released';
  expiresAt: unknown;
  createdBy: string;
  createdAt?: unknown;
}

export interface DailyAnalytics {
  dateKey: string;
  visitors: number;
  returningVisitors: number;
  pageViews: number;
  productViews: number;
  whatsappClicks: number;
  shares: number;
  wishlistAdds: number;
  instagramReferrals?: number;
  whatsappReferrals?: number;
  directReferrals?: number;
  updatedAt?: unknown;
}

export interface NotificationSubscriber {
  id: string;
  consentGiven: boolean;
  channel: NotificationChannel;
  contactValue?: string;
  preferences: string[];
  language?: Language;
  active: boolean;
  createdAt?: unknown;
}

export interface NotificationCampaign {
  id: string;
  title: string;
  titleKn?: string;
  message: string;
  messageKn?: string;
  audience: NotificationAudience;
  targetUrl?: string;
  status: 'draft' | 'scheduled' | 'sent';
  scheduledFor?: string;
  recipientEstimate: number;
  createdBy: string;
  createdAt?: unknown;
}

export type OwnerSection =
  | 'overview'
  | 'products'
  | 'sold-out'
  | 'add-product'
  | 'inventory'
  | 'categories'
  | 'sales'
  | 'expenses'
  | 'analytics'
  | 'notifications'
  | 'qrcodes'
  | 'reports'
  | 'settings';
