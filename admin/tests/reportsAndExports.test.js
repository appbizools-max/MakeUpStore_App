import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractHistoricalTransactions,
  buildProductReportRows,
  buildProductCustomerHistory,
  buildCustomerReportRows,
  buildEmployeePerformanceRows,
  buildProductPerformance,
  buildTelHref,
  buildWhatsAppHref,
  formatPhoneForRole,
  canViewCustomerPhone,
  resolveReportDateRange,
  toISTDateString
} from '../src/services/reportsService.js';
import { sanitizeExportCell } from '../src/services/reportExportService.js';

const SAMPLE_PRODUCTS = [
  { id: 'p1', name: 'Salbeau Matte Shampoo', sku: 'SH-01', barcode: '890111', category: 'Hair', brand: 'Salbeau', generalPrice: 300, followup_interval_days: 30, enabled: true, status: 'published' },
  { id: 'p2', name: 'Velvet Lip Tint', sku: 'LIP-02', barcode: '890222', category: 'Lips', brand: 'Salbeau', generalPrice: 500, followup_interval_days: 45, enabled: true, status: 'published' },
  { id: 'p3', name: 'Unsold Serum', sku: 'SER-03', barcode: '890333', category: 'Skin', brand: 'Salbeau', generalPrice: 800, enabled: true, status: 'published' }
];

// Note: Historical order unitPrice is ₹250 for p1 (even though current catalog price is ₹300)
const SAMPLE_ORDERS = [
  {
    id: 'ORD-101',
    userId: 'cust_1',
    userName: 'Rahul',
    phone: '9876543210',
    status: 'delivered',
    paymentStatus: 'paid',
    date: '2026-11-10T10:00:00.000Z',
    items: [
      { product: { id: 'p1', name: 'Salbeau Matte Shampoo', sku: 'SH-01' }, quantity: 2, unitPrice: 250, status: 'delivered' }
    ]
  },
  {
    id: 'ORD-102',
    userId: 'cust_1',
    userName: 'Rahul',
    phone: '9876543210',
    status: 'delivered',
    paymentStatus: 'paid',
    date: '2026-11-20T10:00:00.000Z',
    items: [
      { product: { id: 'p1', name: 'Salbeau Matte Shampoo', sku: 'SH-01' }, quantity: 3, unitPrice: 230, status: 'delivered' },
      { product: { id: 'p2', name: 'Velvet Lip Tint', sku: 'LIP-02' }, quantity: 1, unitPrice: 450, status: 'delivered' }
    ]
  },
  {
    id: 'ORD-103',
    userId: 'cust_2',
    userName: 'Priya',
    phone: '9123456789',
    status: 'cancelled',
    paymentStatus: 'pending',
    date: '2026-11-21T10:00:00.000Z',
    items: [
      { product: { id: 'p1', name: 'Salbeau Matte Shampoo', sku: 'SH-01' }, quantity: 5, unitPrice: 250, status: 'cancelled' }
    ]
  }
];

describe('Salbeau Reports & Exports Enterprise Suite', () => {
  it('1. Historical Sales Accuracy: preserves unitPrice at purchase (not current catalog price)', () => {
    const txs = extractHistoricalTransactions(SAMPLE_ORDERS, SAMPLE_PRODUCTS);
    const p1Txs = txs.filter(t => t.productId === 'p1' && t.orderStatus !== 'cancelled');
    assert.equal(p1Txs.length, 2);
    const totalRevenue = p1Txs.reduce((s, t) => s + t.lineTotal, 0);
    // 2 * 250 + 3 * 230 = 500 + 690 = 1190 (NOT 5 * 300 = 1500)
    assert.equal(totalRevenue, 1190);
  });

  it('2. Product Reports: calculates qty sold, orders, customers, and excludes cancelled orders', () => {
    const txs = extractHistoricalTransactions(SAMPLE_ORDERS, SAMPLE_PRODUCTS);
    const rows = buildProductReportRows(SAMPLE_PRODUCTS, txs, null);
    const p1 = rows.find(r => r.productId === 'p1');
    assert.equal(p1.totalQuantitySold, 5);
    assert.equal(p1.totalOrders, 2);
    assert.equal(p1.totalCustomers, 1);
    assert.equal(p1.totalRevenue, 1190);
  });

  it('3. Product-Wise Customer History & Smart Repeat Interval', () => {
    const txs = extractHistoricalTransactions(SAMPLE_ORDERS, SAMPLE_PRODUCTS);
    const custs = buildProductCustomerHistory('p1', txs, SAMPLE_PRODUCTS[0], 30, new Map());
    assert.equal(custs.length, 1);
    assert.equal(custs[0].customerName, 'Rahul');
    assert.equal(custs[0].totalQuantityPurchased, 5);
    assert.equal(custs[0].numberOfPurchases, 2);
    assert.equal(custs[0].lastPurchasedQuantity, 3);
    assert.equal(custs[0].lastPurchasedPrice, 230);
    assert.equal(custs[0].hasRepeatPurchase, true);
    // 20 Nov + 30 days = 20 Dec
    assert.equal(custs[0].followupDueDate, '2026-12-20');
  });

  it('4. Customer Reports: lifetime spending & order counts', () => {
    const txs = extractHistoricalTransactions(SAMPLE_ORDERS, SAMPLE_PRODUCTS);
    const custRows = buildCustomerReportRows([], txs, null);
    const rahul = custRows.find(c => c.customerId === 'cust_1');
    assert.equal(rahul.totalOrders, 2);
    assert.equal(rahul.totalProductsPurchased, 2);
    assert.equal(rahul.totalQuantityPurchased, 6);
    assert.equal(rahul.totalAmountSpent, 1640); // 1190 + 450
  });

  it('5. Employee Reports: exact packing/dispatch/delivery attribution without double counting', () => {
    const employees = [
      { id: 'emp_1', name: 'Amit', role: 'Packer' },
      { id: 'emp_2', name: 'Suresh', role: 'Delivery Partner' }
    ];
    const activities = [
      { id: 'a1', order_id: 'ORD-101', employee_id: 'emp_1', employee_name: 'Amit', activity_type: 'packing', product_id: 'p1', quantity: 2, activity_at: '2026-11-10T10:30:00Z' },
      // Duplicate activity log for same employee/order/type/product should be deduplicated
      { id: 'a1_dup', order_id: 'ORD-101', employee_id: 'emp_1', employee_name: 'Amit', activity_type: 'packing', product_id: 'p1', quantity: 2, activity_at: '2026-11-10T10:35:00Z' },
      { id: 'a2', order_id: 'ORD-101', employee_id: 'emp_2', employee_name: 'Suresh', activity_type: 'delivery', product_id: 'p1', customer_id: 'cust_1', quantity: 2, activity_at: '2026-11-10T15:00:00Z' }
    ];
    const rows = buildEmployeePerformanceRows(employees, activities, [], null);
    const amit = rows.find(r => r.employeeId === 'emp_1');
    const suresh = rows.find(r => r.employeeId === 'emp_2');
    assert.equal(amit.ordersPacked, 1);
    assert.equal(amit.quantityPacked, 2);
    assert.equal(amit.ordersDelivered, 0);
    assert.equal(suresh.ordersDelivered, 1);
    assert.equal(suresh.quantityDelivered, 2);
    assert.equal(suresh.customersServed, 1);
  });

  it('6. Product Performance: classifies Best Sellers, Low Sellers, and No Sales', () => {
    const txs = extractHistoricalTransactions(SAMPLE_ORDERS, SAMPLE_PRODUCTS);
    const perf = buildProductPerformance(SAMPLE_PRODUCTS, txs, null);
    assert.equal(perf.bestSellers[0].productId, 'p1');
    assert.equal(perf.lowSellers[0].productId, 'p2');
    assert.equal(perf.noSales.length, 1);
    assert.equal(perf.noSales[0].productId, 'p3');
  });

  it('7. Call/WhatsApp links, Phone RBAC Masking, Date Presets & CWE-1236 Export Sanitization', () => {
    assert.equal(buildTelHref('9876543210'), 'tel:9876543210');
    assert.match(buildWhatsAppHref('9876543210', 'Hi'), /^https:\/\/wa\.me\/919876543210\?text=Hi$/);
    assert.equal(formatPhoneForRole('9876543210', false), '******3210');
    assert.equal(canViewCustomerPhone({ isEmployee: true, permissions: { reports: { enabled: true, actions: { view_customer_phone: false } } } }), false);
    assert.equal(sanitizeExportCell('=CMD()'), "'=CMD()");
    const range = resolveReportDateRange('last_7_days');
    assert.ok(range.startMs < range.endMs);
    assert.ok(toISTDateString(new Date()).length === 10);
  });
});
