import React from 'react';
import { AlertTriangle, Ban, CheckCircle2, Package, X } from 'lucide-react';

export const OrderRejectionDrawer = ({
  isOpen,
  orderId,
  rejectionReasonText,
  setRejectionReasonText,
  customRejectionReason,
  setCustomRejectionReason,
  onClose,
  onConfirm,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex justify-end animate-fade-in">
      <div className="bg-white h-full overflow-y-auto rounded-none border-l border-pink-100/90 shadow-2xl w-full max-w-md p-6 relative overflow-hidden animate-fade-in">
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-pink-100/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold shadow-2xs border border-rose-100">
              <Ban size={20} />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-gray-900 tracking-wide uppercase">
                Reject Order #{orderId}
              </h3>
              <span className="text-[11px] text-gray-400 font-medium block">
                Specify store rejection reason
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-gray-100 hover:bg-pink-100 text-gray-500 hover:text-[#D81B60] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={onConfirm} className="space-y-4 text-xs">
          <div>
            <label className="block text-gray-800 font-bold mb-1.5">Rejection Reason</label>
            <select
              value={rejectionReasonText}
              onChange={(e) => setRejectionReasonText(e.target.value)}
              className="w-full p-3 rounded-xl border border-pink-100 outline-none focus:border-[#D81B60] bg-white font-medium text-xs text-gray-900 cursor-pointer shadow-2xs"
            >
              <option value="Out of stock">Out of stock</option>
              <option value="Store closed for day">Store closed for day</option>
              <option value="Address non-serviceable">Address non-serviceable</option>
              <option value="Item price mismatch">Item price mismatch</option>
              <option value="Other">Other Reason</option>
            </select>
          </div>

          {rejectionReasonText === 'Other' && (
            <div>
              <label className="block text-gray-800 font-bold mb-1.5">Custom Reason</label>
              <input
                type="text"
                required
                placeholder=""
                value={customRejectionReason}
                onChange={(e) => setCustomRejectionReason(e.target.value)}
                className="w-full p-3 rounded-xl border border-pink-100 outline-none focus:border-[#D81B60] bg-white font-medium text-xs text-gray-900 shadow-2xs"
              />
            </div>
          )}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="w-1/3 bg-gray-100 hover:bg-gray-200 text-gray-700 py-3 rounded-xl font-bold transition-all text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="w-2/3 bg-rose-600 hover:bg-rose-700 text-white py-3 rounded-xl font-bold shadow-sm hover:shadow-md transition-all active:scale-[0.99] flex items-center justify-center gap-1.5 cursor-pointer text-xs"
            >
              <Ban size={15} /> Confirm Store Rejection
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const OrderAcceptanceDrawer = ({
  isOpen,
  order,
  itemsConfirmedAvailable,
  setItemsConfirmedAvailable,
  onClose,
  onSwitchToReject,
  onConfirm,
}) => {
  if (!isOpen || !order) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex justify-end animate-fade-in">
      <div className="bg-white rounded-none border-l border-pink-100 shadow-2xl w-full max-w-lg p-6 relative overflow-hidden animate-fade-in h-full overflow-y-auto">
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-pink-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shadow-2xs border border-emerald-100">
              <CheckCircle2 size={22} />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-gray-900 tracking-wide uppercase">
                Accept Order #{order.orderNumber || order.order_number || order.id}
              </h3>
              <span className="text-[11px] text-gray-500 font-medium block">
                Customer: <strong className="text-gray-800">{order.userName || 'Customer'}</strong> ({order.userRole || 'General'})
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-gray-100 hover:bg-pink-100 text-gray-500 hover:text-[#D81B60] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="bg-amber-50/90 border border-amber-200 rounded-2xl p-3.5 mb-4 text-xs text-amber-900 space-y-1">
          <div className="flex items-center gap-2 font-black text-amber-800 uppercase tracking-wider text-[11px]">
            <AlertTriangle size={15} className="text-amber-600 shrink-0" />
            <span>Physical Fulfillment Verification</span>
          </div>
          <p className="text-[11.5px] leading-relaxed text-amber-950 font-medium">
            Inventory tracking is removed from the system. Confirm that all items in this order are available for fulfillment before accepting.
          </p>
        </div>

        <div className="space-y-2 mb-4">
          <label className="block text-[11px] font-black text-gray-700 uppercase tracking-wider">
            Order Line Items ({Array.isArray(order.items) ? order.items.length : 0})
          </label>
          <div className="rounded-2xl border border-gray-100 bg-gray-50/70 p-2.5 max-h-48 overflow-y-auto space-y-2">
            {Array.isArray(order.items) && order.items.length > 0 ? (
              order.items.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between p-2 rounded-xl bg-white border border-gray-100 shadow-2xs text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-white border border-pink-100 overflow-hidden shrink-0 flex items-center justify-center">
                      {item.product?.image || item.product?.imageUrl ? (
                        <img src={item.product?.image || item.product?.imageUrl} alt={item.product?.name} className="w-full h-full object-cover" />
                      ) : (
                        <Package size={14} className="text-pink-300" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="font-bold text-gray-900 truncate block text-[11.5px]">
                        {item.product?.name || item.name || 'Product Item'}
                      </span>
                      {item.shade && (
                        <span className="text-[10px] text-gray-500 font-medium flex items-center gap-1">
                          {item.shade.hexColor && (
                            <span className="w-2 h-2 rounded-full inline-block border border-gray-300" style={{ backgroundColor: item.shade.hexColor }} />
                          )}
                          Variant: {item.shade.name || item.shade.title || 'Standard'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="px-2 py-0.5 rounded-full bg-white border border-pink-200 text-[#D81B60] font-extrabold text-[11px]">
                      Qty: {item.quantity || 1}
                    </span>
                    <span className="block font-bold text-gray-800 text-[11px] mt-0.5">
                      ₹{item.unitPrice ? (item.unitPrice * (item.quantity || 1)).toFixed(2) : (item.price || 0)}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-gray-400 italic text-center py-2 text-xs">
                {order.itemDescription || 'Standard Package'}
              </p>
            )}
          </div>
        </div>

        <div className="p-3 rounded-2xl bg-emerald-50/50 border border-emerald-200 mb-5">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={itemsConfirmedAvailable}
              onChange={(e) => setItemsConfirmedAvailable(e.target.checked)}
              className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-gray-300 mt-0.5 cursor-pointer"
            />
            <span className="text-xs font-bold text-gray-800 leading-snug">
              I confirm that all items in this order are physically verified and ready for packaging &amp; fulfillment.
            </span>
          </label>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onSwitchToReject}
            className="w-1/3 bg-rose-50 hover:bg-rose-100 text-rose-700 py-3 rounded-xl font-bold transition-all text-xs border border-rose-200 cursor-pointer text-center"
          >
            Unavailable? Reject
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-1/4 bg-gray-100 hover:bg-gray-200 text-gray-700 py-3 rounded-xl font-bold transition-all text-xs cursor-pointer text-center"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!itemsConfirmedAvailable}
            onClick={onConfirm}
            className={`w-1/2 py-3 rounded-xl font-bold shadow-sm transition-all flex items-center justify-center gap-1.5 text-xs ${
              itemsConfirmedAvailable
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer active:scale-[0.99] shadow-md'
                : 'bg-gray-200 text-gray-400 cursor-not-allowed'
            }`}
          >
            <CheckCircle2 size={15} /> Confirm &amp; Accept
          </button>
        </div>
      </div>
    </div>
  );
};
