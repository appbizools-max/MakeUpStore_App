/**
 * SALBEAU — SIMPLIFIED ORDER DELIVERY WORKFLOW ENGINE
 * Handles Complete Delivery, Partial Delivery, Remaining Delivery, Delay Reporting,
 * Remaining Quantity Calculations, Validation, and Immutable Delivery History.
 */

export const PARTIAL_DELIVERY_REASONS = [
  'Remaining stock is unavailable',
  'Supplier stock is delayed',
  'Customer requested delivery in multiple batches',
  'Vehicle capacity limitation',
  'Other'
];

export const DELAY_REASONS = [
  'Product Out of Stock',
  'Supplier Delay',
  'Transportation Delay',
  'Operational Issue',
  'Customer Requested Delay',
  'Other'
];

export const SIMPLIFIED_ORDER_STATUSES = [
  { id: 'placed', label: 'New Orders' },
  { id: 'confirmed', label: 'Confirmed Orders' },
  { id: 'processing', label: 'Processing' },
  { id: 'ready_to_dispatch', label: 'Ready for Delivery' },
  { id: 'out_for_delivery', label: 'Out for Delivery' },
  { id: 'partially_delivered', label: 'Partially Delivered' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'delayed', label: 'Delayed' },
  { id: 'cancelled', label: 'Cancelled' }
];

export function computeOrderDeliverySummary(order) {
  if (!order) {
    return {
      totalProducts: 0,
      totalOrderedQty: 0,
      totalDeliveredQty: 0,
      totalRemainingQty: 0,
      items: []
    };
  }

  const rawItems = Array.isArray(order.items) ? order.items : [];
  const orderStatus = String(order.status || 'placed').toLowerCase();

  const items = rawItems.map((item, idx) => {
    const orderedQty = Math.max(1, Number(item.quantity ?? 1));
    const itemStatus = String(item.status || orderStatus).toLowerCase();
    let deliveredQty = item.deliveredQty !== undefined ? Number(item.deliveredQty) : (
      itemStatus === 'delivered' || itemStatus === 'completed' ? orderedQty : 0
    );
    deliveredQty = Math.max(0, Math.min(orderedQty, deliveredQty));
    const remainingQty = Math.max(0, orderedQty - deliveredQty);

    return {
      index: idx,
      productId: item.product?.id || item.productId || `item_${idx}`,
      productName: item.product?.name || item.productName || item.name || 'Cosmetics Item',
      shadeName: item.shadeName || item.variantName || '',
      sku: item.sku || item.product?.sku || '',
      orderedQty,
      deliveredQty,
      remainingQty,
      expectedDeliveryDate: item.expectedDeliveryDate || order.expectedDeliveryDate || order.expected_delivery_date || '',
      deliveryStatus: remainingQty === 0 ? 'delivered' : (deliveredQty > 0 ? 'partially_delivered' : itemStatus)
    };
  });

  const totalOrderedQty = items.reduce((s, i) => s + i.orderedQty, 0);
  const totalDeliveredQty = items.reduce((s, i) => s + i.deliveredQty, 0);
  const totalRemainingQty = Math.max(0, totalOrderedQty - totalDeliveredQty);

  return {
    totalProducts: items.length,
    totalOrderedQty,
    totalDeliveredQty,
    totalRemainingQty,
    items
  };
}

export function isValidFutureOrTodayDate(dateStr) {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  return !isNaN(d.getTime());
}

/**
 * Validates and applies Complete Delivery
 */
export function applyCompleteDelivery(order, { notes = '', updatedBy = { id: 'admin', name: 'Admin' } } = {}) {
  const summary = computeOrderDeliverySummary(order);
  const nowISO = new Date().toISOString();

  const updatedItems = (order.items || []).map((item, idx) => {
    const orderedQty = Math.max(1, Number(item.quantity ?? 1));
    return {
      ...item,
      deliveredQty: orderedQty,
      remainingQty: 0,
      status: 'delivered'
    };
  });

  const deliveredItemsSnapshot = summary.items.map(i => ({
    productId: i.productId,
    productName: i.productName,
    orderedQty: i.orderedQty,
    deliveredNow: i.remainingQty,
    totalDelivered: i.orderedQty,
    remainingQty: 0
  }));

  const isRemainingFinal = String(order.status || '').toLowerCase() === 'partially_delivered';

  const historyEntry = {
    id: `dlv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    orderId: order.id,
    status: 'delivered',
    actionType: isRemainingFinal ? 'remaining_delivery' : 'complete_delivery',
    title: isRemainingFinal
      ? `Final Delivery — Remaining ${summary.totalRemainingQty} Items Delivered`
      : `Complete Delivery — ${summary.totalOrderedQty} Items Delivered`,
    deliveredItems: deliveredItemsSnapshot,
    totalOrderedQty: summary.totalOrderedQty,
    totalDeliveredQty: summary.totalOrderedQty,
    totalRemainingQty: 0,
    reason: '',
    notes: notes || '',
    expectedDeliveryDate: null,
    expectedDeliveryTime: null,
    updatedById: updatedBy.id || 'admin',
    updatedByName: updatedBy.name || 'Admin',
    notificationSent: true,
    timestamp: nowISO
  };

  return {
    valid: true,
    nextStatus: 'delivered',
    updatedItems,
    historyEntry,
    notificationEvent: isRemainingFinal ? 'final_delivery' : 'delivered',
    notificationMeta: {
      batchKey: historyEntry.id
    }
  };
}

/**
 * Validates and applies Partial Delivery or Remaining Delivery
 */
export function applyPartialOrRemainingDelivery(order, {
  deliveriesByIndex = {},
  reason = '',
  expectedDate = '',
  expectedTime = '',
  notes = '',
  updatedBy = { id: 'admin', name: 'Admin' },
  isRemainingMode = false
}) {
  const summary = computeOrderDeliverySummary(order);
  const errors = [];

  let totalDeliveredNow = 0;
  const deliveredItemsSnapshot = [];

  const updatedItems = (order.items || []).map((item, idx) => {
    const sItem = summary.items[idx];
    const deliveredNow = Number(deliveriesByIndex[idx] ?? 0);

    if (isNaN(deliveredNow) || deliveredNow < 0) {
      errors.push(`Invalid delivered quantity for ${sItem.productName}`);
    } else if (deliveredNow > sItem.remainingQty) {
      errors.push(`Delivered quantity (${deliveredNow}) exceeds remaining quantity (${sItem.remainingQty}) for ${sItem.productName}`);
    }

    totalDeliveredNow += Math.max(0, deliveredNow);
    const newTotalDelivered = Math.min(sItem.orderedQty, sItem.deliveredQty + Math.max(0, deliveredNow));
    const newRemaining = Math.max(0, sItem.orderedQty - newTotalDelivered);

    if (deliveredNow > 0) {
      deliveredItemsSnapshot.push({
        productId: sItem.productId,
        productName: sItem.productName,
        orderedQty: sItem.orderedQty,
        deliveredNow,
        totalDelivered: newTotalDelivered,
        remainingQty: newRemaining
      });
    }

    return {
      ...item,
      deliveredQty: newTotalDelivered,
      remainingQty: newRemaining,
      expectedDeliveryDate: newRemaining > 0 ? (expectedDate || item.expectedDeliveryDate || null) : null,
      status: newRemaining === 0 ? 'delivered' : (newTotalDelivered > 0 ? 'partially_delivered' : (item.status || 'processing'))
    };
  });

  if (totalDeliveredNow <= 0) {
    errors.push('Enter a delivered quantity greater than 0 for at least one product.');
  }

  const newTotalDeliveredAll = updatedItems.reduce((s, it) => s + (it.deliveredQty || 0), 0);
  const newTotalRemainingAll = Math.max(0, summary.totalOrderedQty - newTotalDeliveredAll);
  const isNowComplete = newTotalRemainingAll === 0;

  if (!isNowComplete) {
    if (!isRemainingMode && !String(reason || '').trim()) {
      errors.push('Please select or enter a reason for partial delivery.');
    }
    if (reason === 'Other' && !String(notes || '').trim()) {
      errors.push('Please provide a note when selecting "Other" as the reason.');
    }
    if (!isValidFutureOrTodayDate(expectedDate)) {
      errors.push('Please provide a valid expected delivery date for the remaining items.');
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const nowISO = new Date().toISOString();
  const nextStatus = isNowComplete ? 'delivered' : 'partially_delivered';
  const primaryBatchItem = deliveredItemsSnapshot[0] || { productName: 'items', deliveredNow: totalDeliveredNow };
  const productSummaryLabel = deliveredItemsSnapshot.length > 1
    ? `${primaryBatchItem.productName} (+${deliveredItemsSnapshot.length - 1} more)`
    : primaryBatchItem.productName;

  const historyEntry = {
    id: `dlv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    orderId: order.id,
    status: nextStatus,
    actionType: isNowComplete ? 'remaining_delivery' : (isRemainingMode ? 'remaining_delivery' : 'partial_delivery'),
    title: isNowComplete
      ? `Final Delivery — Remaining ${totalDeliveredNow} Items Delivered`
      : `Partial Delivery — ${totalDeliveredNow} Delivered, ${newTotalRemainingAll} Remaining`,
    deliveredItems: deliveredItemsSnapshot,
    totalOrderedQty: summary.totalOrderedQty,
    totalDeliveredQty: newTotalDeliveredAll,
    totalRemainingQty: newTotalRemainingAll,
    reason: isNowComplete ? '' : reason,
    notes: notes || '',
    expectedDeliveryDate: isNowComplete ? null : expectedDate,
    expectedDeliveryTime: isNowComplete ? null : (expectedTime || null),
    updatedById: updatedBy.id || 'admin',
    updatedByName: updatedBy.name || 'Admin',
    notificationSent: true,
    timestamp: nowISO
  };

  return {
    valid: true,
    nextStatus,
    updatedItems,
    expectedDeliveryDate: isNowComplete ? null : expectedDate,
    expectedDeliveryTime: isNowComplete ? null : (expectedTime || null),
    historyEntry,
    notificationEvent: isNowComplete ? 'final_delivery' : 'partially_delivered',
    notificationMeta: {
      batchKey: historyEntry.id,
      deliveredQty: totalDeliveredNow,
      productName: productSummaryLabel,
      remainingQty: newTotalRemainingAll,
      expectedDate
    }
  };
}

/**
 * Validates and applies Delayed Delivery Report
 */
export function applyDeliveryDelayReport(order, {
  reason = '',
  expectedDate = '',
  expectedTime = '',
  notes = '',
  updatedBy = { id: 'admin', name: 'Admin' }
}) {
  const errors = [];
  if (!String(reason || '').trim()) {
    errors.push('Please select a reason for the delivery delay.');
  }
  if (reason === 'Other' && !String(notes || '').trim()) {
    errors.push('Please enter a note explaining the delay reason.');
  }
  if (!isValidFutureOrTodayDate(expectedDate)) {
    errors.push('Please provide a valid revised expected delivery date.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const summary = computeOrderDeliverySummary(order);
  const nowISO = new Date().toISOString();
  const originalExpectedDate = order.originalExpectedDeliveryDate || order.original_expected_delivery_date || order.expectedDeliveryDate || order.expected_delivery_date || null;

  const historyEntry = {
    id: `dlv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    orderId: order.id,
    status: 'delayed',
    actionType: 'delay_reported',
    title: `Delivery Delayed — Expected ${expectedDate}`,
    deliveredItems: [],
    totalOrderedQty: summary.totalOrderedQty,
    totalDeliveredQty: summary.totalDeliveredQty,
    totalRemainingQty: summary.totalRemainingQty,
    reason,
    notes: notes || '',
    expectedDeliveryDate: expectedDate,
    expectedDeliveryTime: expectedTime || null,
    updatedById: updatedBy.id || 'admin',
    updatedByName: updatedBy.name || 'Admin',
    notificationSent: true,
    timestamp: nowISO
  };

  return {
    valid: true,
    nextStatus: 'delayed',
    originalExpectedDate,
    expectedDeliveryDate: expectedDate,
    expectedDeliveryTime: expectedTime || null,
    delayReason: reason,
    delayNotes: notes || '',
    historyEntry,
    notificationEvent: 'delivery_delayed',
    notificationMeta: {
      batchKey: historyEntry.id,
      reason: reason === 'Other' && notes ? notes : reason,
      expectedDate
    }
  };
}
