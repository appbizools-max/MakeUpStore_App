import React, { useState, useMemo } from 'react';
import {
  Search,
  Eye,
  Users,
  PhoneCall,
  Phone,
  MessageCircle,
  CalendarClock,
  ArrowLeft,
  Save
} from 'lucide-react';
import {
  buildProductReportRows,
  buildProductCustomerHistory,
  buildTelHref,
  buildWhatsAppHref,
  formatPhoneForRole,
  updateProductFollowupInterval,
  FOLLOWUP_STATUSES,
  isCountableSale
} from '../../services/reportsService';
import {
  ReportHeader,
  ReportPagination,
  FollowupModal,
  runUnifiedExport,
  formatCurrency,
  formatDateShort
} from './ReportSharedUI';

export default function ProductReportsView({
  products = [],
  transactions = [],
  categories = [],
  brands = [],
  employees = [],
  followupsMap = new Map(),
  dateRange,
  datePreset,
  onDatePresetChange,
  customStart,
  onCustomStartChange,
  customEnd,
  onCustomEndChange,
  canExport,
  allowPhone,
  currentAuthUser,
  onFollowupSaved,
  onNavigateToCustomer
}) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  // Detail state
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [detailTab, setDetailTab] = useState('overview'); // 'overview' | 'customers' | 'followups'

  // Overview filters
  const [txCustomerFilter, setTxCustomerFilter] = useState('');
  const [txOrderFilter, setTxOrderFilter] = useState('');

  // Interval editor
  const [intervalDays, setIntervalDays] = useState(30);
  const [intervalMsg, setIntervalMsg] = useState('');

  // Followup filters
  const [fuBucket, setFuBucket] = useState('all');
  const [fuStatusFilter, setFuStatusFilter] = useState('all');
  const [fuEmployeeFilter, setFuEmployeeFilter] = useState('all');
  const [fuDueDateFilter, setFuDueDateFilter] = useState('');
  const [activeFollowupRecord, setActiveFollowupRecord] = useState(null);

  const categoryOptions = useMemo(() => {
    const set = new Set((categories || []).map(c => c.name).filter(Boolean));
    (products || []).forEach(p => { if (p.category) set.add(p.category); });
    return Array.from(set).sort();
  }, [categories, products]);

  const brandOptions = useMemo(() => {
    const set = new Set((brands || []).map(b => b.name).filter(Boolean));
    (products || []).forEach(p => {
      const bn = p.brandName || p.brand;
      if (bn) set.add(bn);
    });
    return Array.from(set).sort();
  }, [brands, products]);

  const productRows = useMemo(() => {
    return buildProductReportRows(products, transactions, dateRange, followupsMap);
  }, [products, transactions, dateRange, followupsMap]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const catNorm = categoryFilter.trim().toLowerCase();
    const brandNorm = brandFilter.trim().toLowerCase();
    return productRows.filter(r => {
      if (Number(r.totalQuantitySold || 0) <= 0 && Number(r.totalOrders || 0) <= 0) return false;
      if (categoryFilter !== 'all' && String(r.category || '').trim().toLowerCase() !== catNorm) return false;
      if (brandFilter !== 'all' && String(r.brand || '').trim().toLowerCase() !== brandNorm) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (q) {
        const match =
          String(r.productName || '').toLowerCase().includes(q) ||
          String(r.sku || '').toLowerCase().includes(q) ||
          String(r.barcode || '').toLowerCase().includes(q) ||
          String(r.brand || '').toLowerCase().includes(q) ||
          String(r.category || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    }).sort((a, b) => b.totalRevenue - a.totalRevenue);
  }, [productRows, search, categoryFilter, brandFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const paginatedProducts = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, page]);

  // Detail product transactions & customers
  const productTransactions = useMemo(() => {
    if (!selectedProduct) return [];
    return transactions.filter(tx => {
      if (String(tx.productId) !== String(selectedProduct.productId)) return false;
      if (!isCountableSale(tx.orderStatus)) return false;
      if (dateRange?.startMs && tx.purchasedMs < dateRange.startMs) return false;
      if (dateRange?.endMs && tx.purchasedMs > dateRange.endMs) return false;
      if (txCustomerFilter && !tx.customerName.toLowerCase().includes(txCustomerFilter.toLowerCase())) return false;
      if (txOrderFilter && !String(tx.orderId).toLowerCase().includes(txOrderFilter.toLowerCase())) return false;
      return true;
    });
  }, [selectedProduct, transactions, dateRange, txCustomerFilter, txOrderFilter]);

  const productCustomers = useMemo(() => {
    if (!selectedProduct) return [];
    const cat = (categories || []).find(c => c.name === selectedProduct.category);
    return buildProductCustomerHistory(
      selectedProduct.productId,
      transactions,
      selectedProduct.rawProduct,
      cat?.followup_interval_days || 30,
      followupsMap
    );
  }, [selectedProduct, transactions, categories, followupsMap]);

  const filteredFollowups = useMemo(() => {
    return productCustomers.filter(c => {
      if (fuBucket === 'due_today' && c.dueBucket !== 'due_today') return false;
      if (fuBucket === 'overdue' && c.dueBucket !== 'overdue') return false;
      if (fuBucket === 'upcoming' && c.dueBucket !== 'upcoming') return false;
      if (fuBucket === 'not_contacted' && c.followupStatus !== 'Not Contacted') return false;
      if (fuBucket === 'interested' && c.followupStatus !== 'Interested') return false;
      if (fuBucket === 'ordered_again' && !c.hasRepeatPurchase && c.followupStatus !== 'Ordered Again') return false;
      if (fuBucket === 'no_repeat' && c.hasRepeatPurchase) return false;
      if (fuStatusFilter !== 'all' && c.followupStatus !== fuStatusFilter) return false;
      if (fuEmployeeFilter !== 'all' && String(c.assignedEmployeeId) !== String(fuEmployeeFilter)) return false;
      if (fuDueDateFilter && c.followupDueDate !== fuDueDateFilter) return false;
      return true;
    });
  }, [productCustomers, fuBucket, fuStatusFilter, fuEmployeeFilter, fuDueDateFilter]);

  const openProductDetail = (row, tab = 'overview') => {
    setSelectedProduct(row);
    setDetailTab(tab);
    setIntervalDays(row.followupIntervalDays || 30);
    setIntervalMsg('');
  };

  const handleSaveInterval = async () => {
    if (!selectedProduct) return;
    const res = await updateProductFollowupInterval(selectedProduct.productId, intervalDays);
    setSelectedProduct(prev => prev ? { ...prev, followupIntervalDays: res.days } : null);
    setIntervalMsg(`Follow-up interval saved (${res.days} days)`);
    setTimeout(() => setIntervalMsg(''), 3000);
  };

  const handleExportMain = (format) => {
    return runUnifiedExport(format, {
      title: 'Product Reports',
      fileName: 'Salbeau_Product_Reports',
      columns: [
        { label: 'Product Name', key: 'productName' },
        { label: 'SKU', key: 'sku' },
        { label: 'Barcode', key: 'barcode' },
        { label: 'Category', key: 'category' },
        { label: 'Brand', key: 'brand' },
        { label: 'Qty Sold', key: 'totalQuantitySold' },
        { label: 'Orders', key: 'totalOrders' },
        { label: 'Customers', key: 'totalCustomers' },
        { label: 'Revenue (INR)', key: 'totalRevenue' },
        { label: 'Last Sold Date', exportValue: r => formatDateShort(r.lastSoldDate) },
        { label: 'Current Stock', key: 'currentStock' }
      ],
      rows: filteredProducts,
      metadata: { Period: dateRange?.label || 'Selected', Search: search || 'None' }
    });
  };

  const handleExportDetail = (format) => {
    if (detailTab === 'customers') {
      return runUnifiedExport(format, {
        title: `${selectedProduct.productName} — Customer List`,
        fileName: `Product_Customers_${selectedProduct.sku || selectedProduct.productId}`,
        columns: [
          { label: 'Customer Name', key: 'customerName' },
          { label: 'Phone', exportValue: r => formatPhoneForRole(r.phone, allowPhone) },
          { label: 'First Purchase', exportValue: r => formatDateShort(r.firstPurchaseDate) },
          { label: 'Last Purchase', exportValue: r => formatDateShort(r.lastPurchaseDate) },
          { label: 'Last Qty', key: 'lastPurchasedQuantity' },
          { label: 'Last Price', key: 'lastPurchasedPrice' },
          { label: 'Total Qty', key: 'totalQuantityPurchased' },
          { label: 'Purchases', key: 'numberOfPurchases' },
          { label: 'Total Spent', key: 'totalAmountSpent' },
          { label: 'Follow-up Due', key: 'followupDueDate' },
          { label: 'Status', key: 'followupStatus' },
          { label: 'Assigned Employee', key: 'assignedEmployeeName' }
        ],
        rows: productCustomers
      });
    }
    if (detailTab === 'followups') {
      return runUnifiedExport(format, {
        title: `${selectedProduct.productName} — Follow-up List`,
        fileName: `Product_Followups_${selectedProduct.sku || selectedProduct.productId}`,
        columns: [
          { label: 'Customer Name', key: 'customerName' },
          { label: 'Phone', exportValue: r => formatPhoneForRole(r.phone, allowPhone) },
          { label: 'Product', key: 'productName' },
          { label: 'Last Purchase', exportValue: r => formatDateShort(r.lastPurchaseDate) },
          { label: 'Last Qty', key: 'lastPurchasedQuantity' },
          { label: 'Last Price', key: 'lastPurchasedPrice' },
          { label: 'Total Purchases', key: 'numberOfPurchases' },
          { label: 'Follow-up Due', key: 'followupDueDate' },
          { label: 'Status', key: 'followupStatus' },
          { label: 'Assigned Employee', key: 'assignedEmployeeName' }
        ],
        rows: filteredFollowups
      });
    }
    return runUnifiedExport(format, {
      title: `${selectedProduct.productName} — Sales History`,
      fileName: `Product_Sales_${selectedProduct.sku || selectedProduct.productId}`,
      columns: [
        { label: 'Purchase Date', exportValue: r => formatDateShort(r.purchasedAt) },
        { label: 'Order ID', key: 'orderId' },
        { label: 'Customer', key: 'customerName' },
        { label: 'Phone', exportValue: r => formatPhoneForRole(r.customerPhone, allowPhone) },
        { label: 'Qty', key: 'quantity' },
        { label: 'Unit Price', key: 'unitPrice' },
        { label: 'Total Amount', key: 'lineTotal' },
        { label: 'Status', key: 'orderStatus' }
      ],
      rows: productTransactions
    });
  };

  if (selectedProduct) {
    return (
      <div className="space-y-4">
        <ReportHeader
          title={selectedProduct.productName}
          description={`SKU: ${selectedProduct.sku} • Barcode: ${selectedProduct.barcode} • ${selectedProduct.category} / ${selectedProduct.brand}`}
          breadcrumbs={[
            { label: 'Reports & Exports' },
            { label: 'Product Reports', onClick: () => setSelectedProduct(null) },
            { label: selectedProduct.productName }
          ]}
          datePreset={datePreset}
          onDatePresetChange={onDatePresetChange}
          customStart={customStart}
          onCustomStartChange={onCustomStartChange}
          customEnd={customEnd}
          onCustomEndChange={onCustomEndChange}
          onExport={handleExportDetail}
          canExport={canExport}
        />

        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex flex-wrap items-center bg-white border border-pink-100 rounded-xl p-1 gap-1 max-w-full">
            {[
              { id: 'overview', label: '1. Overview' },
              { id: 'customers', label: `2. Customers (${productCustomers.length})` },
              { id: 'followups', label: `3. Follow-ups (${productCustomers.length})` }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDetailTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  detailTab === tab.id ? 'bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white shadow-sm' : 'text-gray-600 hover:bg-pink-50/50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSelectedProduct(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-pink-100 bg-white text-xs font-semibold text-gray-700 hover:bg-pink-50/50 cursor-pointer"
          >
            <ArrowLeft size={14} /> Back to Products
          </button>
        </div>

        {/* TAB 1: OVERVIEW */}
        {detailTab === 'overview' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-pink-100 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {selectedProduct.productImage ? (
                  <img src={selectedProduct.productImage} alt="" className="w-14 h-14 rounded-xl object-cover border border-pink-100" />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-gray-100 flex items-center justify-center text-xs text-gray-400 font-bold">IMG</div>
                )}
                <div className="text-xs space-y-0.5">
                  <div className="font-bold text-sm text-gray-900">{selectedProduct.productName}</div>
                  <div className="text-gray-500">SKU: {selectedProduct.sku} • Barcode: {selectedProduct.barcode}</div>
                  <div className="text-gray-500">{selectedProduct.category} • {selectedProduct.brand} • {selectedProduct.currentStock}</div>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs bg-gray-50 border border-pink-100 rounded-xl px-3 py-2">
                <CalendarClock size={15} className="text-gray-600 shrink-0" />
                <span className="font-semibold text-gray-700">Repeat Interval (Days):</span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={intervalDays}
                  onChange={(e) => setIntervalDays(e.target.value)}
                  className="w-16 border border-gray-300 rounded-lg px-2 py-1 text-center font-bold bg-white"
                />
                <button
                  type="button"
                  onClick={handleSaveInterval}
                  className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white shadow-sm font-semibold hover:bg-gray-800 cursor-pointer flex items-center gap-1"
                >
                  <Save size={12} /> Save
                </button>
                {intervalMsg && <span className="text-emerald-700 font-semibold">{intervalMsg}</span>}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {[
                { label: 'Qty Sold', val: selectedProduct.totalQuantitySold },
                { label: 'Total Orders', val: selectedProduct.totalOrders },
                { label: 'Total Customers', val: selectedProduct.totalCustomers },
                { label: 'Total Revenue', val: formatCurrency(selectedProduct.totalRevenue) },
                { label: 'Avg Selling Price', val: formatCurrency(selectedProduct.averageSellingPrice) },
                { label: 'Last Sold Date', val: formatDateShort(selectedProduct.lastSoldDate) },
                { label: 'Last Sold Price', val: formatCurrency(selectedProduct.lastSoldPrice) }
              ].map((m, i) => (
                <div key={i} className="bg-white rounded-xl border border-pink-100 p-3">
                  <div className="text-[11px] font-semibold text-gray-500">{m.label}</div>
                  <div className="text-sm font-bold text-gray-900 mt-0.5">{m.val}</div>
                </div>
              ))}
            </div>

            <div className="bg-white rounded-2xl border border-pink-100 overflow-hidden">
              <div className="p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-gray-900">Product Sales History</h3>
                <div className="flex items-center gap-2 text-xs">
                  <input
                    type="text"
                    placeholder="Filter by Customer..."
                    value={txCustomerFilter}
                    onChange={(e) => setTxCustomerFilter(e.target.value)}
                    className="border border-pink-100 rounded-lg px-2.5 py-1.5"
                  />
                  <input
                    type="text"
                    placeholder="Filter by Order ID..."
                    value={txOrderFilter}
                    onChange={(e) => setTxOrderFilter(e.target.value)}
                    className="border border-pink-100 rounded-lg px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100">
                    <tr>
                      <th className="py-2.5 px-3">Purchase Date</th>
                      <th className="py-2.5 px-3">Order ID</th>
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3">Phone</th>
                      <th className="py-2.5 px-3 text-right">Qty</th>
                      <th className="py-2.5 px-3 text-right">Unit Price</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                      <th className="py-2.5 px-3">Order Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {productTransactions.length === 0 ? (
                      <tr><td colSpan={8} className="py-8 text-center text-gray-400">No sales transactions in selected period.</td></tr>
                    ) : productTransactions.map(tx => (
                      <tr key={tx.id} className="hover:bg-pink-50/30 transition-colors">
                        <td className="py-2.5 px-3">{formatDateShort(tx.purchasedAt)}</td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-gray-800">{tx.orderId}</td>
                        <td className="py-2.5 px-3 font-semibold text-gray-900">{tx.customerName}</td>
                        <td className="py-2.5 px-3 text-gray-600">{formatPhoneForRole(tx.customerPhone, allowPhone)}</td>
                        <td className="py-2.5 px-3 text-right font-semibold">{tx.quantity}</td>
                        <td className="py-2.5 px-3 text-right">{formatCurrency(tx.unitPrice)}</td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-[#D81B60]">{formatCurrency(tx.lineTotal)}</td>
                        <td className="py-2.5 px-3 capitalize">{tx.orderStatus}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: CUSTOMERS */}
        {detailTab === 'customers' && (
          <div className="bg-white rounded-2xl border border-pink-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100">
                  <tr>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Phone</th>
                    <th className="py-2.5 px-3">First Purchase</th>
                    <th className="py-2.5 px-3">Last Purchase</th>
                    <th className="py-2.5 px-3 text-right">Last Qty</th>
                    <th className="py-2.5 px-3 text-right">Last Price</th>
                    <th className="py-2.5 px-3 text-right">Total Qty</th>
                    <th className="py-2.5 px-3 text-right">Purchases</th>
                    <th className="py-2.5 px-3 text-right">Total Spent</th>
                    <th className="py-2.5 px-3">Follow-up Due</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Employee</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {productCustomers.length === 0 ? (
                    <tr><td colSpan={13} className="py-8 text-center text-gray-400">No customers have purchased this product yet.</td></tr>
                  ) : productCustomers.map(c => {
                    const telHref = allowPhone ? buildTelHref(c.phone) : null;
                    const waHref = allowPhone ? buildWhatsAppHref(c.phone, `Hi ${c.customerName}, checking in from Salbeau Cosmetics regarding ${c.productName}.`) : null;
                    return (
                      <tr key={c.customerId} className="hover:bg-pink-50/30 transition-colors">
                        <td className="py-2.5 px-3 font-semibold text-gray-900">{c.customerName}</td>
                        <td className="py-2.5 px-3 font-mono">{formatPhoneForRole(c.phone, allowPhone)}</td>
                        <td className="py-2.5 px-3">{formatDateShort(c.firstPurchaseDate)}</td>
                        <td className="py-2.5 px-3">{formatDateShort(c.lastPurchaseDate)}</td>
                        <td className="py-2.5 px-3 text-right">{c.lastPurchasedQuantity}</td>
                        <td className="py-2.5 px-3 text-right">{formatCurrency(c.lastPurchasedPrice)}</td>
                        <td className="py-2.5 px-3 text-right font-bold">{c.totalQuantityPurchased}</td>
                        <td className="py-2.5 px-3 text-right font-bold">{c.numberOfPurchases}</td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-[#D81B60]">{formatCurrency(c.totalAmountSpent)}</td>
                        <td className="py-2.5 px-3">{formatDateShort(c.followupDueDate)}</td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-800 font-semibold text-[11px]">
                            {c.followupStatus}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-gray-600">{c.assignedEmployeeName}</td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-end gap-1">
                            {telHref && (
                              <a href={telHref} className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100" title="Call">
                                <Phone size={13} />
                              </a>
                            )}
                            {waHref && (
                              <a href={waHref} target="_blank" rel="noopener noreferrer" className="p-1.5 rounded-lg bg-green-50 text-green-700 hover:bg-green-100" title="WhatsApp">
                                <MessageCircle size={13} />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => setActiveFollowupRecord(c)}
                              className="px-2 py-1 rounded-lg bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white shadow-sm text-[11px] font-semibold hover:bg-gray-800 cursor-pointer"
                            >
                              Follow-up
                            </button>
                            {onNavigateToCustomer && (
                              <button
                                type="button"
                                onClick={() => onNavigateToCustomer(c.customerId)}
                                className="px-2 py-1 rounded-lg border border-pink-100 text-[11px] font-semibold text-gray-700 hover:bg-pink-50/50 cursor-pointer"
                              >
                                Profile
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: FOLLOW-UPS */}
        {detailTab === 'followups' && (
          <div className="space-y-3">
            <div className="bg-white rounded-2xl border border-pink-100 p-3 flex flex-wrap items-center gap-2 text-xs">
              {[
                { id: 'all', label: 'All' },
                { id: 'due_today', label: 'Due Today' },
                { id: 'overdue', label: 'Overdue' },
                { id: 'upcoming', label: 'Upcoming' },
                { id: 'not_contacted', label: 'Not Contacted' },
                { id: 'interested', label: 'Interested' },
                { id: 'ordered_again', label: 'Repeat Orders' },
                { id: 'no_repeat', label: 'No Repeat Purchase' }
              ].map(b => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setFuBucket(b.id)}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                    fuBucket === b.id ? 'bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white shadow-sm' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {b.label}
                </button>
              ))}

              <select
                value={fuStatusFilter}
                onChange={(e) => setFuStatusFilter(e.target.value)}
                className="border border-pink-100 rounded-lg px-2.5 py-1 bg-white ml-auto"
              >
                <option value="all">All Statuses</option>
                {FOLLOWUP_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>

              <select
                value={fuEmployeeFilter}
                onChange={(e) => setFuEmployeeFilter(e.target.value)}
                className="border border-pink-100 rounded-lg px-2.5 py-1 bg-white"
              >
                <option value="all">All Employees</option>
                {employees.map(emp => (
                  <option key={emp.id || emp.employeeCode} value={emp.id || emp.employeeCode}>
                    {emp.fullName || emp.name}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={fuDueDateFilter}
                onChange={(e) => setFuDueDateFilter(e.target.value)}
                className="border border-pink-100 rounded-lg px-2 py-1 bg-white"
                title="Filter by Follow-up Due Date"
              />
            </div>

            <div className="bg-white rounded-2xl border border-pink-100 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100">
                    <tr>
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3">Phone</th>
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-3">Last Purchase</th>
                      <th className="py-2.5 px-3 text-right">Last Qty</th>
                      <th className="py-2.5 px-3 text-right">Last Price</th>
                      <th className="py-2.5 px-3 text-right">Purchases</th>
                      <th className="py-2.5 px-3">Due Date</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Employee</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredFollowups.length === 0 ? (
                      <tr><td colSpan={11} className="py-8 text-center text-gray-400">No follow-ups match the selected filters.</td></tr>
                    ) : filteredFollowups.map(c => {
                      const telHref = allowPhone ? buildTelHref(c.phone) : null;
                      const waHref = allowPhone ? buildWhatsAppHref(c.phone, `Hi ${c.customerName}, checking in from Salbeau Cosmetics regarding ${c.productName}.`) : null;
                      return (
                        <tr key={c.customerId} className="hover:bg-pink-50/30 transition-colors">
                          <td className="py-2.5 px-3 font-semibold text-gray-900">{c.customerName}</td>
                          <td className="py-2.5 px-3 font-mono">{formatPhoneForRole(c.phone, allowPhone)}</td>
                          <td className="py-2.5 px-3">{c.productName}</td>
                          <td className="py-2.5 px-3">{formatDateShort(c.lastPurchaseDate)}</td>
                          <td className="py-2.5 px-3 text-right">{c.lastPurchasedQuantity}</td>
                          <td className="py-2.5 px-3 text-right">{formatCurrency(c.lastPurchasedPrice)}</td>
                          <td className="py-2.5 px-3 text-right font-bold">{c.numberOfPurchases}</td>
                          <td className="py-2.5 px-3 font-semibold">
                            <span className={c.dueBucket === 'overdue' ? 'text-rose-600' : c.dueBucket === 'due_today' ? 'text-amber-600' : 'text-gray-800'}>
                              {formatDateShort(c.followupDueDate)}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">{c.followupStatus}</td>
                          <td className="py-2.5 px-3">{c.assignedEmployeeName}</td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center justify-end gap-1">
                              {telHref && (
                                <a href={telHref} className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100" title="Call">
                                  <Phone size={13} />
                                </a>
                              )}
                              {waHref && (
                                <a href={waHref} target="_blank" rel="noopener noreferrer" className="p-1.5 rounded-lg bg-green-50 text-green-700 hover:bg-green-100" title="WhatsApp">
                                  <MessageCircle size={13} />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => setActiveFollowupRecord(c)}
                                className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white shadow-sm text-[11px] font-semibold hover:bg-gray-800 cursor-pointer"
                              >
                                Update / History
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        <FollowupModal
          isOpen={Boolean(activeFollowupRecord)}
          onClose={() => setActiveFollowupRecord(null)}
          record={activeFollowupRecord}
          employees={employees}
          currentAuthUser={currentAuthUser}
          allowPhone={allowPhone}
          onSaved={onFollowupSaved}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ReportHeader
        title="Product Reports"
        description="Analyze product-level sales, customer purchase history, and repeat-purchase follow-ups."
        breadcrumbs={[{ label: 'Reports & Exports' }, { label: 'Product Reports' }]}
        datePreset={datePreset}
        onDatePresetChange={onDatePresetChange}
        customStart={customStart}
        onCustomStartChange={onCustomStartChange}
        customEnd={customEnd}
        onCustomEndChange={onCustomEndChange}
        onExport={handleExportMain}
        canExport={canExport}
      />

      <div className="bg-white rounded-2xl border border-pink-100 p-3 flex flex-wrap items-center gap-2 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search by Product Name, SKU, or Barcode..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="w-full pl-8 pr-3 py-2 border border-pink-100 rounded-xl outline-none focus:border-gray-400"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
          className="border border-pink-100 rounded-xl px-3 py-2 bg-white"
        >
          <option value="all">All Categories</option>
          {categoryOptions.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <select
          value={brandFilter}
          onChange={(e) => { setBrandFilter(e.target.value); setPage(1); }}
          className="border border-pink-100 rounded-xl px-3 py-2 bg-white"
        >
          <option value="all">All Brands</option>
          {brandOptions.map(b => <option key={b} value={b}>{b}</option>)}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="border border-pink-100 rounded-xl px-3 py-2 bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft / Inactive</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-pink-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100">
              <tr>
                <th className="py-2.5 px-3">Product</th>
                <th className="py-2.5 px-3">SKU</th>
                <th className="py-2.5 px-3">Barcode</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Brand</th>
                <th className="py-2.5 px-3 text-right">Qty Sold</th>
                <th className="py-2.5 px-3 text-right">Orders</th>
                <th className="py-2.5 px-3 text-right">Customers</th>
                <th className="py-2.5 px-3 text-right">Revenue</th>
                <th className="py-2.5 px-3">Last Sold</th>
                <th className="py-2.5 px-3">Stock</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {paginatedProducts.length === 0 ? (
                <tr><td colSpan={12} className="py-10 text-center text-gray-400">No products found matching filters.</td></tr>
              ) : paginatedProducts.map(row => (
                <tr key={row.productId} className="hover:bg-pink-50/30 transition-colors">
                  <td className="py-2.5 px-3 min-w-[240px]">
                    <div className="flex items-center gap-2.5">
                      {row.productImage ? (
                        <img
                          src={row.productImage}
                          alt={row.productName}
                          onLoad={(e) => { e.currentTarget.style.display = ''; }} onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          className="w-9 h-9 rounded-lg object-contain bg-white border border-pink-100 shrink-0 p-0.5"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-gray-100 flex items-center justify-center text-[10px] text-gray-400 shrink-0">IMG</div>
                      )}
                      <span className="font-semibold text-gray-900 whitespace-normal break-words leading-snug">{row.productName}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-gray-700">{row.sku}</td>
                  <td className="py-2.5 px-3 font-mono text-gray-700">{row.barcode}</td>
                  <td className="py-2.5 px-3">{row.category}</td>
                  <td className="py-2.5 px-3">{row.brand}</td>
                  <td className="py-2.5 px-3 text-right font-bold">{row.totalQuantitySold}</td>
                  <td className="py-2.5 px-3 text-right">{row.totalOrders}</td>
                  <td className="py-2.5 px-3 text-right">{row.totalCustomers}</td>
                  <td className="py-2.5 px-3 text-right font-extrabold text-[#D81B60]">{formatCurrency(row.totalRevenue)}</td>
                  <td className="py-2.5 px-3">{formatDateShort(row.lastSoldDate)}</td>
                  <td className="py-2.5 px-3 text-[11px] text-gray-600">{row.currentStock}</td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => openProductDetail(row, 'overview')}
                        className="p-1.5 rounded-lg border border-pink-100 hover:bg-pink-50/60 text-gray-700 cursor-pointer"
                        title="View Report"
                      >
                        <Eye size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openProductDetail(row, 'customers')}
                        className="p-1.5 rounded-lg border border-pink-100 hover:bg-pink-50/60 text-gray-700 cursor-pointer"
                        title="View Customers"
                      >
                        <Users size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openProductDetail(row, 'followups')}
                        className="p-1.5 rounded-lg border border-pink-100 hover:bg-pink-50/60 text-gray-700 cursor-pointer"
                        title="View Follow-ups"
                      >
                        <PhoneCall size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ReportPagination
          page={page}
          totalPages={totalPages}
          totalItems={filteredProducts.length}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
