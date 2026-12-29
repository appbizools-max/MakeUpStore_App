/**
 * SALBEAU MAKEUP STORE — NOTIFICATION & EVENT DISPATCH ENGINE
 * 
 * Strict separation of Order Fulfillment Status, Payment Status, and Notification Status.
 * Implements the 25-event makeup e-commerce matrix with professional customer messaging
 * and dual-channel dispatch (PostgreSQL Realtime In-App + FCM Push Notification).
 */

import { supabase } from '../config/supabase.js';

export const NOTIFICATION_EVENT_TEMPLATES = {
  // 1. Order Placed
  order_placed: {
    category: 'order_status',
    title: 'Order Placed Successfully',
    formatMessage: ({ orderNumber }) => `Your makeup order #${orderNumber} has been placed successfully.`
  },
  // 2. Order Confirmed
  order_confirmed: {
    category: 'order_status',
    title: 'Order Confirmed',
    formatMessage: ({ orderNumber }) => `Your makeup order #${orderNumber} has been verified and confirmed by the store.`
  },
  // 3. Payment Successful
  payment_success: {
    category: 'payment',
    title: 'Payment Successful',
    formatMessage: ({ orderNumber }) => `Your payment for order #${orderNumber} was successful.`
  },
  // 4. Payment Failed
  payment_failed: {
    category: 'payment',
    title: 'Payment Failed',
    formatMessage: ({ orderNumber }) => `Payment for order #${orderNumber} could not be processed. Please retry to secure your items.`
  },
  // 5. Payment Pending
  payment_pending: {
    category: 'payment',
    title: 'Payment Pending',
    formatMessage: ({ orderNumber }) => `We are awaiting payment confirmation for order #${orderNumber}.`
  },
  // 6. Order Processing
  processing: {
    category: 'order_status',
    title: 'Order Being Prepared',
    formatMessage: ({ orderNumber }) => `Your order #${orderNumber} is being prepared by our beauty specialists.`
  },
  // 7. Order Packed
  packing: {
    category: 'order_status',
    title: 'Your Order Is Packed',
    formatMessage: ({ orderNumber }) => `Your order #${orderNumber} has been packed and is being prepared for dispatch.`
  },
  // 8. Order Shipped / Ready for Dispatch
  ready_to_dispatch: {
    category: 'order_status',
    title: 'Order Ready for Dispatch',
    formatMessage: ({ orderNumber }) => `Your order #${orderNumber} is staged and ready for courier pickup.`
  },
  shipped: {
    category: 'order_status',
    title: 'Order Shipped',
    formatMessage: ({ orderNumber }) => `Your order #${orderNumber} has been shipped. Check your order details for the latest tracking information.`
  },
  // 9. Tracking Updated
  tracking_updated: {
    category: 'order_status',
    title: 'Shipment Tracking Updated',
    formatMessage: ({ orderNumber, trackingNumber }) => `Tracking details updated for order #${orderNumber}${trackingNumber ? `: ${trackingNumber}` : '.'}`
  },
  // 10. Out for Delivery
  out_for_delivery: {
    category: 'order_status',
    title: 'Out for Delivery',
    formatMessage: ({ orderNumber }) => `Your order #${orderNumber} is out for delivery.`
  },
  // 11. Delivery Delayed
  delivery_delayed: {
    category: 'order_status',
    title: 'Delivery Delayed',
    formatMessage: ({ orderNumber, reason, expectedDate }) =>
      `Your order delivery has been delayed due to ${reason || 'operational reasons'}. The revised expected delivery date is ${expectedDate || 'shortly'}. We apologize for the inconvenience.`
  },
  delayed: {
    category: 'order_status',
    title: 'Delivery Delayed',
    formatMessage: ({ orderNumber, reason, expectedDate }) =>
      `Your order delivery has been delayed due to ${reason || 'operational reasons'}. The revised expected delivery date is ${expectedDate || 'shortly'}. We apologize for the inconvenience.`
  },
  // 12. Delivered / Completed
  delivered: {
    category: 'order_status',
    title: 'Order Delivered',
    formatMessage: () => 'Your order has been successfully delivered. Thank you for shopping with us!'
  },
  final_delivery: {
    category: 'order_status',
    title: 'All Items Delivered',
    formatMessage: () => 'All items from your order have now been delivered successfully.'
  },
  remaining_delivery: {
    category: 'order_status',
    title: 'Remaining Items Scheduled',
    formatMessage: ({ expectedDate }) => `The remaining items from your order are scheduled for delivery on ${expectedDate || 'the upcoming delivery slot'}.`
  },
  completed: {
    category: 'order_status',
    title: 'Order Completed',
    formatMessage: ({ orderNumber }) => `Your order #${orderNumber} has been completed.`
  },
  // 13. Cancellation Requested
  cancellation_requested: {
    category: 'cancellation',
    title: 'Cancellation Requested',
    formatMessage: ({ orderNumber }) => `Cancellation request submitted for order #${orderNumber}. Our team is reviewing it.`
  },
  // 14. Cancellation Approved
  cancellation_approved: {
    category: 'cancellation',
    title: 'Cancellation Approved',
    formatMessage: ({ orderNumber }) => `Your cancellation request for order #${orderNumber} was approved.`
  },
  // 15. Cancellation Rejected
  cancellation_rejected: {
    category: 'cancellation',
    title: 'Cancellation Not Approved',
    formatMessage: ({ orderNumber, reason }) => `Cancellation for order #${orderNumber} could not be approved${reason ? `: ${reason}` : ' as items are already in transit.'}`
  },
  // 16. Cancelled
  cancelled: {
    category: 'cancellation',
    title: 'Order Cancelled',
    formatMessage: ({ orderNumber, reason }) => `Your order #${orderNumber} has been cancelled${reason ? `. Reason: ${reason}` : '. Check your order details for further information.'}`
  },
  // 17. Return Requested
  return_requested: {
    category: 'return',
    title: 'Return Requested',
    formatMessage: ({ orderNumber }) => `Return request received for order #${orderNumber}. We are evaluating your request.`
  },
  // 18. Return Approved
  return_approved: {
    category: 'return',
    title: 'Return Approved',
    formatMessage: ({ orderNumber }) => `Return approved for order #${orderNumber}. Please package the beauty items safely.`
  },
  // 19. Return Rejected
  return_rejected: {
    category: 'return',
    title: 'Return Request Declined',
    formatMessage: ({ orderNumber, reason }) => `Return for order #${orderNumber} could not be accepted${reason ? `: ${reason}` : ' under our hygiene policy.'}`
  },
  // 20. Refund Initiated
  refund_initiated: {
    category: 'refund',
    title: 'Refund Initiated',
    formatMessage: ({ orderNumber, amount }) => `A refund${amount ? ` of ₹${amount}` : ''} has been initiated for order #${orderNumber}.`
  },
  // 21. Refund Completed
  refund_completed: {
    category: 'refund',
    title: 'Refund Completed',
    formatMessage: ({ orderNumber, amount }) => `Your refund${amount ? ` of ₹${amount}` : ''} for order #${orderNumber} has been completed.`
  },
  // 22. Refund Failed
  refund_failed: {
    category: 'refund',
    title: 'Refund Issue',
    formatMessage: ({ orderNumber }) => `Refund processing encountered an issue for order #${orderNumber}. Support is reviewing.`
  },
  // 23. Partial Order Fulfillment
  partially_delivered: {
    category: 'order_status',
    title: 'Order Partially Delivered',
    formatMessage: ({ orderNumber, deliveredQty, productName, remainingQty, expectedDate }) => {
      if (deliveredQty !== undefined && productName) {
        return `Your order has been partially delivered. We have delivered ${deliveredQty} of ${productName}. The remaining quantity is ${remainingQty ?? 0}. Expected delivery: ${expectedDate || 'soon'}.`;
      }
      return `Available items from order #${orderNumber} have been delivered. Remaining items will follow shortly.`;
    }
  },
  // 24. Product Unavailable / Store Rejected
  rejected: {
    category: 'order_status',
    title: 'Order Fulfillment Update',
    formatMessage: ({ orderNumber, reason }) => `We are unable to fulfill order #${orderNumber}${reason ? `: ${reason}` : '. Any payments will be refunded promptly.'}`
  },
  // 25. Action Required
  action_required: {
    category: 'system',
    title: 'Action Required',
    formatMessage: ({ orderNumber, instructions }) => `Please review order #${orderNumber} and complete the requested action${instructions ? `: ${instructions}` : '.'}`
  }
};

/**
 * Validates whether a requested order status transition is allowed.
 * Prevents invalid backwards moves from terminal states like 'delivered' or 'cancelled'.
 */
export function isValidStatusTransition(currentStatus, newStatus) {
  if (!currentStatus || currentStatus === newStatus) return true;
  
  const normCurrent = currentStatus.toLowerCase();
  const normNew = newStatus.toLowerCase();

  // Terminal states cannot transition back to active fulfillment states
  if (normCurrent === 'delivered' || normCurrent === 'completed') {
    return ['return_requested', 'return_approved', 'return_rejected', 'refund_initiated', 'refund_completed'].includes(normNew);
  }
  if (normCurrent === 'cancelled' || normCurrent === 'rejected') {
    return ['refund_initiated', 'refund_completed', 'refund_failed'].includes(normNew);
  }

  return true;
}

const recentNotificationCache = new Map();
const DEDUPE_WINDOW_MS = 5000;

/**
 * Dispatches an order event notification to:
 * 1. public.notifications table (picked up instantly by customer app PostgreSQL Realtime)
 * 2. Device FCM Push notification (when customer has registered FCM token)
 */
export async function dispatchOrderNotification({
  eventType,
  orderId,
  orderNumber,
  userId,
  userPhone,
  customTitle = null,
  customMessage = null,
  meta = {}
}) {
  const dedupeKey = `${orderId}_${eventType}_${meta?.batchKey || ''}`;
  const now = Date.now();
  const prev = recentNotificationCache.get(dedupeKey);
  if (prev && now - prev < DEDUPE_WINDOW_MS) {
    return { skipped: true, reason: 'duplicate_prevented' };
  }
  recentNotificationCache.set(dedupeKey, now);
  const template = NOTIFICATION_EVENT_TEMPLATES[eventType] || {
    category: 'order_status',
    title: 'Order Status Update',
    formatMessage: () => `Order #${orderNumber || orderId} status has been updated to ${eventType}.`
  };

  const cleanOrderNum = orderNumber || (orderId ? String(orderId).slice(-6).toUpperCase() : '');
  const title = customTitle || template.title;
  const message = customMessage || template.formatMessage({
    orderNumber: cleanOrderNum,
    ...meta
  });

  const notificationId = `notif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const targetUser = userId || userPhone || 'all';

  const notificationRecord = {
    id: notificationId,
    user_id: targetUser,
    target: 'customer',
    title,
    message,
    type: template.category,
    data: {
      orderId,
      orderNumber: cleanOrderNum,
      eventType,
      timestamp: new Date().toISOString(),
      ...meta
    },
    is_read: false,
    created_at: new Date().toISOString()
  };

  // 1. Insert into public.notifications
  try {
    const { error } = await supabase.from('notifications').insert(notificationRecord);
    if (error) {
      console.warn('[dispatchOrderNotification] PostgreSQL insert warning:', error.message);
    }
  } catch (err) {
    console.warn('[dispatchOrderNotification] Non-fatal notification insert error:', err);
  }

  // 2. Trigger Outside-App FCM Push Notification
  try {
    if (targetUser && targetUser !== 'all') {
      await sendFcmPush({
        userIdentifier: targetUser,
        title,
        body: message,
        data: {
          orderId: String(orderId || ''),
          orderNumber: String(cleanOrderNum),
          eventType: String(eventType)
        }
      });
    }
  } catch (pushErr) {
    console.warn('[dispatchOrderNotification] FCM push delivery notice:', pushErr);
  }

  return notificationRecord;
}

/**
 * Sends outside-app FCM Push Notification.
 * Checks user's stored FCM token and dispatches push payload.
 */
async function sendFcmPush({ userIdentifier, title, body, data = {} }) {
  try {
    // Primary: Next.js FCM HTTP v1 API route (/api/notifications/push)
    if (typeof fetch === 'function') {
      try {
        const res = await fetch('/api/notifications/push', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userIdentifier, title, body, data }),
        });
        if (res.ok) {
          const json = await res.json().catch(() => ({}));
          if (json?.sent) return { sent: true, response: json };
          if (json?.reason === 'no_token') return { sent: false, reason: 'no_token' };
        }
      } catch {
        // Fall through to legacy Supabase Edge Function if available
      }
    }

    // Attempt to lookup FCM token from users table
    const { data: userRecord } = await supabase
      .from('users')
      .select('fcm_token, phone, id')
      .or(`phone.eq.${userIdentifier},id.eq.${userIdentifier}`)
      .single();

    const fcmToken = userRecord?.fcm_token;
    if (!fcmToken) {
      return { sent: false, reason: 'no_token' };
    }

    // Fallback: Edge Function (send-fcm-push) if Supabase Functions is configured
    if (typeof supabase?.functions?.invoke === 'function') {
      const { data: fnData, error: fnErr } = await supabase.functions.invoke('send-fcm-push', {
        body: {
          token: fcmToken,
          title,
          body,
          data
        }
      });
      if (fnErr) {
        console.warn('[sendFcmPush] Edge function send-fcm-push warning:', fnErr.message || fnErr);
        return { sent: false, reason: 'edge_function_error', error: fnErr.message };
      }
      return { sent: true, response: fnData };
    }

    return { sent: false, reason: 'functions_unavailable' };
  } catch (e) {
    console.warn('[sendFcmPush] Non-blocking push notification error:', e);
    return { sent: false, error: e.message };
  }
}

/**
 * Sends targeted or store-wide notifications directly to customer device notification trays.
 * Supports audience: 'all' | 'b2b' | 'b2c' | 'salon' | 'artist' | 'beautician'
 * Logs delivery to public.notifications audit history table.
 */
export async function dispatchBroadcastNotification({
  audience = 'all',
  title,
  message,
  data = {}
}) {
  const notifId = `notif_bc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const cleanTitle = String(title || 'Salbeau Special Update').trim();
  const cleanMsg = String(message || '').trim();

  const record = {
    id: notifId,
    user_id: audience,
    target: audience,
    title: cleanTitle,
    message: cleanMsg,
    type: 'broadcast',
    data: {
      audience,
      timestamp: new Date().toISOString(),
      ...data
    },
    is_read: false,
    created_at: new Date().toISOString()
  };

  try {
    const { error } = await supabase.from('notifications').insert(record);
    if (error) console.warn('[dispatchBroadcastNotification] insert warning:', error.message);
  } catch (err) {
    console.warn('[dispatchBroadcastNotification] insert error:', err);
  }

  return record;
}

