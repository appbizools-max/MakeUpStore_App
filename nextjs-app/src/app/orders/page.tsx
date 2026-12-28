'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { StoreHeader } from '@/components/store/StoreHeader';
import { useStore } from '@/components/store/StoreContext';

interface OrderRow {
  id: string;
  order_number: string;
  status: string;
  payment_method: string;
  payment_status: string;
  total_amount: number;
  created_at: string;
}

export default function OrdersPage() {
  const { user } = useStore();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    fetch('/api/orders', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setOrders(d.orders || []))
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <div className="min-h-screen bg-white">
      <StoreHeader />
      <main className="max-w-4xl mx-auto px-4 py-8">
        <h1 className="text-lg font-black text-gray-900 mb-6">My Orders</h1>
        {!user ? (
          <div className="p-10 text-center border rounded-2xl">
            <p className="text-xs font-bold text-gray-600 mb-3">Sign in to view your order history.</p>
            <Link href="/login" className="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold">Sign In</Link>
          </div>
        ) : loading ? (
          <div className="h-40 rounded-2xl bg-gray-100 animate-pulse" />
        ) : orders.length === 0 ? (
          <div className="p-10 text-center border rounded-2xl text-xs font-semibold text-gray-500">No orders placed yet.</div>
        ) : (
          <div className="space-y-3">
            {orders.map((o) => (
              <div key={o.id} className="p-4 rounded-2xl border border-gray-100 flex items-center justify-between">
                <div>
                  <p className="text-xs font-black text-gray-900">{o.order_number}</p>
                  <p className="text-[11px] text-gray-500">{new Date(o.created_at).toLocaleString()}</p>
                  <p className="text-[11px] font-bold text-brand-600 uppercase mt-1">{o.status} • {o.payment_method.toUpperCase()}</p>
                </div>
                <p className="text-sm font-black text-gray-900">₹{o.total_amount}</p>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
