/**
 * Automated inventory, SKU, profit, subscriber-targeting, and access-control test suite.
 * Run with: npx tsx --test tests/inventory.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

interface ProductState {
  id: string;
  sku: string;
  availableQty: number;
  reservedQty: number;
  damagedQty: number;
  soldTotalQty: number;
  lowStockThreshold: number;
  status: 'published' | 'draft' | 'out_of_stock' | 'archived';
}

interface SaleInput {
  purchasePrice: number;
  sellingPrice: number;
  quantity: number;
}

interface Subscriber {
  id: string;
  active: boolean;
  preferences: string[];
}

const OWNER_EMAIL = 'krullas2006@gmail.com';

function applySale(product: ProductState, sale: SaleInput) {
  if (sale.quantity <= 0) throw new Error('Quantity must be positive');
  if (sale.quantity > product.availableQty) throw new Error('Insufficient stock');

  const newQty = product.availableQty - sale.quantity;
  const revenue = sale.sellingPrice * sale.quantity;
  const cost = sale.purchasePrice * sale.quantity;
  const grossProfit = revenue - cost;

  const updatedProduct: ProductState = {
    ...product,
    availableQty: newQty,
    soldTotalQty: product.soldTotalQty + sale.quantity,
    status: newQty === 0 ? 'out_of_stock' : product.status,
  };

  return { updatedProduct, revenue, cost, grossProfit };
}

function reverseSale(product: ProductState, qty: number): ProductState {
  const newQty = product.availableQty + qty;
  return {
    ...product,
    availableQty: newQty,
    soldTotalQty: Math.max(0, product.soldTotalQty - qty),
    status: product.status === 'out_of_stock' && newQty > 0 ? 'published' : product.status,
  };
}

function applyRestock(product: ProductState, qty: number): ProductState {
  if (qty <= 0) throw new Error('Restock quantity must be positive');
  const newQty = product.availableQty + qty;
  return {
    ...product,
    availableQty: newQty,
    status: newQty > 0 && product.status === 'out_of_stock' ? 'published' : product.status,
  };
}

function applyBulkUpdate(product: ProductState, exactQty: number): ProductState {
  if (exactQty < 0) throw new Error('Quantity cannot be negative');
  return {
    ...product,
    availableQty: exactQty,
    status: exactQty === 0 ? 'out_of_stock' : product.status === 'out_of_stock' ? 'published' : product.status,
  };
}

function isLowStock(product: ProductState): boolean {
  return product.availableQty > 0 && product.availableQty <= product.lowStockThreshold;
}

function isPubliclyVisible(product: ProductState): boolean {
  return product.status === 'published' && product.availableQty > 0;
}

function generateNextSku(existing: { sku: string }[]): string {
  let maxNum = 0;
  for (const p of existing) {
    const match = /(\d+)$/.exec(p.sku || '');
    if (match) {
      const n = parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `WW${String(maxNum + 1).padStart(3, '0')}`;
}

function countMatchingSubscribers(subscribers: Subscriber[], audience: string): number {
  const target = audience === 'other' ? 'all' : audience;
  return subscribers.filter((s) => {
    if (!s.active) return false;
    if (target === 'all') return true;
    return s.preferences.includes('all') || s.preferences.includes(target);
  }).length;
}

function isAuthorizedOwner(email: string | null | undefined, emailVerified: boolean): boolean {
  return Boolean(emailVerified && email && email.toLowerCase() === OWNER_EMAIL.toLowerCase());
}

function calculateNetProfit(sales: { grossProfit: number; status: 'completed' | 'cancelled' }[], expenses: number[]): number {
  const gross = sales.filter((s) => s.status === 'completed').reduce((a, s) => a + s.grossProfit, 0);
  const exp = expenses.reduce((a, e) => a + e, 0);
  return gross - exp;
}

test('full lifecycle: add 5 pieces -> sell all 5 -> auto-hide -> restock 10 -> visible again', () => {
  const added: ProductState = {
    id: 'WW099',
    sku: 'WW099',
    availableQty: 5,
    reservedQty: 0,
    damagedQty: 0,
    soldTotalQty: 0,
    lowStockThreshold: 2,
    status: 'published',
  };
  assert.equal(isPubliclyVisible(added), true);

  const soldOut = applySale(added, { purchasePrice: 1000, sellingPrice: 1850, quantity: 5 });
  assert.equal(soldOut.updatedProduct.availableQty, 0);
  assert.equal(soldOut.updatedProduct.soldTotalQty, 5);
  assert.equal(soldOut.updatedProduct.status, 'out_of_stock');
  assert.equal(isPubliclyVisible(soldOut.updatedProduct), false);
  assert.equal(soldOut.revenue, 9250);
  assert.equal(soldOut.cost, 5000);
  assert.equal(soldOut.grossProfit, 4250);

  const restocked = applyRestock(soldOut.updatedProduct, 10);
  assert.equal(restocked.availableQty, 10);
  assert.equal(restocked.status, 'published');
  assert.equal(isPubliclyVisible(restocked), true);
  assert.equal(restocked.soldTotalQty, 5);
});

test('marks partial sale accurately and checks low-stock threshold', () => {
  const initial: ProductState = {
    id: 'WW001',
    sku: 'WW001',
    availableQty: 4,
    reservedQty: 0,
    damagedQty: 0,
    soldTotalQty: 0,
    lowStockThreshold: 2,
    status: 'published',
  };
  assert.equal(isLowStock(initial), false);
  const result = applySale(initial, { purchasePrice: 500, sellingPrice: 750, quantity: 2 });
  assert.equal(result.updatedProduct.availableQty, 2);
  assert.equal(result.revenue, 1500);
  assert.equal(result.grossProfit, 500);
  assert.equal(isLowStock(result.updatedProduct), true);
});

test('prevents negative stock on oversell', () => {
  const initial: ProductState = {
    id: 'WW002',
    sku: 'WW002',
    availableQty: 1,
    reservedQty: 0,
    damagedQty: 0,
    soldTotalQty: 0,
    lowStockThreshold: 2,
    status: 'published',
  };
  assert.throws(
    () => applySale(initial, { purchasePrice: 400, sellingPrice: 899, quantity: 2 }),
    /Insufficient stock/,
  );
});

test('reversing a cancelled sale restores stock and re-publishes out-of-stock item', () => {
  const soldOut: ProductState = {
    id: 'WW003',
    sku: 'WW003',
    availableQty: 0,
    reservedQty: 0,
    damagedQty: 0,
    soldTotalQty: 3,
    lowStockThreshold: 1,
    status: 'out_of_stock',
  };
  const restored = reverseSale(soldOut, 1);
  assert.equal(restored.availableQty, 1);
  assert.equal(restored.soldTotalQty, 2);
  assert.equal(restored.status, 'published');
  assert.equal(isPubliclyVisible(restored), true);
});

test('bulk stock update supports zero and hides product cleanly', () => {
  const initial: ProductState = {
    id: 'WW004',
    sku: 'WW004',
    availableQty: 6,
    reservedQty: 0,
    damagedQty: 1,
    soldTotalQty: 4,
    lowStockThreshold: 2,
    status: 'published',
  };
  const zeroed = applyBulkUpdate(initial, 0);
  assert.equal(zeroed.availableQty, 0);
  assert.equal(zeroed.status, 'out_of_stock');
  assert.equal(zeroed.damagedQty, 1);
  assert.equal(zeroed.soldTotalQty, 4);

  const restored = applyBulkUpdate(zeroed, 8);
  assert.equal(restored.availableQty, 8);
  assert.equal(restored.status, 'published');
  assert.throws(() => applyBulkUpdate(restored, -1), /cannot be negative/);
});

test('generateNextSku avoids collisions after deletions', () => {
  const productsAfterDeletion = [{ sku: 'WW001' }, { sku: 'WW004' }, { sku: 'WW012' }];
  assert.equal(generateNextSku(productsAfterDeletion), 'WW013');
  assert.equal(generateNextSku([]), 'WW001');
});

test('calculates net profit accurately excluding cancelled sales and subtracting expenses', () => {
  const net = calculateNetProfit(
    [
      { grossProfit: 1200, status: 'completed' },
      { grossProfit: 800, status: 'cancelled' },
      { grossProfit: 950, status: 'completed' },
    ],
    [250, 150],
  );
  assert.equal(net, 1750);
});

test('matches active subscribed customers by audience segment accurately', () => {
  const subs: Subscriber[] = [
    { id: 's1', active: true, preferences: ['all'] },
    { id: 's2', active: true, preferences: ['sarees', 'restocked'] },
    { id: 's3', active: false, preferences: ['sarees'] },
    { id: 's4', active: true, preferences: ['kurtis'] },
  ];
  assert.equal(countMatchingSubscribers(subs, 'all'), 3);
  assert.equal(countMatchingSubscribers(subs, 'sarees'), 2);
  assert.equal(countMatchingSubscribers(subs, 'kurtis'), 2);
  assert.equal(countMatchingSubscribers(subs, 'restocked'), 2);
});

test('rejects unauthorized or unverified emails from owner dashboard', () => {
  assert.equal(isAuthorizedOwner('krullas2006@gmail.com', true), true);
  assert.equal(isAuthorizedOwner('KRULLAS2006@GMAIL.COM', true), true);
  assert.equal(isAuthorizedOwner('krullas2006@gmail.com', false), false);
  assert.equal(isAuthorizedOwner('customer@example.com', true), false);
  assert.equal(isAuthorizedOwner(null, true), false);
});
