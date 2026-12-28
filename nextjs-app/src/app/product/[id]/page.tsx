'use client';

import React, { useEffect, useState, use } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { ArrowLeft, ShoppingBag } from 'lucide-react';
import { StoreHeader } from '@/components/store/StoreHeader';
import { useStore } from '@/components/store/StoreContext';
import { sanitizeSpecifications } from '@/lib/pricing';
import type { ProductRecord, ProductShade } from '@/components/store/ProductCard';

interface FullProduct extends ProductRecord {
  description?: string;
  attributes?: Record<string, unknown>;
}

export default function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, addToCart } = useStore();

  const [product, setProduct] = useState<FullProduct | null>(null);
  const [selectedShade, setSelectedShade] = useState<ProductShade | null>(null);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/products/${encodeURIComponent(id)}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        const p: FullProduct = data.product;
        setProduct(p);
        const shades = Array.isArray(p.shades) ? p.shades : [];
        const requestedShadeId = searchParams.get('shade');
        const matched = requestedShadeId ? shades.find((s) => s.id === requestedShadeId) : null;
        setSelectedShade(matched || shades[0] || null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, searchParams]);

  if (loading) {
    return (
      <div className="min-h-screen bg-white">
        <StoreHeader />
        <div className="max-w-5xl mx-auto p-6">
          <div className="h-96 rounded-2xl bg-gray-100 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-white">
        <StoreHeader />
        <div className="max-w-3xl mx-auto p-12 text-center">
          <p className="text-base font-bold text-gray-800">Product not found</p>
          <button
            type="button"
            onClick={() => router.push('/')}
            className="mt-4 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold"
          >
            Back to Store
          </button>
        </div>
      </div>
    );
  }

  const shades = Array.isArray(product.shades) ? product.shades : [];
  const mrp = Number(selectedShade?.mrp_override || product.mrp || 0);
  let activePrice = Number(product.general_price || mrp);
  if (user?.b2bVerified) {
    if (user.role === 'salon' && Number(product.salon_price) > 0) activePrice = Number(product.salon_price);
    if (user.role === 'artist' && Number(product.artist_price) > 0) activePrice = Number(product.artist_price);
    if (user.role === 'beautician' && Number(product.beautician_price) > 0) activePrice = Number(product.beautician_price);
  }
  const activeSku = selectedShade?.sku || product.sku;
  const activeStock = selectedShade ? Number(selectedShade.stock) : Number(product.stock);
  const displayImage = selectedShade?.image || product.image;
  const specs = sanitizeSpecifications(product.attributes);
  const isHex = (v: string) => /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/.test(v);

  return (
    <div className="min-h-screen bg-white">
      <StoreHeader />
      <main className="max-w-5xl mx-auto px-4 py-6">
        <button
          type="button"
          onClick={() => router.back()}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-brand-600 mb-4"
        >
          <ArrowLeft size={15} /> Back
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="aspect-square rounded-2xl border border-gray-100 bg-transparent flex items-center justify-center p-6">
            {displayImage ? (
              <img src={displayImage} alt={product.name} className="w-full h-full object-contain" />
            ) : (
              <span className="text-sm font-bold text-gray-300">No Image</span>
            )}
          </div>

          <div className="space-y-5">
            <div>
              <p className="text-xs font-black text-brand-600 uppercase tracking-wider">{product.brand_name}</p>
              <h1 className="text-xl font-black text-gray-900 mt-1">
                {product.name}
                {selectedShade ? ` – ${selectedShade.shade_name}` : ''}
              </h1>
              <div className="flex items-center gap-3 mt-2 text-xs">
                <span className="text-gray-500 font-semibold">SKU: <b className="text-gray-900">{activeSku}</b></span>
                <span className={`px-2 py-0.5 rounded-md font-bold ${activeStock > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                  {activeStock > 0 ? `In Stock (${activeStock})` : 'Out of Stock'}
                </span>
              </div>
            </div>

            <div className="flex items-baseline gap-2.5">
              <span className="text-2xl font-black text-gray-900">₹{activePrice}</span>
              {mrp > activePrice && (
                <>
                  <span className="text-sm text-gray-400 line-through">₹{mrp}</span>
                  <span className="text-xs font-black text-emerald-600">
                    {Math.round(((mrp - activePrice) / mrp) * 100)}% OFF
                  </span>
                </>
              )}
            </div>

            {shades.length > 0 && (
              <div>
                <p className="text-xs font-bold text-gray-700 mb-2">
                  Shade: <span className="text-brand-600">{selectedShade?.shade_name}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {shades.map((sh) => {
                    const active = selectedShade?.id === sh.id;
                    return (
                      <button
                        key={sh.id}
                        type="button"
                        onClick={() => setSelectedShade(sh)}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold ${
                          active ? 'border-brand-600 bg-brand-50 text-brand-600' : 'border-gray-200 text-gray-700'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-gray-300"
                          style={{ backgroundColor: sh.hex_color || '#D81B60' }}
                        />
                        <span>{sh.shade_name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 pt-2">
              <div className="flex items-center border border-gray-200 rounded-xl">
                <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3 py-2 text-sm font-bold">-</button>
                <span className="px-3 text-sm font-black">{qty}</span>
                <button type="button" onClick={() => setQty((q) => q + 1)} className="px-3 py-2 text-sm font-bold">+</button>
              </div>
              <button
                type="button"
                onClick={() =>
                  addToCart({
                    productId: product.id,
                    shadeId: selectedShade?.id,
                    name: product.name,
                    shadeName: selectedShade?.shade_name,
                    sku: activeSku,
                    image: displayImage,
                    unitPrice: activePrice,
                    mrp,
                    quantity: qty,
                  })
                }
                className="flex-1 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2"
              >
                <ShoppingBag size={16} /> Add to Bag • ₹{activePrice * qty}
              </button>
            </div>

            {product.description && (
              <div className="pt-4 border-t border-gray-100">
                <h2 className="text-xs font-black uppercase text-gray-400 tracking-wider mb-1.5">Description</h2>
                <p className="text-xs text-gray-700 leading-relaxed">{product.description}</p>
              </div>
            )}

            {(specs.length > 0 || shades.length > 1) && (
              <div className="pt-4 border-t border-gray-100">
                <h2 className="text-xs font-black uppercase text-gray-400 tracking-wider mb-2">Product Specifications</h2>
                <div className="flex flex-wrap gap-2">
                  {specs.map(([k, v]) => (
                    <div key={k} className="px-2.5 py-1 rounded-lg bg-brand-50/70 border border-brand-100 flex items-center gap-1.5 text-xs">
                      <span className="font-bold text-gray-500 uppercase text-[10px]">
                        {k.toLowerCase().includes('color') ? 'Shade' : k}:
                      </span>
                      {isHex(v) ? (
                        <span className="w-3.5 h-3.5 rounded-full border border-gray-300 inline-block" style={{ backgroundColor: v }} />
                      ) : (
                        <span className="font-black text-brand-600">{v}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
