import React, { useState, useMemo } from 'react';
import {
  ShoppingCart,
  Clock,
  User,
  Phone,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Search,
  Filter,
  ArrowRight,
  ExternalLink,
  MessageCircle,
  Tag,
  DollarSign,
  Package,
  Layers,
  Trash2,
  X
} from 'lucide-react';

export const AbandonedCartsManager = ({
  abandonedCarts = [],
  products = [],
  onNavigateToOrders,
  deleteAbandonedCart,
  bulkDeleteAbandonedCarts,
  clearAllAbandonedCarts,
  currentAuthUser
}) => {
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'abandoned' | 'converted' | 'cleared'
  const [searchQuery, setSearchQuery] = useState('');

  // Lookup map from live catalog to enrich any legacy/incomplete abandoned cart items
  const productLookup = useMemo(() => {
    const byId = new Map();
    const bySku = new Map();
    for (const p of (products || [])) {
      if (!p) continue;
      if (p.id) byId.set(String(p.id), p);
      if (p.sku) bySku.set(String(p.sku).toLowerCase(), p);
      if (p.barcode) bySku.set(String(p.barcode).toLowerCase(), p);
    }
    return { byId, bySku };
  }, [products]);

  const enrichCartItem = (it) => {
    if (!it || typeof it !== 'object') return {};
    const pid = it.id || it.productId || it.product_id || it.product?.id;
    const skuKey = (it.sku || it.shade?.sku || it.barcode || '').toLowerCase();
    const catalogProd = (pid && productLookup.byId.get(String(pid))) || (skuKey && productLookup.bySku.get(skuKey)) || null;

    const shadeObj = it.shade && typeof it.shade === 'object' ? it.shade : null;
    const shadeName = shadeObj?.name || shadeObj?.title || shadeObj?.color_name || '';
    const shadeColor = shadeObj?.hexColor || shadeObj?.color || shadeObj?.hex || '';

    const resolvedImage =
      it.image ||
      shadeObj?.image ||
      (Array.isArray(shadeObj?.images) && shadeObj.images[0]) ||
      it.product?.image ||
      (Array.isArray(it.product?.images) && it.product.images[0]) ||
      catalogProd?.image ||
      (Array.isArray(catalogProd?.images) && catalogProd.images[0]) ||
      '';

    const resolvedName =
      it.name ||
      it.productName ||
      it.product_name ||
      it.product?.name ||
      catalogProd?.name ||
      'Cosmetics Item';

    const resolvedBrand =
      it.brand ||
      it.brandName ||
      it.brand_name ||
      it.product?.brandName ||
      catalogProd?.brandName ||
      catalogProd?.brand_name ||
      '';

    const resolvedCategory = it.category || it.product?.category || catalogProd?.category || '';
    const resolvedSku = it.sku || shadeObj?.sku || it.product?.sku || catalogProd?.sku || '';
    const resolvedSize = it.size || it.netQty || it.product?.size || it.product?.netQty || catalogProd?.size || catalogProd?.netQty || '';

    const qty = Math.max(1, Number(it.quantity || 1));
    const unitPrice = Number(
      it.unitPrice ??
      it.unit_price ??
      it.price ??
      it.product?.generalPrice ??
      catalogProd?.generalPrice ??
      catalogProd?.general_price ??
      catalogProd?.mrp ??
      0
    );
    const mrp = Number(it.mrp ?? shadeObj?.mrp ?? shadeObj?.priceOverride ?? it.product?.mrp ?? catalogProd?.mrp ?? unitPrice);
    const totalPrice = Number(it.totalPrice ?? it.total_price ?? (unitPrice * qty));

    return {
      ...it,
      name: resolvedName,
      brand: resolvedBrand,
      category: resolvedCategory,
      sku: resolvedSku,
      size: resolvedSize,
      image: resolvedImage,
      shadeName,
      shadeColor,
      quantity: qty,
      unitPrice,
      mrp,
      totalPrice
    };
  };

  // Multi-selection state
  const [selectedCartIds, setSelectedCartIds] = useState([]);
  const [clearModal, setClearModal] = useState({
    isOpen: false,
    type: 'single', // 'single' | 'batch' | 'all'
    carts: []
  });
  const [isDeleting, setIsDeleting] = useState(false);

  // Stats calculation from real database records
  const stats = useMemo(() => {
    let abandonedCount = 0;
    let convertedCount = 0;
    let clearedCount = 0;
    let abandonedValue = 0;
    let convertedValue = 0;

    for (const c of abandonedCarts) {
      const val = Number(c.cart_value || 0);
      if (c.status === 'abandoned') {
        abandonedCount += 1;
        abandonedValue += val;
      } else if (c.status === 'converted') {
        convertedCount += 1;
        convertedValue += val;
      } else if (c.status === 'cleared') {
        clearedCount += 1;
      }
    }

    return {
      total: abandonedCarts.length,
      abandonedCount,
      abandonedValue,
      convertedCount,
      convertedValue,
      clearedCount,
      recoveryRate: (abandonedCount + convertedCount) > 0
        ? Math.round((convertedCount / (abandonedCount + convertedCount)) * 100)
        : 0
    };
  }, [abandonedCarts]);

  const filteredCarts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return abandonedCarts.filter(c => {
      if (filterStatus !== 'all' && c.status !== filterStatus) return false;
      if (!q) return true;

      const name = (c.user_name || '').toLowerCase();
      const phone = (c.phone || '').toLowerCase();
      const role = (c.user_role || '').toLowerCase();
      const orderId = (c.order_id || '').toLowerCase();
      const hasMatchingProduct = (c.items || []).some(item =>
        (item.name || '').toLowerCase().includes(q) ||
        (item.brand || '').toLowerCase().includes(q) ||
        (item.shade?.name || '').toLowerCase().includes(q)
      );

      return name.includes(q) || phone.includes(q) || role.includes(q) || orderId.includes(q) || hasMatchingProduct;
    });
  }, [abandonedCarts, filterStatus, searchQuery]);

  // Eligible carts for clearing (only abandoned or cleared, not converted)
  const eligibleCartsToClear = useMemo(() => {
    return abandonedCarts.filter(c => c.status === 'abandoned' || c.status === 'cleared');
  }, [abandonedCarts]);

  const handleToggleSelectAll = () => {
    if (selectedCartIds.length === filteredCarts.length) {
      setSelectedCartIds([]);
    } else {
      setSelectedCartIds(filteredCarts.map(c => c.id));
    }
  };

  const handleToggleSelectCart = (cartId) => {
    setSelectedCartIds(prev =>
      prev.includes(cartId) ? prev.filter(id => id !== cartId) : [...prev, cartId]
    );
  };

  const openDeleteSingle = (cart) => {
    setClearModal({
      isOpen: true,
      type: 'single',
      carts: [cart]
    });
  };

  const openDeleteSelected = () => {
    const selected = abandonedCarts.filter(c => selectedCartIds.includes(c.id));
    setClearModal({
      isOpen: true,
      type: 'batch',
      carts: selected
    });
  };

  const openClearAll = () => {
    setClearModal({
      isOpen: true,
      type: 'all',
      carts: eligibleCartsToClear
    });
  };

  const handleExecuteDeletion = async () => {
    if (!clearModal.carts.length) return;
    setIsDeleting(true);
    try {
      const idsToDelete = clearModal.carts.map(c => c.id);
      if (clearModal.type === 'all' && typeof clearAllAbandonedCarts === 'function') {
        await clearAllAbandonedCarts();
      } else if (typeof bulkDeleteAbandonedCarts === 'function') {
        await bulkDeleteAbandonedCarts(idsToDelete);
      } else if (typeof deleteAbandonedCart === 'function') {
        for (const id of idsToDelete) {
          await deleteAbandonedCart(id);
        }
      }
      setSelectedCartIds(prev => prev.filter(id => !idsToDelete.includes(id)));
      setClearModal({ isOpen: false, type: 'single', carts: [] });
    } catch (e) {
      alert('Error deleting carts: ' + e.message);
    } finally {
      setIsDeleting(false);
    }
  };

  const formatISTDate = (isoString) => {
    if (!isoString) return 'Just now';
    try {
      const d = new Date(isoString);
      return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    } catch (e) {
      return isoString;
    }
  };

  const getRoleBadge = (role) => {
    const r = (role || '').toLowerCase();
    switch (r) {
      case 'salon':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-black border border-[#FCE4EC]">Salon Owner</span>;
      case 'artist':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-black border border-[#FCE4EC]">Makeup Artist</span>;
      case 'beautician':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-pink-100 text-pink-700 border border-pink-200">Beautician</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700 border border-gray-200">General Retail</span>;
    }
  };

  const getStatusBadge = (status, orderId) => {
    switch (status) {
      case 'converted':
        return (
          <div className="flex flex-col items-start gap-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
              <CheckCircle2 size={12} className="text-emerald-600" />
              Converted / Completed
            </span>
            {orderId && (
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Order #{orderId}
              </span>
            )}
          </div>
        );
      case 'cleared':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-700 border border-gray-300">
            <RotateCcw size={12} className="text-gray-500" />
            Cart Cleared by User
          </span>
        );
      case 'abandoned':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-900 border border-amber-300 animate-pulse">
            <AlertTriangle size={12} className="text-amber-600" />
            Abandoned Cart
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Overview & Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Abandoned Carts Card */}
        <div className="bg-white p-5 rounded-2xl border border-amber-200 shadow-2xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-700 uppercase tracking-wider">Active Abandoned</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
              <ShoppingCart size={16} />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-black text-gray-900">{stats.abandonedCount}</span>
            <span className="text-xs font-semibold text-gray-500 ml-2">carts</span>
          </div>
          <p className="text-xs font-bold text-amber-600 mt-1">₹{stats.abandonedValue.toLocaleString('en-IN')} unrecovered value</p>
        </div>

        {/* Converted Carts Card */}
        <div className="bg-white p-5 rounded-2xl border border-emerald-200 shadow-2xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">Converted Orders</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
              <CheckCircle2 size={16} />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-black text-gray-900">{stats.convertedCount}</span>
            <span className="text-xs font-semibold text-gray-500 ml-2">completed</span>
          </div>
          <p className="text-xs font-bold text-emerald-600 mt-1">₹{stats.convertedValue.toLocaleString('en-IN')} recovered revenue</p>
        </div>

        {/* Conversion / Recovery Rate */}
        <div className="bg-white p-5 rounded-2xl border border-pink-100 shadow-2xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#D81B60] uppercase tracking-wider">Recovery Rate</span>
            <div className="w-8 h-8 rounded-xl bg-white border border-pink-200 flex items-center justify-center text-[#D81B60]">
              <DollarSign size={16} />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-black text-gray-900">{stats.recoveryRate}%</span>
          </div>
          <p className="text-xs text-gray-500 mt-1">{stats.convertedCount} of {stats.abandonedCount + stats.convertedCount} converted</p>
        </div>

        {/* Cleared by Customer */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-2xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-600 uppercase tracking-wider">Carts Cleared</span>
            <div className="w-8 h-8 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-center text-gray-600">
              <RotateCcw size={16} />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-black text-gray-900">{stats.clearedCount}</span>
            <span className="text-xs font-semibold text-gray-500 ml-2">reset</span>
          </div>
          <p className="text-xs text-gray-400 mt-1">Users emptied their bags</p>
        </div>
      </div>

      {/* 2. Filter & Search Controls Bar */}
      <div className="bg-white p-4 rounded-2xl border border-pink-100/80 shadow-2xs flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3 flex-wrap">
        {/* Status Filter Tabs & Selection Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <label className="flex items-center gap-2 text-xs font-bold text-gray-700 bg-gray-50 px-3 py-1.5 rounded-xl border border-pink-100 cursor-pointer mr-1">
            <input
              type="checkbox"
              checked={filteredCarts.length > 0 && selectedCartIds.length === filteredCarts.length}
              onChange={handleToggleSelectAll}
              className="w-4 h-4 rounded text-[#D81B60] focus:ring-[#D81B60] cursor-pointer accent-[#D81B60]"
            />
            <span>Select All</span>
          </label>

          {[
            { id: 'all', label: `All (${abandonedCarts.length})` },
            { id: 'abandoned', label: `Abandoned (${stats.abandonedCount})` },
            { id: 'converted', label: `Converted (${stats.convertedCount})` },
            { id: 'cleared', label: `Cleared (${stats.clearedCount})` }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setFilterStatus(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                filterStatus === tab.id
                  ? 'bg-[#D81B60] text-white shadow-xs'
                  : 'bg-gray-50 hover:bg-pink-50/50 text-gray-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Action Controls & Search Input */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Delete Selected Button */}
          {selectedCartIds.length > 0 && (
            <button
              type="button"
              onClick={openDeleteSelected}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 font-bold text-xs transition-all cursor-pointer shadow-2xs animate-fade-in"
            >
              <Trash2 size={13} className="text-rose-600" />
              <span>Delete Selected ({selectedCartIds.length})</span>
            </button>
          )}

          {/* Clear All Abandoned Carts Button */}
          {eligibleCartsToClear.length > 0 && (
            <button
              type="button"
              onClick={openClearAll}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 font-bold text-xs transition-all cursor-pointer shadow-2xs"
              title="Clear all inactive abandoned carts"
            >
              <Trash2 size={13} />
              <span>Clear Abandoned Carts ({eligibleCartsToClear.length})</span>
            </button>
          )}

          {/* Search Input */}
          <div className="relative w-full sm:w-60">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer, phone, item..."
              className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-pink-100 focus:border-[#D81B60] outline-none bg-white font-medium"
            />
          </div>
        </div>
      </div>

      {/* 3. Abandoned Carts Feed / Cards */}
      {filteredCarts.length === 0 ? (
        <div className="bg-white rounded-3xl border border-pink-100 p-12 text-center shadow-2xs">
          <div className="w-14 h-14 rounded-2xl bg-white text-[#D81B60] flex items-center justify-center mx-auto mb-3">
            <ShoppingCart size={28} />
          </div>
          <h3 className="text-base font-bold text-gray-900">No Carts Found</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
            {searchQuery || filterStatus !== 'all'
              ? 'No carts match the current search filters. Try adjusting your query.'
              : 'Real-time cart tracking will appear here as users add products to their carts in the mobile app.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredCarts.map((cart) => {
            const items = cart.items || [];
            const itemCount = items.reduce((sum, item) => sum + (item.quantity || 1), 0);

            return (
              <div
                key={cart.id}
                className="bg-white rounded-2xl border border-pink-100 p-5 shadow-2xs space-y-4 hover:border-pink-300 transition-all"
              >
                {/* Header: Customer Info + Status Badge + Time */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-pink-100/60 gap-3">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={selectedCartIds.includes(cart.id)}
                      onChange={() => handleToggleSelectCart(cart.id)}
                      className="w-4 h-4 rounded text-[#D81B60] focus:ring-[#D81B60] cursor-pointer accent-[#D81B60]"
                    />
                    <div className="w-10 h-10 rounded-full bg-white border border-pink-200 text-[#D81B60] flex items-center justify-center font-black text-sm shrink-0">
                      {(cart.user_name || 'C').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm text-gray-900">{cart.user_name || 'Customer'}</span>
                        {getRoleBadge(cart.user_role)}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-gray-500 mt-0.5">
                        <span className="flex items-center gap-1 font-medium">
                          <Phone size={11} className="text-gray-400" />
                          {cart.phone || 'No phone recorded'}
                        </span>
                        <span className="text-gray-300">•</span>
                        <span className="flex items-center gap-1 text-[11px] text-gray-500">
                          <Clock size={11} className="text-gray-400" />
                          Last Active: {formatISTDate(cart.updated_at || cart.created_at)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {getStatusBadge(cart.status, cart.order_id)}
                    <button
                      type="button"
                      onClick={() => openDeleteSingle(cart)}
                      className="w-8 h-8 rounded-xl border border-pink-100 bg-white hover:bg-rose-50 text-gray-400 hover:text-rose-600 flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                      title="Delete this abandoned cart record"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {/* Products & Shades/Variants List */}
                <div className="space-y-2">
                  <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block">
                    Cart Items ({itemCount} {itemCount === 1 ? 'item' : 'items'} in bag):
                  </span>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {items.map((rawIt, idx) => {
                      const it = enrichCartItem(rawIt);
                      return (
                        <div
                          key={idx}
                          className="p-3 rounded-xl border border-pink-100/70 bg-white flex items-start gap-3"
                        >
                          {it.image ? (
                            <img
                              src={it.image}
                              alt={it.name}
                              className="w-14 h-14 rounded-lg object-cover border border-pink-100 shrink-0 bg-white"
                              onLoad={(e) => { e.currentTarget.style.display = ''; }} onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-lg bg-pink-100/50 border border-pink-200 flex items-center justify-center text-[#D81B60] font-bold text-xs shrink-0">
                              <Package size={18} />
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            {it.brand && (
                              <span className="text-[9.5px] font-bold text-[#D81B60] block uppercase tracking-wide">
                                {it.brand}
                              </span>
                            )}
                            <span className="font-bold text-xs text-gray-900 block truncate" title={it.name}>
                              {it.name}
                            </span>

                            {(it.category || it.sku || it.size) && (
                              <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px] text-gray-500">
                                {it.category && <span className="bg-gray-100 px-1.5 py-0.5 rounded font-medium">{it.category}</span>}
                                {it.size && <span className="bg-gray-100 px-1.5 py-0.5 rounded font-medium">{it.size}</span>}
                                {it.sku && <span className="font-mono text-gray-400">SKU: {it.sku}</span>}
                              </div>
                            )}

                            {/* Selected Shade / Variant Details */}
                            {it.shadeName && (
                              <div className="flex items-center gap-1.5 mt-1">
                                {it.shadeColor ? (
                                  <span
                                    className="w-3 h-3 rounded-full border border-gray-300 shrink-0"
                                    style={{ backgroundColor: it.shadeColor }}
                                  />
                                ) : null}
                                <span className="text-[10px] font-semibold text-gray-600 truncate">
                                  Shade: <strong className="text-gray-800">{it.shadeName}</strong>
                                </span>
                              </div>
                            )}

                            {/* Purchase Option if selected */}
                            {it.purchaseOption?.optionName && (
                              <span className="inline-block mt-1 text-[10px] font-bold text-purple-700 bg-purple-50 border border-purple-200 px-1.5 py-0.5 rounded">
                                {it.purchaseOption.optionName}
                              </span>
                            )}

                            <div className="flex items-center justify-between mt-1.5 text-xs">
                              <span className="text-gray-500 text-[11px]">
                                Qty: <strong className="text-gray-800 font-bold">{it.quantity}</strong> × ₹{it.unitPrice.toLocaleString('en-IN')}
                                {it.mrp > it.unitPrice && (
                                  <span className="line-through text-gray-400 ml-1 text-[10px]">
                                    ₹{it.mrp.toLocaleString('en-IN')}
                                  </span>
                                )}
                              </span>
                              <span className="font-extrabold text-[#D81B60]">
                                ₹{it.totalPrice.toLocaleString('en-IN')}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Footer: Cart Value & Action Links */}
                <div className="pt-3 border-t border-pink-100/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-gray-600 font-medium">Total Cart Value:</span>
                    <span className="text-base font-black text-[#D81B60]">
                      ₹{Number(cart.cart_value || 0).toLocaleString('en-IN')}
                    </span>
                  </div>

                  {/* Recovery Actions */}
                  <div className="flex items-center gap-2">
                    {cart.phone && cart.status === 'abandoned' && (
                      <>
                        <a
                          href={`tel:${cart.phone}`}
                          className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 font-bold text-xs flex items-center gap-1 transition-all"
                        >
                          <Phone size={12} className="text-[#D81B60]" />
                          <span>Call</span>
                        </a>

                        <a
                          href={`https://wa.me/${cart.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                            `Hello ${cart.user_name || 'there'}, we noticed you left items in your cart at Salbeau (Total: ₹${cart.cart_value}). Would you like assistance completing your order?`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center gap-1 transition-all"
                        >
                          <MessageCircle size={12} className="text-emerald-600" />
                          <span>WhatsApp Recovery</span>
                        </a>
                      </>
                    )}

                    {cart.status === 'converted' && cart.order_id && onNavigateToOrders && (
                      <button
                        onClick={() => onNavigateToOrders(cart.order_id)}
                        className="px-3 py-1.5 rounded-xl bg-white text-[#D81B60] hover:bg-pink-100 font-bold text-xs flex items-center gap-1 transition-all cursor-pointer"
                      >
                        <ExternalLink size={12} />
                        <span>View Order</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── ABANDONED CARTS CLEAR CONFIRMATION MODAL ────────────────────── */}
      {clearModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end animate-fade-in">
 <div className="bg-white h-full overflow-y-auto rounded-none p-6 max-w-lg w-full border-l border-pink-100 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 size={20} />
              </div>
              <div>
                <h3 className="text-base font-black text-gray-900">
                  {clearModal.type === 'all'
                    ? `Clear All Abandoned Carts (${clearModal.carts.length})`
                    : `Delete ${clearModal.carts.length} Cart Record${clearModal.carts.length > 1 ? 's' : ''}`}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Admin Cart Cleanup & Optimization
                </p>
              </div>
            </div>

            {/* Safety protection note */}
            <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-100 text-xs text-emerald-900 flex items-start gap-2">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <strong>Active Order Protection:</strong> Completed customer orders and converted checkouts will <strong>not</strong> be deleted. Only unpurchased abandoned bags are eligible for cleanup.
              </div>
            </div>

            {/* Carts Breakdown list */}
            <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100 max-h-56 overflow-y-auto space-y-2.5 text-xs">
              <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
                Carts to Remove:
              </span>
              {clearModal.carts.map((c) => {
                const cItems = Array.isArray(c.items) ? c.items : [];
                return (
                  <div key={c.id} className="p-2.5 bg-white rounded-xl border border-gray-200/70 space-y-1">
                    <div className="flex items-center justify-between font-bold text-gray-900">
                      <span>{c.user_name || 'Customer'} <span className="text-gray-400 font-normal">({c.phone || 'No phone'})</span></span>
                      <span className="text-[#D81B60] font-black">₹{Number(c.cart_value || 0).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="text-[11px] text-gray-500">
                      Products: {cItems.length > 0 ? cItems.map(i => `${i.name || 'Item'} (Qty: ${i.quantity || 1})`).join(', ') : 'Empty Bag'}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setClearModal({ isOpen: false, type: 'single', carts: [] })}
                className="px-4 py-2 rounded-xl border border-gray-200 text-gray-700 text-xs font-bold hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleExecuteDeletion}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
              >
                <Trash2 size={13} />
                <span>{isDeleting ? 'Deleting...' : `Confirm Delete (${clearModal.carts.length})`}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
