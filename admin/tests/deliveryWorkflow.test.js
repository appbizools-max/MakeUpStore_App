import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOrderDeliverySummary,
  applyCompleteDelivery,
  applyPartialOrRemainingDelivery,
  applyDeliveryDelayReport
} from '../src/utils/deliveryWorkflowEngine.js';
import { NOTIFICATION_EVENT_TEMPLATES } from '../src/services/orderNotificationService.js';

const BASE_ORDER = {
  id: 'ORD-5001',
  status: 'processing',
  expectedDeliveryDate: '2026-11-28',
  items: [
    { product: { id: 'p1', name: 'Salbeau Matte Lip' }, quantity: 10, status: 'processing' },
    { product: { id: 'p2', name: 'Hydra Foundation' }, quantity: 4, status: 'processing' }
  ]
};

describe('Simplified Order Delivery & Delay Workflow', () => {
  it('1. Complete Delivery marks all items delivered and triggers delivered notification', () => {
    const res = applyCompleteDelivery(BASE_ORDER, { notes: 'Left at front desk' });
    assert.equal(res.valid, true);
    assert.equal(res.nextStatus, 'delivered');
    assert.equal(res.notificationEvent, 'delivered');
    assert.equal(res.historyEntry.totalDeliveredQty, 14);
    assert.equal(res.historyEntry.totalRemainingQty, 0);
    const msg = NOTIFICATION_EVENT_TEMPLATES.delivered.formatMessage({});
    assert.equal(msg, 'Your order has been successfully delivered. Thank you for shopping with us!');
  });

  it('2. Partial Delivery calculates remaining quantities & requires reason and expected date', () => {
    const invalid = applyPartialOrRemainingDelivery(BASE_ORDER, {
      deliveriesByIndex: { 0: 12, 1: 0 }, // exceeds ordered 10
      reason: 'Remaining stock is unavailable',
      expectedDate: '2026-12-01'
    });
    assert.equal(invalid.valid, false);
    assert.ok(invalid.errors.some(e => e.includes('exceeds remaining')));

    const valid = applyPartialOrRemainingDelivery(BASE_ORDER, {
      deliveriesByIndex: { 0: 6, 1: 4 },
      reason: 'Remaining stock is unavailable',
      expectedDate: '2026-12-01',
      notes: 'Batch 1 delivered'
    });
    assert.equal(valid.valid, true);
    assert.equal(valid.nextStatus, 'partially_delivered');
    assert.equal(valid.updatedItems[0].deliveredQty, 6);
    assert.equal(valid.updatedItems[0].remainingQty, 4);
    assert.equal(valid.updatedItems[1].remainingQty, 0);
    assert.equal(valid.historyEntry.totalDeliveredQty, 10);
    assert.equal(valid.historyEntry.totalRemainingQty, 4);
    assert.equal(valid.notificationEvent, 'partially_delivered');
  });

  it('3. Remaining Delivery transitions partially_delivered -> delivered when all remaining items delivered', () => {
    const partialRes = applyPartialOrRemainingDelivery(BASE_ORDER, {
      deliveriesByIndex: { 0: 6, 1: 4 },
      reason: 'Supplier stock is delayed',
      expectedDate: '2026-12-01'
    });

    const partialOrder = {
      ...BASE_ORDER,
      status: partialRes.nextStatus,
      items: partialRes.updatedItems
    };

    const summary = computeOrderDeliverySummary(partialOrder);
    assert.equal(summary.totalDeliveredQty, 10);
    assert.equal(summary.totalRemainingQty, 4);

    const finalRes = applyPartialOrRemainingDelivery(partialOrder, {
      deliveriesByIndex: { 0: 4, 1: 0 },
      isRemainingMode: true
    });
    assert.equal(finalRes.valid, true);
    assert.equal(finalRes.nextStatus, 'delivered');
    assert.equal(finalRes.notificationEvent, 'final_delivery');
    assert.equal(finalRes.historyEntry.totalRemainingQty, 0);
  });

  it('4. Delayed Delivery requires reason, mandatory note if Other, and preserves original expected date', () => {
    const missingNote = applyDeliveryDelayReport(BASE_ORDER, {
      reason: 'Other',
      expectedDate: '2026-12-02',
      notes: ''
    });
    assert.equal(missingNote.valid, false);

    const validDelay = applyDeliveryDelayReport(BASE_ORDER, {
      reason: 'Transportation Delay',
      expectedDate: '2026-12-02',
      notes: 'Heavy rain on highway'
    });
    assert.equal(validDelay.valid, true);
    assert.equal(validDelay.nextStatus, 'delayed');
    assert.equal(validDelay.originalExpectedDate, '2026-11-28');
    assert.equal(validDelay.expectedDeliveryDate, '2026-12-02');
    assert.equal(validDelay.notificationEvent, 'delivery_delayed');

    const msg = NOTIFICATION_EVENT_TEMPLATES.delivery_delayed.formatMessage(validDelay.notificationMeta);
    assert.match(msg, /delayed due to Transportation Delay/);
    assert.match(msg, /2026-12-02/);
  });
});
