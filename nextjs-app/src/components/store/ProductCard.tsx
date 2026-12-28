'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ShoppingBag } from 'lucide-react';
import { useStore } from './StoreContext';

export interface ProductShade {
  id: string;
  shade_name: string;
  sku: string;
  hex_color?: string;
  image?: string;
  mrp_override?: number | null;
  stock: number;
}

export interface ProductRecord {
  id: string;
  sku: string;
  name: string;
  brand_name: string;
  category_name: string;
  mrp: number;
  general_price: number;
  salon_price?: number;
  artist_price?: number;
  beautician_price?: number;
  stock: number;
  image: string;
  shades?: ProductShade[];
}

export function ProductCard({ product }: { product: ProductRecord }) {
  const { user, addToCart } = useStore();
  const shades = Array.isArray(product.shades) ? product.shades : [];
  const [selectedShade, setSelectedShade] = useState<ProductShade | null>(shades[0] || null);

  const mrp = Number(selectedShade?.mrp_override || product.mrp || 0);
  let activePrice = Number(product.general_price || mrp);
  if (user?.b2bVerified) {
    if (user.role === 'salon' && Number(product.salon_price) > 0) activePrice = Number(product.salon_price);
    if (user.role === 'artist' && Number(product.artist_price) > 0) activePrice = Number(product.artist_price);
    if (user.role === 'beautician' && Number(product.beautician_price) > 0) activePrice = Number(product.beautician_price);
  }
  const discountPct = mrp > activePrice ? Math.round(((mrp - activePrice) / mrp) * 100) : 0;
  const displayImage = selectedShade?.image || product.image;
  const detailHref = selectedShade
    ? `/product/${product.id}?shade=${encodeURIComponent(selectedShade.id)}`
    : `/product/${product.id}`;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-3 flex flex-col justify-between shadow-xs hover:shadow-md transition-shadow">
      <div>
        <Link href={detailHref} className="block relative aspect-square rounded-xl overflow-hidden bg-transparent mb-2.5 flex items-center justify-center">
          {displayImage ? (
            <img
              src={displayImage}
              alt={product.name}
              loading="lazy"
              className="w-full h-full object-contain"
            />
          ) : (
            <span className="text-xs font-bold text-gray-300">No Image</span>
          )}
          {discountPct > 0 && (
            <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-brand-50 text-brand-600 text-[10px] font-black">
              {discountPct}% OFF
            </span>
          )}
        </Link>

        <p className="text-[10px] font-extrabold text-brand-600 uppercase tracking-wider truncate">
          {product.brand_name || 'SALBEAU'}
        </p>
        <Link href={detailHref}>
          <h3 className="text-xs font-bold text-gray-900 line-clamp-2 min-h-[2rem] mt-0.5 hover:text-brand-600">
            {product.name}
          </h3>
        </Link>

        {/* Clickable Shade Names directly below product name (no hex codes) */}
        <div className="min-h-[2.25rem] mt-2 flex items-center">
          {shades.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {shades.map((sh) => {
                const isActive = selectedShade?.id === sh.id;
                return (
                  <Link
                    key={sh.id}
                    href={`/product/${product.id}?shade=${encodeURIComponent(sh.id)}`}
                    onClick={() => setSelectedShade(sh)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                      isActive
                        ? 'bg-brand-50 border-brand-600 text-brand-600'
                        : 'bg-gray-50 border-gray-200 text-gray-700 hover:border-brand-400'
                    }`}
                  >
                    {sh.shade_name}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="pt-2.5 mt-2 border-t border-gray-100 flex items-center justify-between gap-2">
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-sm font-black text-gray-900">₹{activePrice}</span>
            {mrp > activePrice && (
              <span className="text-[10px] text-gray-400 line-through">₹{mrp}</span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            addToCart({
              productId: product.id,
              shadeId: selectedShade?.id,
              name: product.name,
              shadeName: selectedShade?.shade_name,
              sku: selectedShade?.sku || product.sku,
              image: displayImage,
              unitPrice: activePrice,
              mrp,
              quantity: 1,
            })
          }
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-brand-600 text-brand-600 hover:bg-brand-600 hover:text-white text-[11px] font-extrabold transition-colors"
        >
          <ShoppingBag size={12} /> Add
        </button>
      </div>
    </div>
  );
}
