'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export interface CartItem {
  key: string;
  productId: string;
  shadeId?: string;
  name: string;
  shadeName?: string;
  sku: string;
  image: string;
  unitPrice: number;
  mrp: number;
  quantity: number;
}

export interface AuthUser {
  sub?: string;
  id?: string;
  actorType?: 'customer' | 'employee';
  role: string;
  name: string;
  phone?: string;
  email?: string;
  b2bVerified?: boolean;
}

interface StoreContextValue {
  user: AuthUser | null;
  authLoading: boolean;
  cart: CartItem[];
  cartCount: number;
  cartTotal: number;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  addToCart: (item: Omit<CartItem, 'key'>) => void;
  updateQty: (key: string, delta: number) => void;
  clearCart: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);
const CART_STORAGE_KEY = 'salbeau_next_cart_v1';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cart, setCart] = useState<CartItem[]>([]);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      const data = await res.json();
      setUser(data.authenticated ? data.user : null);
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) setCart(JSON.parse(saved));
    } catch {}
  }, [refreshSession]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {}
  }, [cart]);

  const logout = useCallback(async () => {
    await fetch('/api/auth/session', { method: 'DELETE' });
    setUser(null);
  }, []);

  const addToCart = useCallback((item: Omit<CartItem, 'key'>) => {
    const key = `${item.productId}_${item.shadeId || 'base'}`;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === key);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + item.quantity };
        return copy;
      }
      return [...prev, { ...item, key }];
    });
  }, []);

  const updateQty = useCallback((key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);
  const cartTotal = cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0);

  return (
    <StoreContext.Provider
      value={{ user, authLoading, cart, cartCount, cartTotal, refreshSession, logout, addToCart, updateQty, clearCart }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
