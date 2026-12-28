/**
 * Salbeau Enterprise Reports & Follow-up Service
 * Provides historical transaction aggregation, server-side PostgreSQL queries,
 * smart repeat-purchase follow-ups, and exact employee fulfillment attribution.
 */
import { supabase } from '../config/supabase.js';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export const REPORT_DATE_PRESETS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'last_7_days', label: 'Last 7 Days' },
  { id: 'last_30_days', label: 'Last 30 Days' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'this_year', label: 'This Year' },
  { id: 'custom', label: 'Custom Date Range' },
  { id: 'all_time', label: 'All Time' }
];

export const FOLLOWUP_STATUSES = [
  'Not Contacted',
  'Contacted',
  'Interested',
  'Ordered Again',
  'Not Interested',
  'No Response',
  'Follow-up Later'
];

export const CONTACT_METHODS = ['Phone Call', 'WhatsApp', 'SMS', 'In-Store'];

export function toISTDateString(date) {
  const d = date ? new Date(date) : new Date();
  if (isNaN(d.getTime())) return new Date(Date.now() + IST_OFFSET_MS).toISOString().split('T')[0];
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().split('T')[0];
}

export function resolveReportDateRange(presetId, customStart = null, customEnd = null) {
  if (presetId === 'all_time') {
    return { startMs: 0, endMs: Date.now() + 86400000, startISO: null, endISO: null, label: 'All Time' };
  }

  const now = new Date();
  const istNow = new Date(now.getTime() + IST_OFFSET_MS);
  const y = istNow.getUTCFullYear();
  const m = istNow.getUTCMonth();
  const d = istNow.getUTCDate();

  let startIST = new Date(Date.UTC(y, m, d, 0, 0, 0));
  let endIST = new Date(Date.UTC(y, m, d, 23, 59, 59, 999));

  switch (presetId) {
    case 'today':
      break;
    case 'yesterday':
      startIST = new Date(Date.UTC(y, m, d - 1, 0, 0, 0));
      endIST = new Date(Date.UTC(y, m, d - 1, 23, 59, 59, 999));
      break;
    case 'last_7_days':
      startIST = new Date(Date.UTC(y, m, d - 6, 0, 0, 0));
      break;
    case 'last_30_days':
      startIST = new Date(Date.UTC(y, m, d - 29, 0, 0, 0));
      break;
    case 'this_month':
      startIST = new Date(Date.UTC(y, m, 1, 0, 0, 0));
      break;
    case 'last_month': {
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      startIST = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0));
      endIST = new Date(Date.UTC(y, m - 1, lastDay, 23, 59, 59, 999));
      break;
    }
    case 'this_year':
      startIST = new Date(Date.UTC(y, 0, 1, 0, 0, 0));
      break;
    case 'custom': {
      if (customStart) startIST = new Date(`${customStart}T00:00:00.000Z`);
      if (customEnd) endIST = new Date(`${customEnd}T23:59:59.999Z`);
      break;
    }
    default:
      startIST = new Date(Date.UTC(y, m, 1, 0, 0, 0));
      break;
  }

  const startUTC = new Date(startIST.getTime() - IST_OFFSET_MS);
  const endUTC = new Date(endIST.getTime() - IST_OFFSET_MS);
  return {
    startMs: startUTC.getTime(),
    endMs: endUTC.getTime(),
    startISO: startUTC.toISOString(),
    endISO: endUTC.toISOString(),
    label: REPORT_DATE_PRESETS.find(p => p.id === presetId)?.label || 'Custom Range'
  };
}

export function canViewCustomerPhone(user) {
  if (!user) return true;
  if (!user.isEmployee && !user.employeeCode) return true;
  const perms = user.permissions || {};
  if (perms.reports?.actions?.view_customer_phone === false) return false;
  return Boolean(perms.reports?.enabled || perms.customers?.enabled || perms.orders?.enabled);
}

export function formatPhoneForRole(phone, allowFull = true) {
  const clean = String(phone || '').trim();
  if (!clean) return 'N/A';
  if (allowFull) return clean;
  if (clean.length <= 4) return '****';
  return `${'*'.repeat(clean.length - 4)}${clean.slice(-4)}`;
}

export function buildTelHref(phone) {
  const digits = String(phone || '').replace(/[^\d+]/g, '');
  return digits ? `tel:${digits}` : null;
}

export function buildWhatsAppHref(phone, message = '') {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return null;
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const text = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${normalized}${text}`;
}

/**
 * Normalizes historical order items from orders[] or order_items_history[]
 * Preserves exact price, name, SKU, and barcode at time of purchase.
 */
function resolveProductSku(p) {
  if (!p || typeof p !== 'object') return '';
  const add = (p.additionalInfo && typeof p.additionalInfo === 'object')
    ? p.additionalInfo
    : ((p.additional_info && typeof p.additional_info === 'object') ? p.additional_info : {});
  const shades = Array.isArray(p.shades) ? p.shades : [];
  const firstShadeWithSku = shades.find(s => s && (s.sku || s.sku_number || s.skuNumber));
  return String(
    p.sku ||
    p.sku_number ||
    p.skuNumber ||
    add.sku ||
    add.sku_number ||
    add.skuNumber ||
    add.parentSku ||
    add.parent_sku ||
    firstShadeWithSku?.sku ||
    firstShadeWithSku?.sku_number ||
    firstShadeWithSku?.skuNumber ||
    ''
  ).trim();
}

export function extractHistoricalTransactions(orders = [], products = []) {
  const productMap = new Map();
  const productByName = new Map();
  const productBySku = new Map();
  const productByBarcode = new Map();
  (products || []).forEach(p => {
    if (!p) return;
    if (p.id) productMap.set(String(p.id), p);
    if (p.name) productByName.set(String(p.name).trim().toLowerCase(), p);
    const resolvedSku = resolveProductSku(p);
    if (resolvedSku) productBySku.set(resolvedSku.toLowerCase(), p);
    if (p.barcode) productByBarcode.set(String(p.barcode).trim().toLowerCase(), p);
  });

  const findCatalogProduct = (prodObj = {}, item = {}) => {
    const pid = String(prodObj.id || item.productId || item.product_id || '').trim();
    if (pid && productMap.has(pid)) return productMap.get(pid);
    const sku = String(item.sku || prodObj.sku || '').trim().toLowerCase();
    if (sku && productBySku.has(sku)) return productBySku.get(sku);
    const barcode = String(item.barcode || prodObj.barcode || '').trim().toLowerCase();
    if (barcode && productByBarcode.has(barcode)) return productByBarcode.get(barcode);
    const name = String(prodObj.name || item.productName || item.name || item.product_name || '').trim().toLowerCase();
    if (name && productByName.has(name)) return productByName.get(name);
    return null;
  };

  const rows = [];
  (orders || []).forEach(ord => {
    if (!ord) return;
    const purchasedAt = ord.date || ord.created_at || ord.placedAt || new Date().toISOString();
    const purchasedMs = new Date(purchasedAt).getTime() || 0;
    const orderStatus = String(ord.status || 'placed').toLowerCase();
    const paymentStatus = String(ord.paymentStatus || ord.payment_status || 'pending').toLowerCase();
    const paymentMethod = String(ord.paymentMethod || ord.payment_method || 'cash').toUpperCase();
    const deliveryStatus = String(ord.status || 'placed').toLowerCase();
    const customerId = String(ord.userId || ord.user_id || ord.phone || ord.userName || 'guest');
    const customerName = ord.userName || ord.user_name || 'Walk-in Customer';
    const customerPhone = ord.phone || '';
    const assignedEmpName = ord.assignedEmployeeName || ord.assigned_employee_name || ord.assignedStaff || '';
    const assignedEmpId = ord.assignedEmployeeId || ord.assigned_employee_id || '';

    const items = Array.isArray(ord.items) ? ord.items : [];
    if (items.length === 0) {
      const total = Number(ord.totalAmount ?? ord.total_amount ?? 0);
      const descName = ord.itemDescription || ord.item_description || 'Cosmetics Package';
      const matched = findCatalogProduct({}, { name: descName });
      rows.push({
        id: `${ord.id}_1`,
        orderId: ord.id,
        customerId,
        customerName,
        customerPhone,
        productId: matched?.id ? String(matched.id) : 'general_item',
        productName: matched?.name || descName,
        sku: resolveProductSku(matched),
        barcode: matched?.barcode || '',
        category: matched?.category || 'General',
        brand: matched?.brandName || matched?.brand || '',
        shadeName: '',
        quantity: 1,
        unitPrice: total,
        discount: 0,
        lineTotal: total,
        orderStatus,
        paymentStatus,
        paymentMethod,
        deliveryStatus,
        employeeId: assignedEmpId,
        employeeName: assignedEmpName,
        purchasedAt,
        purchasedMs,
        orderRef: ord
      });
      return;
    }

    const orderTotalAmount = Number(ord.totalAmount ?? ord.total_amount ?? 0);
    const totalOrderQty = items.reduce((sum, it) => sum + Math.max(1, Number(it?.quantity ?? 1)), 0) || 1;
    const orderRows = [];

    items.forEach((item, idx) => {
      const prodObj = item.product || {};
      const catalogProd = findCatalogProduct(prodObj, item);
      const productId = String(catalogProd?.id || prodObj.id || item.productId || item.product_id || `item_${idx}`);
      const quantity = Math.max(0, Number(item.quantity ?? 1));
      const shadeObj = (item.shade && typeof item.shade === 'object') ? item.shade : null;
      const purchaseOpt = (item.purchaseOption && typeof item.purchaseOption === 'object') ? item.purchaseOption : null;
      const rawUnitPrice = Number(
        item.unitPrice ??
        item.unit_price ??
        item.price ??
        purchaseOpt?.generalPrice ??
        purchaseOpt?.price ??
        shadeObj?.generalPrice ??
        shadeObj?.price ??
        prodObj.generalPrice ??
        prodObj.general_price ??
        prodObj.sellingPrice ??
        prodObj.price ??
        prodObj.mrp ??
        catalogProd?.generalPrice ??
        catalogProd?.general_price ??
        catalogProd?.mrp ??
        0
      );
      const discount = Number(item.discount ?? 0);
      const rawLineTotal = Number(item.lineTotal ?? item.line_total ?? Math.max(0, quantity * rawUnitPrice - discount));
      const unitPrice = rawUnitPrice > 0 ? rawUnitPrice : (quantity > 0 && rawLineTotal > 0 ? Math.round((rawLineTotal / quantity) * 100) / 100 : 0);
      const itemStatus = String(item.status || orderStatus).toLowerCase();
      const shadeName = shadeObj?.name || shadeObj?.color_name || (typeof item.shade === 'string' ? item.shade : '') || item.shadeName || item.shade_name || item.variantName || '';

      orderRows.push({
        id: `${ord.id}_${idx + 1}`,
        orderId: ord.id,
        customerId,
        customerName,
        customerPhone,
        productId,
        productName: prodObj.name || item.productName || item.name || item.product_name || catalogProd?.name || 'Cosmetics Item',
        sku: item.sku || item.sku_number || item.skuNumber || prodObj.sku || prodObj.sku_number || resolveProductSku(catalogProd),
        barcode: item.barcode || prodObj.barcode || catalogProd?.barcode || '',
        category: prodObj.category || item.category || catalogProd?.category || 'Uncategorized',
        brand: prodObj.brandName || prodObj.brand || item.brandName || item.brand_name || item.brand || catalogProd?.brandName || catalogProd?.brand || 'Unbranded',
        shadeName,
        quantity,
        unitPrice,
        discount,
        lineTotal: rawLineTotal,
        orderStatus: itemStatus,
        paymentStatus,
        paymentMethod,
        deliveryStatus,
        employeeId: assignedEmpId,
        employeeName: assignedEmpName,
        purchasedAt,
        purchasedMs,
        orderRef: ord
      });
    });

    // If item-level prices were missing (lineTotal === 0) but the order has a real totalAmount,
    // distribute orderTotalAmount proportionally by quantity so Revenue is never ₹0.
    const computedOrderSum = orderRows.reduce((s, r) => s + Number(r.lineTotal || 0), 0);
    if (computedOrderSum <= 0 && orderTotalAmount > 0 && orderRows.length > 0) {
      orderRows.forEach(r => {
        const share = Math.round(((orderTotalAmount * Math.max(1, r.quantity)) / totalOrderQty) * 100) / 100;
        r.lineTotal = share;
        r.unitPrice = r.quantity > 0 ? Math.round((share / r.quantity) * 100) / 100 : share;
      });
    }

    rows.push(...orderRows);
  });

  return rows.sort((a, b) => b.purchasedMs - a.purchasedMs);
}

export function isCountableSale(status) {
  const s = String(status || '').toLowerCase();
  return s !== 'cancelled' && s !== 'rejected';
}

/**
 * Computes Product Reports summary rows for all products
 */
export function buildProductReportRows(products = [], transactions = [], dateRange = null, followupsMap = new Map()) {
  const filteredTx = transactions.filter(tx => {
    if (!isCountableSale(tx.orderStatus)) return false;
    if (dateRange && dateRange.startMs && tx.purchasedMs < dateRange.startMs) return false;
    if (dateRange && dateRange.endMs && tx.purchasedMs > dateRange.endMs) return false;
    return true;
  });

  const statsByProduct = new Map();
  filteredTx.forEach(tx => {
    const pid = String(tx.productId);
    if (!statsByProduct.has(pid)) {
      statsByProduct.set(pid, {
        qtySold: 0,
        orders: new Set(),
        customers: new Set(),
        revenue: 0,
        lastSoldMs: 0,
        lastSoldDate: null,
        lastSoldPrice: 0
      });
    }
    const st = statsByProduct.get(pid);
    st.qtySold += tx.quantity;
    st.orders.add(tx.orderId);
    st.customers.add(tx.customerId);
    st.revenue += tx.lineTotal;
    if (tx.purchasedMs >= st.lastSoldMs) {
      st.lastSoldMs = tx.purchasedMs;
      st.lastSoldDate = tx.purchasedAt;
      st.lastSoldPrice = tx.unitPrice;
    }
  });

  // Count pending/due followups per product
  const followupCountByProd = new Map();
  followupsMap.forEach((f) => {
    const pid = String(f.product_id || f.productId);
    followupCountByProd.set(pid, (followupCountByProd.get(pid) || 0) + 1);
  });

  return (products || []).map(p => {
    const pid = String(p.id);
    const st = statsByProduct.get(pid);
    const qtySold = st ? st.qtySold : 0;
    const totalRevenue = st ? st.revenue : 0;
    const firstShade = Array.isArray(p.shades) ? p.shades.find(s => s && (s.image || (Array.isArray(s.images) && s.images[0]))) : null;
    const resolvedImage =
      p.image ||
      (Array.isArray(p.images) ? p.images[0] : '') ||
      firstShade?.image ||
      (Array.isArray(firstShade?.images) ? firstShade.images[0] : '') ||
      p.additionalInfo?.image ||
      p.additional_info?.image ||
      '';
    return {
      productId: pid,
      productImage: resolvedImage,
      productName: p.name || 'Unnamed Product',
      sku: resolveProductSku(p) || 'N/A',
      barcode: p.barcode || (Array.isArray(p.shades) && p.shades[0]?.barcode) || 'N/A',
      category: p.category || 'Uncategorized',
      brand: p.brandName || p.brand || 'Unbranded',
      status: p.status || (p.enabled === false ? 'draft' : 'published'),
      enabled: p.enabled !== false,
      currentStock: p.enabled !== false && p.status !== 'draft' ? 'Active (Order-Based)' : 'Inactive',
      followupIntervalDays: Number(p.followup_interval_days ?? p.followupIntervalDays ?? 30),
      totalQuantitySold: qtySold,
      totalOrders: st ? st.orders.size : 0,
      totalCustomers: st ? st.customers.size : 0,
      totalRevenue,
      averageSellingPrice: qtySold > 0 ? Math.round((totalRevenue / qtySold) * 100) / 100 : Number(p.generalPrice ?? p.mrp ?? 0),
      lastSoldDate: st ? st.lastSoldDate : null,
      lastSoldMs: st ? st.lastSoldMs : 0,
      lastSoldPrice: st ? st.lastSoldPrice : 0,
      followupCount: followupCountByProd.get(pid) || 0,
      rawProduct: p
    };
  });
}

/**
 * Computes Product-Wise Customer Purchase History + Smart Repeat-Purchase Due Dates
 */
export function buildProductCustomerHistory(productId, transactions = [], product = null, categoryIntervalDays = 30, followupsMap = new Map()) {
  const intervalDays = Number(product?.followup_interval_days ?? product?.followupIntervalDays ?? categoryIntervalDays ?? 30);
  const pid = String(productId);
  const prodTx = transactions.filter(tx => String(tx.productId) === pid && isCountableSale(tx.orderStatus));

  const byCustomer = new Map();
  prodTx.forEach(tx => {
    const cid = String(tx.customerId);
    if (!byCustomer.has(cid)) {
      byCustomer.set(cid, {
        customerId: cid,
        customerName: tx.customerName,
        phone: tx.customerPhone,
        firstPurchaseMs: tx.purchasedMs,
        firstPurchaseDate: tx.purchasedAt,
        lastPurchaseMs: tx.purchasedMs,
        lastPurchaseDate: tx.purchasedAt,
        lastPurchasedQuantity: tx.quantity,
        lastPurchasedPrice: tx.unitPrice,
        totalQuantityPurchased: 0,
        orders: new Set(),
        totalAmountSpent: 0,
        transactions: []
      });
    }
    const c = byCustomer.get(cid);
    c.totalQuantityPurchased += tx.quantity;
    c.orders.add(tx.orderId);
    c.totalAmountSpent += tx.lineTotal;
    c.transactions.push(tx);

    if (tx.purchasedMs < c.firstPurchaseMs) {
      c.firstPurchaseMs = tx.purchasedMs;
      c.firstPurchaseDate = tx.purchasedAt;
    }
    if (tx.purchasedMs >= c.lastPurchaseMs) {
      c.lastPurchaseMs = tx.purchasedMs;
      c.lastPurchaseDate = tx.purchasedAt;
      c.lastPurchasedQuantity = tx.quantity;
      c.lastPurchasedPrice = tx.unitPrice;
    }
  });

  const todayStr = toISTDateString(new Date());

  return Array.from(byCustomer.values()).map(c => {
    const key = `${c.customerId}__${pid}`;
    const saved = followupsMap.get(key);
    const defaultDueDate = new Date(c.lastPurchaseMs + intervalDays * 86400000);
    const dueDateStr = saved?.next_followup_date || saved?.followup_date || toISTDateString(defaultDueDate);
    const status = saved?.status || 'Not Contacted';

    let dueBucket = 'upcoming';
    if (status === 'Ordered Again') dueBucket = 'ordered_again';
    else if (dueDateStr < todayStr) dueBucket = 'overdue';
    else if (dueDateStr === todayStr) dueBucket = 'due_today';

    return {
      customerId: c.customerId,
      customerName: c.customerName,
      phone: c.phone,
      productId: pid,
      productName: product?.name || prodTx[0]?.productName || 'Product',
      firstPurchaseDate: c.firstPurchaseDate,
      lastPurchaseDate: c.lastPurchaseDate,
      lastPurchaseMs: c.lastPurchaseMs,
      lastPurchasedQuantity: c.lastPurchasedQuantity,
      lastPurchasedPrice: c.lastPurchasedPrice,
      totalQuantityPurchased: c.totalQuantityPurchased,
      numberOfPurchases: c.orders.size,
      totalAmountSpent: c.totalAmountSpent,
      followupDueDate: dueDateStr,
      followupStatus: status,
      dueBucket,
      assignedEmployeeId: saved?.employee_id || '',
      assignedEmployeeName: saved?.employee_name || 'Unassigned',
      lastContactDate: saved?.contact_date || null,
      notes: saved?.notes || '',
      hasRepeatPurchase: c.orders.size > 1,
      transactions: c.transactions.sort((a, b) => b.purchasedMs - a.purchasedMs)
    };
  }).sort((a, b) => b.lastPurchaseMs - a.lastPurchaseMs);
}

/**
 * Computes Customer Reports (Lifetime Summary & Purchase History)
 */
export function buildCustomerReportRows(users = [], transactions = [], dateRange = null) {
  const userMap = new Map();
  (users || []).forEach(u => {
    if (u?.id) userMap.set(String(u.id), u);
    if (u?.phone) userMap.set(String(u.phone), u);
  });

  const byCustomer = new Map();
  transactions.forEach(tx => {
    if (!isCountableSale(tx.orderStatus)) return;
    if (dateRange && dateRange.startMs && tx.purchasedMs < dateRange.startMs) return;
    if (dateRange && dateRange.endMs && tx.purchasedMs > dateRange.endMs) return;

    const cid = String(tx.customerId);
    if (!byCustomer.has(cid)) {
      const u = userMap.get(cid) || userMap.get(tx.customerPhone);
      const displayUserId = u?.user_code || u?.userCode || cid;
      byCustomer.set(cid, {
        customerId: displayUserId,
        rawCustomerId: cid,
        userCode: u?.user_code || u?.userCode || '',
        customerName: u?.full_name || u?.name || tx.customerName || 'Customer',
        phone: u?.phone || tx.customerPhone || '',
        role: u?.role || 'general',
        registrationDate: u?.created_at || null,
        orders: new Set(),
        products: new Set(),
        totalQuantityPurchased: 0,
        totalAmountSpent: 0,
        firstPurchaseMs: tx.purchasedMs,
        firstPurchaseDate: tx.purchasedAt,
        lastPurchaseMs: tx.purchasedMs,
        lastPurchaseDate: tx.purchasedAt,
        transactions: []
      });
    }
    const c = byCustomer.get(cid);
    c.orders.add(tx.orderId);
    c.products.add(tx.productId);
    c.totalQuantityPurchased += tx.quantity;
    c.totalAmountSpent += tx.lineTotal;
    c.transactions.push(tx);
    if (tx.purchasedMs < c.firstPurchaseMs) {
      c.firstPurchaseMs = tx.purchasedMs;
      c.firstPurchaseDate = tx.purchasedAt;
    }
    if (tx.purchasedMs >= c.lastPurchaseMs) {
      c.lastPurchaseMs = tx.purchasedMs;
      c.lastPurchaseDate = tx.purchasedAt;
    }
  });

  return Array.from(byCustomer.values()).map(c => ({
    customerId: c.customerId,
    customerName: c.customerName,
    phone: c.phone,
    role: c.role,
    registrationDate: c.registrationDate,
    totalOrders: c.orders.size,
    totalProductsPurchased: c.products.size,
    totalQuantityPurchased: c.totalQuantityPurchased,
    totalAmountSpent: c.totalAmountSpent,
    firstPurchaseDate: c.firstPurchaseDate,
    lastPurchaseDate: c.lastPurchaseDate,
    lastPurchaseMs: c.lastPurchaseMs,
    averageOrderValue: c.orders.size > 0 ? Math.round((c.totalAmountSpent / c.orders.size) * 100) / 100 : 0,
    transactions: c.transactions.sort((a, b) => b.purchasedMs - a.purchasedMs)
  })).sort((a, b) => b.totalAmountSpent - a.totalAmountSpent);
}

/**
 * Computes Employee Performance (Packing, Dispatch, Delivery) from actual activity records.
 * Never double-counts order quantity across multiple employees.
 */
export function buildEmployeePerformanceRows(employees = [], fulfillmentActivities = [], orders = [], dateRange = null) {
  const empMap = new Map();
  (employees || []).forEach(e => {
    const eid = String(e.id || e.employeeCode || e.email);
    empMap.set(eid, {
      employeeId: eid,
      employeeCode: e.employeeCode || e.employee_code || eid,
      employeeName: e.fullName || e.full_name || e.name || 'Staff',
      role: e.designation || e.role || 'Staff',
      packing: { orders: new Set(), products: new Set(), qty: 0, records: [] },
      dispatch: { orders: new Set(), products: new Set(), qty: 0, records: [] },
      delivery: { orders: new Set(), products: new Set(), qty: 0, customers: new Set(), records: [] }
    });
  });

  const ensureEmp = (eid, name) => {
    const key = String(eid || 'unassigned');
    if (!empMap.has(key)) {
      empMap.set(key, {
        employeeId: key,
        employeeCode: key,
        employeeName: name || 'Staff Member',
        role: 'Staff',
        packing: { orders: new Set(), products: new Set(), qty: 0, records: [] },
        dispatch: { orders: new Set(), products: new Set(), qty: 0, records: [] },
        delivery: { orders: new Set(), products: new Set(), qty: 0, customers: new Set(), records: [] }
      });
    }
    return empMap.get(key);
  };

  // Deduplicate by (orderId + activityType + productId + employeeId) to prevent double-counting
  const seenActivityKeys = new Set();

  const processActivity = (act) => {
    const actMs = new Date(act.activity_at || act.activityAt || act.created_at).getTime() || 0;
    if (dateRange && dateRange.startMs && actMs < dateRange.startMs) return;
    if (dateRange && dateRange.endMs && actMs > dateRange.endMs) return;

    const type = String(act.activity_type || act.activityType || '').toLowerCase();
    if (!['packing', 'dispatch', 'delivery'].includes(type)) return;

    const eid = String(act.employee_id || act.employeeId || '');
    if (!eid) return;

    const dedupeKey = `${eid}__${type}__${act.order_id || act.orderId}__${act.product_id || act.productId || 'all'}`;
    if (seenActivityKeys.has(dedupeKey)) return;
    seenActivityKeys.add(dedupeKey);

    const emp = ensureEmp(eid, act.employee_name || act.employeeName);
    const qty = Math.max(0, Number(act.quantity || 0));
    const orderId = act.order_id || act.orderId;
    const prodId = act.product_id || act.productId || 'item';

    const record = {
      id: act.id || dedupeKey,
      date: act.activity_at || act.activityAt || act.created_at,
      orderId,
      customerId: act.customer_id || act.customerId || '',
      customerName: act.customer_name || act.customerName || 'Customer',
      productId: prodId,
      productName: act.product_name || act.productName || 'Order Package',
      quantity: qty,
      status: act.status || 'completed',
      activityType: type
    };

    emp[type].orders.add(orderId);
    emp[type].products.add(prodId);
    emp[type].qty += qty;
    emp[type].records.push(record);
    if (type === 'delivery' && record.customerId) {
      emp.delivery.customers.add(record.customerId);
    }
  };

  (fulfillmentActivities || []).forEach(processActivity);

  // Fallback extraction from explicit statusHistory / shipments attribution on orders
  (orders || []).forEach(ord => {
    const history = Array.isArray(ord.statusHistory) ? ord.statusHistory : (Array.isArray(ord.status_history) ? ord.status_history : []);
    const items = Array.isArray(ord.items) ? ord.items : [];
    const totalOrderQty = items.reduce((s, it) => s + Math.max(1, Number(it.quantity || 1)), 0) || 1;
    const prodNames = items.map(it => it.product?.name || it.productName || 'Item').join(', ') || ord.itemDescription || 'Cosmetics Order';

    history.forEach((h, hIdx) => {
      const empId = h.employeeId || h.employee_id;
      const empName = h.employeeName || h.employee_name || h.updatedBy;
      if (!empId) return;
      const st = String(h.status || '').toLowerCase();
      let type = null;
      if (st === 'packing' || st === 'processing') type = 'packing';
      else if (st === 'shipped' || st === 'dispatched' || st === 'ready_to_dispatch' || st === 'out_for_delivery') type = 'dispatch';
      else if (st === 'delivered') type = 'delivery';
      if (!type) return;

      processActivity({
        id: `${ord.id}_hist_${hIdx}`,
        order_id: ord.id,
        employee_id: empId,
        employee_name: empName,
        activity_type: type,
        product_id: items[0]?.product?.id || 'order_pkg',
        product_name: prodNames,
        customer_id: ord.userId || ord.user_id || ord.phone,
        customer_name: ord.userName || ord.user_name,
        quantity: Number(h.quantity) || totalOrderQty,
        status: st,
        activity_at: h.timestamp || ord.updated_at || ord.date
      });
    });

    // If order is delivered and has assignedEmployeeId without explicit delivery log
    if (String(ord.status || '').toLowerCase() === 'delivered' && (ord.assignedEmployeeId || ord.assigned_employee_id)) {
      processActivity({
        id: `${ord.id}_assigned_delivery`,
        order_id: ord.id,
        employee_id: ord.assignedEmployeeId || ord.assigned_employee_id,
        employee_name: ord.assignedEmployeeName || ord.assigned_employee_name,
        activity_type: 'delivery',
        product_id: items[0]?.product?.id || 'order_pkg',
        product_name: prodNames,
        customer_id: ord.userId || ord.user_id || ord.phone,
        customer_name: ord.userName || ord.user_name,
        quantity: totalOrderQty,
        status: 'delivered',
        activity_at: ord.updated_at || ord.date
      });
    }
  });

  return Array.from(empMap.values()).map(e => ({
    employeeId: e.employeeId,
    employeeCode: e.employeeCode,
    employeeName: e.employeeName,
    role: e.role,
    ordersPacked: e.packing.orders.size,
    productsPacked: e.packing.products.size,
    quantityPacked: e.packing.qty,
    packingActivityCount: e.packing.records.length,
    packingRecords: e.packing.records.sort((a, b) => new Date(b.date) - new Date(a.date)),
    ordersDispatched: e.dispatch.orders.size,
    productsDispatched: e.dispatch.products.size,
    quantityDispatched: e.dispatch.qty,
    dispatchRecords: e.dispatch.records.sort((a, b) => new Date(b.date) - new Date(a.date)),
    ordersDelivered: e.delivery.orders.size,
    productsDelivered: e.delivery.products.size,
    quantityDelivered: e.delivery.qty,
    customersServed: e.delivery.customers.size,
    deliveryRecords: e.delivery.records.sort((a, b) => new Date(b.date) - new Date(a.date))
  }));
}

/**
 * Product Performance Classification: Best Sellers, Low Sellers, No Sales
 */
export function buildProductPerformance(products = [], transactions = [], dateRange = null) {
  const allProdRows = buildProductReportRows(products, transactions, dateRange);

  // Also compute all-time last sold date for "No Sales" products
  const allTimeStats = new Map();
  transactions.filter(tx => isCountableSale(tx.orderStatus)).forEach(tx => {
    const pid = String(tx.productId);
    const prev = allTimeStats.get(pid) || 0;
    if (tx.purchasedMs > prev) allTimeStats.set(pid, tx.purchasedMs);
  });

  const nowMs = Date.now();
  const withSales = allProdRows.filter(p => p.totalQuantitySold > 0);
  const noSales = allProdRows
    .filter(p => p.totalQuantitySold === 0)
    .map(p => {
      const lastAllTimeMs = allTimeStats.get(p.productId) || 0;
      return {
        ...p,
        lastSoldDate: lastAllTimeMs ? new Date(lastAllTimeMs).toISOString() : null,
        daysSinceLastSale: lastAllTimeMs ? Math.floor((nowMs - lastAllTimeMs) / 86400000) : null
      };
    })
    .sort((a, b) => (b.daysSinceLastSale ?? 999999) - (a.daysSinceLastSale ?? 999999));

  const bestSellers = [...withSales]
    .sort((a, b) => b.totalQuantitySold - a.totalQuantitySold || b.totalRevenue - a.totalRevenue)
    .map((p, idx) => ({ ...p, rank: idx + 1 }));

  const lowSellers = [...withSales]
    .sort((a, b) => a.totalQuantitySold - b.totalQuantitySold || a.totalRevenue - b.totalRevenue)
    .map((p, idx) => ({ ...p, rank: idx + 1 }));

  return { bestSellers, lowSellers, noSales };
}

// -----------------------------------------------------------------------------
// SUPABASE PERSISTENCE & SERVER-SIDE QUERIES (WITH GRACEFUL LOCAL FALLBACK)
// -----------------------------------------------------------------------------
const LOCAL_FOLLOWUPS_KEY = 'salbeau_customer_followups_v1';
const LOCAL_FOLLOWUP_HISTORY_KEY = 'salbeau_customer_followup_history_v1';

export async function fetchCustomerFollowups({ productId = null } = {}) {
  try {
    let query = supabase.from('customer_followups').select('*');
    if (productId) query = query.eq('product_id', String(productId));
    const { data, error } = await query;
    if (!error && Array.isArray(data)) {
      return data;
    }
  } catch (e) { /* fallback below */ }

  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LOCAL_FOLLOWUPS_KEY) : null;
    const list = raw ? JSON.parse(raw) : [];
    return productId ? list.filter(f => String(f.product_id) === String(productId)) : list;
  } catch (e) {
    return [];
  }
}

export async function fetchFollowupHistory(customerId, productId) {
  try {
    const { data, error } = await supabase
      .from('customer_followup_history')
      .select('*')
      .eq('customer_id', String(customerId))
      .eq('product_id', String(productId))
      .order('contact_date', { ascending: false });
    if (!error && Array.isArray(data)) return data;
  } catch (e) { /* fallback below */ }

  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LOCAL_FOLLOWUP_HISTORY_KEY) : null;
    const list = raw ? JSON.parse(raw) : [];
    return list
      .filter(h => String(h.customer_id) === String(customerId) && String(h.product_id) === String(productId))
      .sort((a, b) => new Date(b.contact_date) - new Date(a.contact_date));
  } catch (e) {
    return [];
  }
}

/**
 * Saves/updates current follow-up status AND appends an immutable history record.
 */
export async function saveFollowupRecord(payload) {
  const nowISO = new Date().toISOString();
  const followupId = `fu_${payload.customerId}_${payload.productId}`;
  const historyId = `fuh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const currentRecord = {
    id: followupId,
    customer_id: String(payload.customerId),
    customer_name: payload.customerName || '',
    customer_phone: payload.customerPhone || '',
    product_id: String(payload.productId),
    product_name: payload.productName || '',
    order_id: payload.orderId || null,
    employee_id: payload.employeeId || null,
    employee_name: payload.employeeName || 'Admin',
    followup_date: payload.followupDate || toISTDateString(new Date()),
    contact_date: nowISO,
    contact_method: payload.contactMethod || 'Phone Call',
    status: payload.status || 'Contacted',
    notes: payload.notes || '',
    next_followup_date: payload.nextFollowupDate || null,
    created_by: payload.createdBy || 'Admin',
    updated_at: nowISO
  };

  const historyEntry = {
    id: historyId,
    followup_id: followupId,
    customer_id: String(payload.customerId),
    product_id: String(payload.productId),
    order_id: payload.orderId || null,
    employee_id: payload.employeeId || null,
    employee_name: payload.employeeName || 'Admin',
    contact_date: nowISO,
    contact_method: payload.contactMethod || 'Phone Call',
    status: payload.status || 'Contacted',
    notes: payload.notes || '',
    next_followup_date: payload.nextFollowupDate || null,
    created_by: payload.createdBy || 'Admin',
    created_at: nowISO
  };

  try {
    await supabase.from('customer_followups').upsert(currentRecord, { onConflict: 'customer_id,product_id' });
    await supabase.from('customer_followup_history').insert(historyEntry);
  } catch (e) {
    console.warn('PostgreSQL followup save note (persisting locally):', e);
  }

  // Also persist locally for instant UI & offline resilience
  try {
    if (typeof localStorage !== 'undefined') {
      const rawFu = localStorage.getItem(LOCAL_FOLLOWUPS_KEY);
      const fuList = rawFu ? JSON.parse(rawFu) : [];
      const idx = fuList.findIndex(f => f.customer_id === currentRecord.customer_id && f.product_id === currentRecord.product_id);
      if (idx >= 0) fuList[idx] = currentRecord;
      else fuList.push(currentRecord);
      localStorage.setItem(LOCAL_FOLLOWUPS_KEY, JSON.stringify(fuList));

      const rawHist = localStorage.getItem(LOCAL_FOLLOWUP_HISTORY_KEY);
      const histList = rawHist ? JSON.parse(rawHist) : [];
      histList.unshift(historyEntry);
      localStorage.setItem(LOCAL_FOLLOWUP_HISTORY_KEY, JSON.stringify(histList));
    }
  } catch (e) { /* ignore storage quota */ }

  return { currentRecord, historyEntry };
}

export async function updateProductFollowupInterval(productId, intervalDays) {
  const days = Math.max(1, Math.min(365, Number(intervalDays) || 30));
  try {
    const { error } = await supabase
      .from('products')
      .update({ followup_interval_days: days, updated_at: new Date().toISOString() })
      .eq('id', String(productId));
    return { success: !error, days, error };
  } catch (e) {
    return { success: false, days, error: e };
  }
}

export async function fetchFulfillmentActivities() {
  try {
    const { data, error } = await supabase
      .from('order_fulfillment_activities')
      .select('*')
      .order('activity_at', { ascending: false })
      .limit(2000);
    if (!error && Array.isArray(data)) return data;
  } catch (e) { /* fallback empty */ }
  return [];
}
