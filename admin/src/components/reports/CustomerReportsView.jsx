import React, { useState, useMemo, useEffect } from 'react';
import { Search, Eye, ArrowLeft } from 'lucide-react';
import {
  buildCustomerReportRows,
  formatPhoneForRole
} from '../../services/reportsService';
import {
  ReportHeader,
  ReportPagination,
  runUnifiedExport,
  formatCurrency,
  formatDateShort
} from './ReportSharedUI';

export default function CustomerReportsView({
  users = [],
  transactions = [],
  categories = [],
  brands = [],
  dateRange,
  datePreset,
  onDatePresetChange,
  customStart,
  onCustomStartChange,
  customEnd,
  onCustomEndChange,
  canExport,
  allowPhone,
  preselectedCustomerId = null
}) {
  const [search, setSearch] = useState('');
  const [minSpendFilter, setMinSpendFilter] = useState('');
  const [minOrdersFilter, setMinOrdersFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [selectedCustomer, setSelectedCustomer] = useState(null);

  // Detail filters
  const [detProduct, setDetProduct] = useState('');
  const [detCategory, setDetCategory] = useState('all');
  const [detBrand, setDetBrand] = useState('all');
  const [detOrderId, setDetOrderId] = useState('');
  const [detMinQty, setDetMinQty] = useState('');
  const [detMaxPrice, setDetMaxPrice] = useState('');

  const customerRows = useMemo(() => {
    return buildCustomerReportRows(users, transactions, dateRange);
  }, [users, transactions, dateRange]);

  const allTimeCustomers = useMemo(() => {
    return buildCustomerReportRows(users, transactions, null);
  }, [users, transactions]);

  useEffect(() => {
    if (preselectedCustomerId) {
      const found = allTimeCustomers.find(c => String(c.customerId) === String(preselectedCustomerId));
      if (found) setSelectedCustomer(found);
    }
  }, [preselectedCustomerId, allTimeCustomers]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minSpend = Number(minSpendFilter) || 0;
    const minOrders = Number(minOrdersFilter) || 0;

    return customerRows.filter(c => {
      if (minSpend > 0 && c.totalAmountSpent < minSpend) return false;
      if (minOrders > 0 && c.totalOrders < minOrders) return false;
      if (categoryFilter !== 'all' && !c.transactions.some(t => t.category === categoryFilter)) return false;
      if (brandFilter !== 'all' && !c.transactions.some(t => t.brand === brandFilter)) return false;
      if (q) {
        const match =
          c.customerName.toLowerCase().includes(q) ||
          String(c.phone).toLowerCase().includes(q) ||
          String(c.customerId).toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [customerRows, search, minSpendFilter, minOrdersFilter, categoryFilter, brandFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / pageSize));
  const paginatedCustomers = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredCustomers.slice(start, start + pageSize);
  }, [filteredCustomers, page]);

  // Complete lifetime history for selected customer (always uses full transactions)
  const lifetimeRecord = useMemo(() => {
    if (!selectedCustomer) return null;
    return allTimeCustomers.find(c => String(c.customerId) === String(selectedCustomer.customerId)) || selectedCustomer;
  }, [selectedCustomer, allTimeCustomers]);

  const filteredHistory = useMemo(() => {
    if (!lifetimeRecord) return [];
    const maxP = Number(detMaxPrice) || 0;
    const minQ = Number(detMinQty) || 0;

    return lifetimeRecord.transactions.filter(tx => {
      if (dateRange?.startMs && tx.purchasedMs < dateRange.startMs) return false;
      if (dateRange?.endMs && tx.purchasedMs > dateRange.endMs) return false;
      if (detProduct && !tx.productName.toLowerCase().includes(detProduct.toLowerCase())) return false;
      if (detCategory !== 'all' && tx.category !== detCategory) return false;
      if (detBrand !== 'all' && tx.brand !== detBrand) return false;
      if (detOrderId && !String(tx.orderId).toLowerCase().includes(detOrderId.toLowerCase())) return false;
      if (minQ > 0 && tx.quantity < minQ) return false;
      if (maxP > 0 && tx.unitPrice > maxP) return false;
      return true;
    });
  }, [lifetimeRecord, dateRange, detProduct, detCategory, detBrand, detOrderId, detMinQty, detMaxPrice]);

  const handleExportList = (format) => {
    return runUnifiedExport(format, {
      title: 'Customer Reports',
      fileName: 'Salbeau_Customer_Reports',
      columns: [
        { label: 'Customer Name', key: 'customerName' },
        { label: 'Customer ID', key: 'customerId' },
        { label: 'Phone', exportValue: r => formatPhoneForRole(r.phone, allowPhone) },
        { label: 'Total Orders', key: 'totalOrders' },
        { label: 'Products Purchased', key: 'totalProductsPurchased' },
        { label: 'Total Qty', key: 'totalQuantityPurchased' },
        { label: 'Total Spent (INR)', key: 'totalAmountSpent' },
        { label: 'First Purchase', exportValue: r => formatDateShort(r.firstPurchaseDate) },
        { label: 'Last Purchase', exportValue: r => formatDateShort(r.lastPurchaseDate) },
        { label: 'Avg Order Value', key: 'averageOrderValue' }
      ],
      rows: filteredCustomers
    });
  };

  const handleExportLifetime = (format) => {
    return runUnifiedExport(format, {
      title: `${lifetimeRecord.customerName} — Lifetime Purchase History`,
      fileName: `Customer_History_${lifetimeRecord.customerId}`,
      columns: [
        { label: 'Purchase Date', exportValue: r => formatDateShort(r.purchasedAt) },
        { label: 'Order ID', key: 'orderId' },
        { label: 'Product Name', key: 'productName' },
        { label: 'Brand', key: 'brand' },
        { label: 'Shade / Variant', exportValue: r => r.shadeName || '-' },
        { label: 'SKU / Barcode', exportValue: r => r.sku || r.barcode || 'N/A' },
        { label: 'Category', key: 'category' },
        { label: 'Qty', key: 'quantity' },
        { label: 'Unit Price Paid', key: 'unitPrice' },
        { label: 'Discount', key: 'discount' },
        { label: 'Total Amount', key: 'lineTotal' },
        { label: 'Payment Method', key: 'paymentMethod' },
        { label: 'Payment Status', key: 'paymentStatus' },
        { label: 'Order Status', key: 'orderStatus' }
      ],
      rows: filteredHistory
    });
  };

  if (lifetimeRecord) {
    return (
      <div className="space-y-4">
        <ReportHeader
          title={`${lifetimeRecord.customerName} — Lifetime Purchase History`}
          description={`Customer ID: ${lifetimeRecord.customerId} • Phone: ${formatPhoneForRole(lifetimeRecord.phone, allowPhone)} • Role: ${lifetimeRecord.role}`}
          breadcrumbs={[
            { label: 'Reports & Exports' },
            { label: 'Customer Reports', onClick: () => setSelectedCustomer(null) },
            { label: lifetimeRecord.customerName }
          ]}
          datePreset={datePreset}
          onDatePresetChange={onDatePresetChange}
          customStart={customStart}
          onCustomStartChange={onCustomStartChange}
          customEnd={customEnd}
          onCustomEndChange={onCustomEndChange}
          onExport={handleExportLifetime}
          canExport={canExport}
        />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setSelectedCustomer(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-pink-100 bg-white text-xs font-semibold text-gray-700 hover:bg-pink-50/50 cursor-pointer"
          >
            <ArrowLeft size={14} /> Back to Customers
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {[
            { label: 'Registered', val: formatDateShort(lifetimeRecord.registrationDate) },
            { label: 'First Purchase', val: formatDateShort(lifetimeRecord.firstPurchaseDate) },
            { label: 'Last Purchase', val: formatDateShort(lifetimeRecord.lastPurchaseDate) },
            { label: 'Total Orders', val: lifetimeRecord.totalOrders },
            { label: 'Unique Products', val: lifetimeRecord.totalProductsPurchased },
            { label: 'Lifetime Qty', val: lifetimeRecord.totalQuantityPurchased },
            { label: 'Lifetime Spent', val: formatCurrency(lifetimeRecord.totalAmountSpent) },
            { label: 'Avg Order Value', val: formatCurrency(lifetimeRecord.averageOrderValue) }
          ].map((m, i) => (
            <div key={i} className="bg-white rounded-xl border border-pink-100 p-3">
              <div className="text-[11px] font-semibold text-gray-500">{m.label}</div>
              <div className="text-sm font-bold text-gray-900 mt-0.5">{m.val}</div>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-pink-100 p-3 flex flex-wrap items-center gap-2 text-xs">
          <input
            type="text"
            placeholder="Product Name..."
            value={detProduct}
            onChange={(e) => setDetProduct(e.target.value)}
            className="border border-pink-100 rounded-lg px-2.5 py-1.5"
          />
          <input
            type="text"
            placeholder="Order ID..."
            value={detOrderId}
            onChange={(e) => setDetOrderId(e.target.value)}
            className="border border-pink-100 rounded-lg px-2.5 py-1.5"
          />
          <select value={detCategory} onChange={(e) => setDetCategory(e.target.value)} className="border border-pink-100 rounded-lg px-2.5 py-1.5 bg-white">
            <option value="all">All Categories</option>
            {(categories || []).map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
          </select>
          <select value={detBrand} onChange={(e) => setDetBrand(e.target.value)} className="border border-pink-100 rounded-lg px-2.5 py-1.5 bg-white">
            <option value="all">All Brands</option>
            {(brands || []).map(b => <option key={b.id} value={b.name}>{b.name}</option>)}
          </select>
          <input
            type="number"
            placeholder="Min Qty"
            value={detMinQty}
            onChange={(e) => setDetMinQty(e.target.value)}
            className="w-24 border border-pink-100 rounded-lg px-2.5 py-1.5"
          />
          <input
            type="number"
            placeholder="Max Price ₹"
            value={detMaxPrice}
            onChange={(e) => setDetMaxPrice(e.target.value)}
            className="w-28 border border-pink-100 rounded-lg px-2.5 py-1.5"
          />
        </div>

        <div className="bg-white rounded-2xl border border-pink-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100">
                <tr>
                  <th className="py-2.5 px-3">Purchase Date</th>
                  <th className="py-2.5 px-3">Order ID</th>
                  <th className="py-2.5 px-3">Product Name</th>
                  <th className="py-2.5 px-3">SKU / Barcode</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3 text-right">Qty</th>
                  <th className="py-2.5 px-3 text-right">Unit Price Paid</th>
                  <th className="py-2.5 px-3 text-right">Discount</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredHistory.length === 0 ? (
                  <tr><td colSpan={10} className="py-8 text-center text-gray-400">No purchase records match the selected filters.</td></tr>
                ) : filteredHistory.map(tx => (
                  <tr key={tx.id} className="hover:bg-pink-50/30 transition-colors">
                    <td className="py-2.5 px-3">{formatDateShort(tx.purchasedAt)}</td>
                    <td className="py-2.5 px-3 font-mono font-semibold">{tx.orderId}</td>
                    <td className="py-2.5 px-3 font-semibold text-gray-900">{tx.productName}</td>
                    <td className="py-2.5 px-3 font-mono text-gray-600">{tx.sku || tx.barcode || 'N/A'}</td>
                    <td className="py-2.5 px-3">{tx.category}</td>
                    <td className="py-2.5 px-3 text-right font-bold">{tx.quantity}</td>
                    <td className="py-2.5 px-3 text-right">{formatCurrency(tx.unitPrice)}</td>
                    <td className="py-2.5 px-3 text-right">{formatCurrency(tx.discount)}</td>
                    <td className="py-2.5 px-3 text-right font-extrabold text-[#D81B60]">{formatCurrency(tx.lineTotal)}</td>
                    <td className="py-2.5 px-3 capitalize">{tx.orderStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ReportHeader
        title="Customer Reports"
        description="Track customer spending, order frequency, and complete lifetime purchase histories."
        breadcrumbs={[{ label: 'Reports & Exports' }, { label: 'Customer Reports' }]}
        datePreset={datePreset}
        onDatePresetChange={onDatePresetChange}
        customStart={customStart}
        onCustomStartChange={onCustomStartChange}
        customEnd={customEnd}
        onCustomEndChange={onCustomEndChange}
        onExport={handleExportList}
        canExport={canExport}
      />

      <div className="bg-white rounded-2xl border border-pink-100 p-3 flex flex-wrap items-center gap-2 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search by Customer Name, Phone, or ID..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="w-full pl-8 pr-3 py-2 border border-pink-100 rounded-xl outline-none"
          />
        </div>
        <input
          type="number"
          placeholder="Min Spend ₹"
          value={minSpendFilter}
          onChange={(e) => { setMinSpendFilter(e.target.value); setPage(1); }}
          className="w-28 border border-pink-100 rounded-xl px-3 py-2"
        />
        <input
          type="number"
          placeholder="Min Orders"
          value={minOrdersFilter}
          onChange={(e) => { setMinOrdersFilter(e.target.value); setPage(1); }}
          className="w-28 border border-pink-100 rounded-xl px-3 py-2"
        />
        <select value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }} className="border border-pink-100 rounded-xl px-3 py-2 bg-white">
          <option value="all">All Categories</option>
          {(categories || []).map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>
        <select value={brandFilter} onChange={(e) => { setBrandFilter(e.target.value); setPage(1); }} className="border border-pink-100 rounded-xl px-3 py-2 bg-white">
          <option value="all">All Brands</option>
          {(brands || []).map(b => <option key={b.id} value={b.name}>{b.name}</option>)}
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-pink-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100">
              <tr>
                <th className="py-2.5 px-3">Customer Name</th>
                <th className="py-2.5 px-3">Customer ID</th>
                <th className="py-2.5 px-3">Phone</th>
                <th className="py-2.5 px-3 text-right">Orders</th>
                <th className="py-2.5 px-3 text-right">Products</th>
                <th className="py-2.5 px-3 text-right">Total Qty</th>
                <th className="py-2.5 px-3 text-right">Total Spent</th>
                <th className="py-2.5 px-3">First Purchase</th>
                <th className="py-2.5 px-3">Last Purchase</th>
                <th className="py-2.5 px-3 text-right">Avg Order</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {paginatedCustomers.length === 0 ? (
                <tr><td colSpan={11} className="py-10 text-center text-gray-400">No customers found matching filters.</td></tr>
              ) : paginatedCustomers.map(c => (
                <tr key={c.customerId} className="hover:bg-pink-50/30 transition-colors">
                  <td className="py-2.5 px-3 font-semibold text-gray-900">{c.customerName}</td>
                  <td className="py-2.5 px-3 font-mono text-gray-600">{c.customerId}</td>
                  <td className="py-2.5 px-3 font-mono">{formatPhoneForRole(c.phone, allowPhone)}</td>
                  <td className="py-2.5 px-3 text-right font-bold">{c.totalOrders}</td>
                  <td className="py-2.5 px-3 text-right">{c.totalProductsPurchased}</td>
                  <td className="py-2.5 px-3 text-right">{c.totalQuantityPurchased}</td>
                  <td className="py-2.5 px-3 text-right font-extrabold text-[#D81B60]">{formatCurrency(c.totalAmountSpent)}</td>
                  <td className="py-2.5 px-3">{formatDateShort(c.firstPurchaseDate)}</td>
                  <td className="py-2.5 px-3">{formatDateShort(c.lastPurchaseDate)}</td>
                  <td className="py-2.5 px-3 text-right">{formatCurrency(c.averageOrderValue)}</td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedCustomer(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white shadow-sm text-[11px] font-semibold hover:bg-gray-800 cursor-pointer"
                    >
                      <Eye size={12} /> History
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ReportPagination
          page={page}
          totalPages={totalPages}
          totalItems={filteredCustomers.length}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
