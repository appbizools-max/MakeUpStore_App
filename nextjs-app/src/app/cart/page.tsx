'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { StoreHeader } from '@/components/store/StoreHeader';
import { useStore } from '@/components/store/StoreContext';

export default function CartPage() {
  const { user, cart, cartTotal, updateQty, clearCart } = useStore();
  const router = useRouter();
  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'upi'>('cod');
  const [upiReference, setUpiReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const deliveryFee = cartTotal >= 499 || cartTotal === 0 ? 0 : 49;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!user) {
      router.push('/login');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName || user.name || 'Customer',
          customerPhone: customerPhone || user.phone || '',
          deliveryAddress,
          paymentMethod,
          upiReference,
          items: cart.map((c) => ({
            productId: c.productId,
            shadeId: c.shadeId,
            quantity: c.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to place order');
        return;
      }
      clearCart();
      router.push('/orders');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white">
      <StoreHeader />
      <main className="max-w-5xl mx-auto px-4 py-8">
        <h1 className="text-lg font-black text-gray-900 mb-6">Shopping Bag</h1>

        {cart.length === 0 ? (
          <div className="p-12 text-center border border-dashed border-gray-200 rounded-2xl">
            <p className="text-sm font-bold text-gray-700">Your bag is empty</p>
            <Link href="/" className="inline-block mt-4 px-5 py-2.5 rounded-xl bg-brand-600 text-white text-xs font-bold">
              Browse Products
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-3">
              {cart.map((item) => (
                <div key={item.key} className="p-4 rounded-2xl border border-gray-100 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {item.image ? (
                      <img src={item.image} alt={item.name} className="w-16 h-16 object-contain rounded-xl bg-transparent" />
                    ) : null}
                    <div>
                      <p className="text-xs font-bold text-gray-900">{item.name}</p>
                      {item.shadeName && <p className="text-[11px] font-semibold text-brand-600">Shade: {item.shadeName}</p>}
                      <p className="text-[10px] text-gray-400">SKU: {item.sku}</p>
                      <p className="text-xs font-black text-gray-900 mt-1">₹{item.unitPrice}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => updateQty(item.key, -1)} className="w-7 h-7 rounded-lg bg-gray-100 font-bold">-</button>
                    <span className="text-xs font-black w-6 text-center">{item.quantity}</span>
                    <button type="button" onClick={() => updateQty(item.key, 1)} className="w-7 h-7 rounded-lg bg-gray-100 font-bold">+</button>
                    <button type="button" onClick={() => updateQty(item.key, -item.quantity)} className="p-1.5 text-rose-500">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handlePlaceOrder} className="p-5 rounded-2xl border border-pink-100 bg-pink-50/30 space-y-3 h-fit">
              <h2 className="text-sm font-black text-gray-900">Checkout Details</h2>
              {error && <p className="text-xs font-bold text-rose-600 bg-rose-50 p-2 rounded-lg">{error}</p>}
              <input
                required
                placeholder="Full Name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 bg-white"
              />
              <input
                required
                placeholder="Phone Number (10 digits)"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 bg-white"
              />
              <textarea
                required
                rows={3}
                placeholder="Full Delivery Address"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 bg-white"
              />
              <div className="flex gap-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cod')}
                  className={`flex-1 py-2 rounded-xl border ${paymentMethod === 'cod' ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700'}`}
                >
                  Cash on Delivery
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('upi')}
                  className={`flex-1 py-2 rounded-xl border ${paymentMethod === 'upi' ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700'}`}
                >
                  UPI Payment
                </button>
              </div>
              {paymentMethod === 'upi' && (
                <input
                  required
                  placeholder="UPI Transaction / UTR Reference"
                  value={upiReference}
                  onChange={(e) => setUpiReference(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 bg-white"
                />
              )}
              <div className="pt-2 border-t border-pink-100 text-xs space-y-1">
                <div className="flex justify-between"><span>Subtotal</span><b>₹{cartTotal}</b></div>
                <div className="flex justify-between"><span>Delivery</span><b>{deliveryFee === 0 ? 'FREE' : `₹${deliveryFee}`}</b></div>
                <div className="flex justify-between text-sm font-black text-gray-900 pt-1">
                  <span>Total</span><span>₹{cartTotal + deliveryFee}</span>
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-black uppercase"
              >
                {submitting ? 'Placing Order...' : user ? 'Place Order' : 'Sign In to Place Order'}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
