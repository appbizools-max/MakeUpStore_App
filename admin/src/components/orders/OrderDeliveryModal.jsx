import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  Package,
  AlertTriangle,
  Clock,
  Truck,
  Calendar,
  Loader2,
  Check
} from 'lucide-react';
import {
  PARTIAL_DELIVERY_REASONS,
  DELAY_REASONS,
  computeOrderDeliverySummary,
  applyCompleteDelivery,
  applyPartialOrRemainingDelivery,
  applyDeliveryDelayReport
} from '../../utils/deliveryWorkflowEngine';

const PUSH_NOTIFICATION_PRESETS = [
  {
    id: 'partial_delivery',
    label: 'Partial Delivery Update',
    description: 'Notify customer that available items are delivering now and remaining items will follow later.',
    engineReason: PARTIAL_DELIVERY_REASONS[0] || 'Remaining stock is unavailable'
  },
  {
    id: 'out_of_stock',
    label: 'Out of Stock Update',
    description: 'Notify customer that some products are temporarily out of stock and will be delivered once restocked.',
    engineReason: 'Temporarily out of stock'
  },
  {
    id: 'product_update',
    label: 'Product Availability / ETA Update',
    description: 'Send a push notification with updated product availability and expected delivery date.',
    engineReason: 'Product availability update'
  }
];

export default function OrderDeliveryModal({
  isOpen,
  onClose,
  order,
  currentAuthUser,
  onSubmitDeliveryAction,
  onConfirmOrder
}) {
  const [activeMode, setActiveMode] = useState('summary'); // 'summary' | 'complete' | 'partial' | 'delay' | 'history'
  const [completeNotes, setCompleteNotes] = useState('');
  const [deliveriesByIndex, setDeliveriesByIndex] = useState({});
  const [selectedNotifPresets, setSelectedNotifPresets] = useState(['partial_delivery']);
  const [sendPushNotification, setSendPushNotification] = useState(true);
  const [expectedDate, setExpectedDate] = useState('');
  const [expectedTime, setExpectedTime] = useState('');
  const [expectedInDays, setExpectedInDays] = useState('');

  const [delayReason, setDelayReason] = useState(DELAY_REASONS[0]);
  const [delayDate, setDelayDate] = useState('');
  const [delayTime, setDelayTime] = useState('');
  const [delayNotes, setDelayNotes] = useState('');

  const [confirmStep, setConfirmStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const summary = useMemo(() => computeOrderDeliverySummary(order), [order]);
  const status = String(order?.status || 'placed').toLowerCase();
  const isCompleted = status === 'delivered' || status === 'completed';
  const isCancelled = status === 'cancelled' || status === 'rejected';
  const isPartiallyDelivered = status === 'partially_delivered';
  const isDelayed = status === 'delayed';
  const isNewOrder = status === 'placed';

  useEffect(() => {
    if (!isOpen || !order) return;
    setActiveMode(isCompleted ? 'history' : 'summary');
    setConfirmStep(false);
    setErrorMsg('');
    setSuccessMsg('');
    setCompleteNotes('');
    setSelectedNotifPresets(['partial_delivery']);
    setSendPushNotification(true);
    setDelayNotes('');
    setExpectedInDays('');

    const initDeliveries = {};
    summary.items.forEach((it, idx) => {
      initDeliveries[idx] = isPartiallyDelivered ? it.remainingQty : it.remainingQty;
    });
    setDeliveriesByIndex(initDeliveries);

    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    setExpectedDate(order.expectedDeliveryDate || order.expected_delivery_date || tomorrow);
    setDelayDate(order.expectedDeliveryDate || order.expected_delivery_date || tomorrow);
  }, [isOpen, order?.id]);

  if (!isOpen || !order) return null;

  const deliveryHistory = Array.isArray(order.deliveryHistory)
    ? order.deliveryHistory
    : (Array.isArray(order.delivery_history) ? order.delivery_history : []);

  const handleDaysChange = (daysStr) => {
    setExpectedInDays(daysStr);
    const days = Number(daysStr);
    if (days > 0 && days <= 365) {
      const target = new Date(Date.now() + days * 86400000).toISOString().split('T')[0];
      setExpectedDate(target);
    }
  };

  const updatedBy = {
    id: currentAuthUser?.id || 'admin',
    name: currentAuthUser?.fullName || currentAuthUser?.name || 'Admin'
  };

  const handleExecuteAction = async () => {
    setErrorMsg('');
    let result = null;

    if (activeMode === 'complete') {
      result = applyCompleteDelivery(order, { notes: completeNotes, updatedBy });
    } else if (activeMode === 'partial') {
      const chosenPresets = PUSH_NOTIFICATION_PRESETS.filter(p => selectedNotifPresets.includes(p.id));
      const primaryPreset = chosenPresets[0] || PUSH_NOTIFICATION_PRESETS[0];
      const combinedNote = sendPushNotification
        ? chosenPresets.map(p => p.label).join(' • ')
        : 'Push notification skipped by admin';
      result = applyPartialOrRemainingDelivery(order, {
        deliveriesByIndex,
        reason: primaryPreset.engineReason,
        expectedDate,
        expectedTime,
        notes: combinedNote,
        sendPushNotification,
        notificationTypes: selectedNotifPresets,
        updatedBy,
        isRemainingMode: isPartiallyDelivered
      });
    } else if (activeMode === 'delay') {
      result = applyDeliveryDelayReport(order, {
        reason: delayReason,
        expectedDate: delayDate,
        expectedTime: delayTime,
        notes: delayNotes,
        updatedBy
      });
    }

    if (!result || !result.valid) {
      setErrorMsg(result?.errors?.join(' ') || 'Please check all required fields.');
      setConfirmStep(false);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitDeliveryAction(order.id, result);
      setSuccessMsg('Delivery status updated and customer notified.');
      setConfirmStep(false);
      setActiveMode('history');
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to save delivery update.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex justify-end">
 <div className="bg-white rounded-none border-l border-pink-100/90 shadow-2xl w-full sm:max-w-2xl h-full flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-pink-100 bg-[#FFF5F8]/70">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white flex items-center justify-center shadow-sm shrink-0">
              <Truck size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-extrabold text-gray-900 truncate">
                Delivery Management — #{order.orderNumber || order.order_number || String(order.id).slice(-6).toUpperCase()}
              </h3>
              <p className="text-xs text-gray-500 truncate">
                {order.userName} • {order.phone || 'No phone'} • {order.placedAt || 'N/A'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white border border-pink-100 hover:bg-pink-50 text-gray-500 hover:text-[#D81B60] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Order & Delivery Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            <div className="bg-[#FFF5F8] border border-pink-100 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-gray-500">Ordered Qty</div>
              <div className="text-base font-extrabold text-gray-900">{summary.totalOrderedQty}</div>
            </div>
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-emerald-700">Delivered Qty</div>
              <div className="text-base font-extrabold text-emerald-800">{summary.totalDeliveredQty}</div>
            </div>
            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-amber-800">Remaining Qty</div>
              <div className="text-base font-extrabold text-amber-900">{summary.totalRemainingQty}</div>
            </div>
            <div className="bg-white border border-pink-100 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-gray-500">Expected Date</div>
              <div className="text-xs font-bold text-gray-900 mt-1">
                {order.expectedDeliveryDate || order.expected_delivery_date || 'Not set'}
              </div>
            </div>
            <div className="bg-white border border-pink-100 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-gray-500">Order Total</div>
              <div className="text-base font-extrabold text-[#D81B60]">₹{Number(order.totalAmount || 0).toLocaleString('en-IN')}</div>
            </div>
          </div>

          {/* Contextual Action Bar */}
          <div className="flex flex-wrap items-center gap-2 border-b border-pink-100 pb-3">
            {isNewOrder && onConfirmOrder && (
              <button
                type="button"
                onClick={async () => {
                  await onConfirmOrder(order.id);
                  setSuccessMsg('Order confirmed!');
                }}
                className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
              >
                <Check size={14} /> Confirm Order
              </button>
            )}

            {!isCompleted && !isCancelled && (
              <>
                <button
                  type="button"
                  onClick={() => { setActiveMode('complete'); setConfirmStep(false); setErrorMsg(''); }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 transition-all ${
                    activeMode === 'complete'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  <CheckCircle2 size={14} /> Complete Delivery
                </button>

                <button
                  type="button"
                  onClick={() => { setActiveMode('partial'); setConfirmStep(false); setErrorMsg(''); }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 transition-all ${
                    activeMode === 'partial'
                      ? 'bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white shadow-sm'
                      : 'bg-[#FFF5F8] text-[#D81B60] border border-pink-200 hover:bg-pink-100/60'
                  }`}
                >
                  <Package size={14} /> {isPartiallyDelivered ? 'Deliver Remaining Items' : 'Partial Delivery'}
                </button>

                <button
                  type="button"
                  onClick={() => { setActiveMode('delay'); setConfirmStep(false); setErrorMsg(''); }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 transition-all ${
                    activeMode === 'delay'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  <AlertTriangle size={14} /> {isDelayed ? 'Update Expected Delivery' : 'Report Delivery Delay'}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => { setActiveMode('history'); setConfirmStep(false); setErrorMsg(''); }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 ml-auto ${
                activeMode === 'history'
                  ? 'bg-gray-900 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <Clock size={14} /> Delivery History ({deliveryHistory.length})
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              {successMsg}
            </div>
          )}

          {/* SUMMARY VIEW: Product-wise Ordered / Delivered / Remaining */}
          {activeMode === 'summary' && (
            <div className="rounded-2xl border border-pink-100 overflow-x-auto">
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100 whitespace-nowrap">
                  <tr>
                    <th className="py-2.5 px-3 min-w-[160px]">Product</th>
                    <th className="py-2.5 px-2.5 text-center">Ordered</th>
                    <th className="py-2.5 px-2.5 text-center">Delivered</th>
                    <th className="py-2.5 px-2.5 text-center">Remaining</th>
                    <th className="py-2.5 px-2.5">Expected Date</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pink-100/60">
                  {summary.items.map(it => (
                    <tr key={it.index} className="hover:bg-pink-50/30">
                      <td className="py-2.5 px-3 font-semibold text-gray-900 min-w-[160px]">
                        {it.productName}
                        {it.shadeName && <span className="block text-[10px] text-gray-500">Shade: {it.shadeName}</span>}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-bold">{it.orderedQty}</td>
                      <td className="py-2.5 px-2.5 text-center font-bold text-emerald-700">{it.deliveredQty}</td>
                      <td className="py-2.5 px-2.5 text-center font-bold text-amber-700">{it.remainingQty}</td>
                      <td className="py-2.5 px-2.5 whitespace-nowrap">{it.expectedDeliveryDate || '—'}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10.5px] font-bold capitalize bg-pink-50 text-[#D81B60] border border-pink-100">
                          {String(it.deliveryStatus || 'placed').replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* OPTION 1: COMPLETE DELIVERY */}
          {activeMode === 'complete' && (
            <div className="bg-emerald-50/50 border border-emerald-200 rounded-2xl p-4 space-y-3 text-xs">
              <div className="font-bold text-emerald-900 text-sm">Confirm Complete Delivery</div>
              <p className="text-emerald-800">
                All <strong>{summary.totalRemainingQty}</strong> remaining item(s) will be marked as <strong>Delivered</strong> and the customer will receive a delivery confirmation notification.
              </p>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Delivery Notes (Optional)</label>
                <textarea
                  rows={2}
                  value={completeNotes}
                  onChange={(e) => setCompleteNotes(e.target.value)}
                  placeholder=""
                  className="w-full border border-emerald-200 rounded-xl px-3 py-2 bg-white"
                />
              </div>
            </div>
          )}

          {/* OPTION 2: PARTIAL / REMAINING DELIVERY */}
          {activeMode === 'partial' && (
            <div className="bg-[#FFF5F8]/60 border border-pink-100 rounded-2xl p-4 space-y-4 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="font-bold text-gray-900 text-sm">
                  {isPartiallyDelivered ? 'Deliver Remaining Items' : 'Partial Delivery — Choose Products to Deliver Now vs Later'}
                </div>
                <span className="text-[11px] font-semibold text-gray-500">
                  Select availability for each product
                </span>
              </div>

              <div className="rounded-xl border border-pink-100 bg-white overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100">
                    <tr>
                      <th className="py-2 px-3">Product</th>
                      <th className="py-2 px-3 text-center">Ordered</th>
                      <th className="py-2 px-3 text-center">Already Delivered</th>
                      <th className="py-2 px-3 text-center">Availability</th>
                      <th className="py-2 px-3 text-center">Deliver Now</th>
                      <th className="py-2 px-3 text-center">Deliver Later</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-pink-100/60">
                    {summary.items.map(it => {
                      const val = Number(deliveriesByIndex[it.index] ?? 0);
                      const liveRemaining = Math.max(0, it.remainingQty - Math.max(0, val));
                      const isDeliverNow = it.remainingQty > 0 && val > 0;
                      return (
                        <tr key={it.index}>
                          <td className="py-2.5 px-3 font-semibold text-gray-900">{it.productName}</td>
                          <td className="py-2.5 px-3 text-center">{it.orderedQty}</td>
                          <td className="py-2.5 px-3 text-center text-emerald-700 font-bold">{it.deliveredQty}</td>
                          <td className="py-2.5 px-3 text-center">
                            {it.remainingQty === 0 ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                                Completed
                              </span>
                            ) : (
                              <div className="inline-flex rounded-lg border border-pink-200 overflow-hidden bg-gray-50">
                                <button
                                  type="button"
                                  onClick={() => setDeliveriesByIndex(prev => ({ ...prev, [it.index]: it.remainingQty }))}
                                  className={`px-2 py-1 text-[10.5px] font-bold cursor-pointer transition-colors ${
                                    isDeliverNow
                                      ? 'bg-emerald-600 text-white'
                                      : 'text-gray-600 hover:bg-gray-100'
                                  }`}
                                >
                                  Deliver Now
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeliveriesByIndex(prev => ({ ...prev, [it.index]: 0 }))}
                                  className={`px-2 py-1 text-[10.5px] font-bold cursor-pointer transition-colors ${
                                    !isDeliverNow
                                      ? 'bg-amber-500 text-white'
                                      : 'text-gray-600 hover:bg-gray-100'
                                  }`}
                                >
                                  Deliver Later
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <input
                              type="number"
                              min={0}
                              max={it.remainingQty}
                              disabled={it.remainingQty === 0}
                              value={deliveriesByIndex[it.index] ?? 0}
                              onChange={(e) => setDeliveriesByIndex(prev => ({ ...prev, [it.index]: e.target.value }))}
                              className="w-16 text-center border border-pink-200 rounded-lg py-1 font-bold bg-white disabled:bg-gray-100"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold text-amber-800">{liveRemaining}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Expected Remaining Date & Time */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Expected Remaining Date</label>
                  <input
                    type="date"
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                    className="w-full border border-pink-200 rounded-xl px-2.5 py-2 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Or in X Days</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    placeholder=""
                    value={expectedInDays}
                    onChange={(e) => handleDaysChange(e.target.value)}
                    className="w-full border border-pink-200 rounded-xl px-2.5 py-2 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Expected Time (Optional)</label>
                  <input
                    type="time"
                    value={expectedTime}
                    onChange={(e) => setExpectedTime(e.target.value)}
                    className="w-full border border-pink-200 rounded-xl px-3 py-2 bg-white"
                  />
                </div>
              </div>

              {/* Push Notification Options (No manual reason writing) */}
              <div className="bg-white border border-pink-100 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-bold text-gray-900 text-xs">
                    Push Notification to Send Customer
                  </span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-bold text-[#D81B60]">
                    <input
                      type="checkbox"
                      checked={sendPushNotification}
                      onChange={(e) => setSendPushNotification(e.target.checked)}
                      className="w-3.5 h-3.5 accent-[#D81B60] rounded cursor-pointer"
                    />
                    <span>Send Push Notification</span>
                  </label>
                </div>

                {sendPushNotification && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {PUSH_NOTIFICATION_PRESETS.map((preset) => {
                      const isSelected = selectedNotifPresets.includes(preset.id);
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setSelectedNotifPresets(prev => {
                              if (prev.includes(preset.id)) {
                                return prev.length > 1 ? prev.filter(id => id !== preset.id) : prev;
                              }
                              return [...prev, preset.id];
                            });
                          }}
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'border-[#D81B60] bg-[#FFF0F5] text-[#D81B60] shadow-2xs'
                              : 'border-gray-200 bg-gray-50/70 text-gray-700 hover:border-pink-200'
                          }`}
                        >
                          <div className="font-bold text-[11px] flex items-center justify-between gap-1">
                            <span>{preset.label}</span>
                            {isSelected && <Check size={12} />}
                          </div>
                          <p className="text-[10px] text-gray-500 mt-0.5 leading-snug">
                            {preset.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* OPTION 3: REPORT DELIVERY DELAY */}
          {activeMode === 'delay' && (
            <div className="bg-amber-50/50 border border-amber-200 rounded-2xl p-4 space-y-3 text-xs">
              <div className="font-bold text-amber-900 text-sm">Report Delivery Delay</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Reason for Delay</label>
                  <select
                    value={delayReason}
                    onChange={(e) => setDelayReason(e.target.value)}
                    className="w-full border border-amber-200 rounded-xl px-3 py-2 bg-white"
                  >
                    {DELAY_REASONS.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Revised Expected Date</label>
                    <input
                      type="date"
                      value={delayDate}
                      onChange={(e) => setDelayDate(e.target.value)}
                      className="w-full border border-amber-200 rounded-xl px-2.5 py-2 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Time (Optional)</label>
                    <input
                      type="time"
                      value={delayTime}
                      onChange={(e) => setDelayTime(e.target.value)}
                      className="w-full border border-amber-200 rounded-xl px-2.5 py-2 bg-white"
                    />
                  </div>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Additional Notes {delayReason === 'Other' ? '(Mandatory)' : '(Optional)'}
                </label>
                <textarea
                  rows={2}
                  value={delayNotes}
                  onChange={(e) => setDelayNotes(e.target.value)}
                  placeholder=""
                  className="w-full border border-amber-200 rounded-xl px-3 py-2 bg-white"
                />
              </div>
            </div>
          )}

          {/* DELIVERY HISTORY TIMELINE */}
          {activeMode === 'history' && (
            <div className="space-y-2.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-500">Delivery Timeline</h4>
              {deliveryHistory.length === 0 ? (
                <div className="p-6 text-center text-xs text-gray-400 border border-dashed border-pink-200 rounded-2xl">
                  No delivery batch or delay records logged yet.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                  {deliveryHistory.map((h, i) => (
                    <div key={h.id || i} className="p-3.5 rounded-2xl border border-pink-100 bg-white text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-gray-900">{h.title || h.status}</span>
                        <span className="text-[11px] text-gray-500">
                          {h.timestamp ? new Date(h.timestamp).toLocaleString('en-IN') : ''} • By {h.updatedByName || 'Admin'}
                        </span>
                      </div>
                      {Array.isArray(h.deliveredItems) && h.deliveredItems.length > 0 && (
                        <div className="text-[11px] text-gray-700">
                          {h.deliveredItems.map((di, idx) => (
                            <span key={idx} className="inline-block mr-3">
                              • <strong>{di.productName}</strong>: Delivered {di.deliveredNow} (Remaining {di.remainingQty})
                            </span>
                          ))}
                        </div>
                      )}
                      {h.reason && <div className="text-[11px] text-amber-800 font-semibold">Reason: {h.reason}</div>}
                      {h.notes && <div className="text-[11px] text-gray-600">Notes: {h.notes}</div>}
                      <div className="flex items-center gap-3 text-[10px] text-gray-500 pt-1">
                        {h.expectedDeliveryDate && <span>Expected: {h.expectedDeliveryDate} {h.expectedDeliveryTime || ''}</span>}
                        <span>Notification: {h.notificationSent ? 'Sent to Customer' : 'Pending'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Confirmation & Submit Footer */}
          {['complete', 'partial', 'delay'].includes(activeMode) && (
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-pink-100">
              {!confirmStep ? (
                <button
                  type="button"
                  onClick={() => setConfirmStep(true)}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white text-xs font-bold shadow-sm hover:opacity-95 cursor-pointer"
                >
                  Review &amp; Submit
                </button>
              ) : (
                <div className="flex items-center gap-2 bg-[#FFF5F8] border border-pink-200 px-3 py-2 rounded-xl">
                  <span className="text-xs font-bold text-gray-800">Confirm update &amp; notify customer?</span>
                  <button
                    type="button"
                    onClick={() => setConfirmStep(false)}
                    className="px-3 py-1 rounded-lg bg-white border border-gray-200 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleExecuteAction}
                    className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white text-xs font-bold cursor-pointer flex items-center gap-1 disabled:opacity-50"
                  >
                    {submitting && <Loader2 size={12} className="animate-spin" />} Confirm &amp; Notify
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
