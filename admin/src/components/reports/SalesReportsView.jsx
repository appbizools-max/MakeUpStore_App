import React, { useState, useMemo } from 'react';
import { Search } from 'lucide-react';
import { isCountableSale, formatPhoneForRole } from '../../services/reportsService';
import {
  ReportHeader,
  ReportPagination,
  runUnifiedExport,
  formatCurrency,
  formatDateShort
} from './ReportSharedUI';

export default function SalesReportsView({
  transactions = [],
  categories = [],
  brands = [],
  employees = [],
  dateRange,
  datePreset,
  onDatePresetChange,
  customStart,
  onCustomStartChange,
  customEnd,
  onCustomEndChange,
  canExport,
  allowPhone,
  onOpenOrderInvoice
}) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [deliveryFilter, setDeliveryFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const filteredTx = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter(tx => {
      if (dateRange?.startMs && tx.purchasedMs < dateRange.startMs) return false;
      if (dateRange?.endMs && tx.purchasedMs > dateRange.endMs) return false;
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (brandFilter !== 'all' && tx.brand !== brandFilter) return false;
      if (employeeFilter !== 'all' && String(tx.employeeId) !== String(employeeFilter)) return false;
      if (paymentFilter !== 'all' && tx.paymentStatus !== paymentFilter) return false;
      if (deliveryFilter !== 'all' && tx.deliveryStatus !== deliveryFilter) return false;
      if (q) {
        const match =
          String(tx.orderId).toLowerCase().includes(q) ||
          tx.customerName.toLowerCase().includes(q) ||
          String(tx.customerPhone).toLowerCase().includes(q) ||
          tx.productName.toLowerCase().includes(q) ||
          String(tx.sku).toLowerCase().includes(q) ||
          String(tx.barcode).toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [transactions, dateRange, search, categoryFilter, brandFilter, employeeFilter, paymentFilter, deliveryFilter]);

  const summary = useMemo(() => {
    const countable = filteredTx.filter(tx => isCountableSale(tx.orderStatus));
    const orders = new Set();
    const products = new Set();
    const custCounts = new Map();
    let totalQty = 0;
    let totalRevenue = 0;

    countable.forEach(tx => {
      orders.add(tx.orderId);
      products.add(tx.productId);
      totalQty += tx.quantity;
      totalRevenue += tx.lineTotal;
      if (!custCounts.has(tx.customerId)) custCounts.set(tx.customerId, new Set());
      custCounts.get(tx.customerId).add(tx.orderId);
    });

    const repeatCustomers = Array.from(custCounts.values()).filter(set => set.size > 1).length;
    const avgOrderValue = orders.size > 0 ? totalRevenue / orders.size : 0;

    return {
      totalOrders: orders.size,
      totalProductsSold: products.size,
      totalQuantitySold: totalQty,
      totalRevenue,
      totalCustomers: custCounts.size,
      repeatCustomers,
      averageOrderValue: avgOrderValue
    };
  }, [filteredTx]);

  const totalPages = Math.max(1, Math.ceil(filteredTx.length / pageSize));
  const paginatedTx = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredTx.slice(start, start + pageSize);
  }, [filteredTx, page]);

  const handleExport = (format) => {
    return runUnifiedExport(format, {
      title: 'Sales Report',
      fileName: 'Salbeau_Complete_Sales_History',
      summary: [
        { label: 'Orders', value: summary.totalOrders },
        { label: 'Quantity Sold', value: summary.totalQuantitySold },
        { label: 'Revenue', value: formatCurrency(summary.totalRevenue) },
        { label: 'Customers', value: summary.totalCustomers }
      ],
      columns: [
        { label: 'Date', exportValue: r => formatDateShort(r.purchasedAt) },
        { label: 'Order ID', key: 'orderId' },
        { label: 'Customer', key: 'customerName' },
        { label: 'Phone', exportValue: r => formatPhoneForRole(r.customerPhone, allowPhone) },
        { label: 'Product', key: 'productName' },
        { label: 'Brand', key: 'brand' },
        { label: 'Category', key: 'category' },
        { label: 'Shade / Variant', exportValue: r => r.shadeName || '-' },
        { label: 'SKU / Barcode', exportValue: r => r.sku || r.barcode || 'N/A' },
        { label: 'Qty', key: 'quantity' },
        { label: 'Unit Price', key: 'unitPrice' },
        { label: 'Discount', key: 'discount' },
        { label: 'Total Amount', key: 'lineTotal' },
        { label: 'Employee', key: 'employeeName' },
        { label: 'Payment Method', key: 'paymentMethod' },
        { label: 'Payment Status', key: 'paymentStatus' },
        { label: 'Delivery Status', key: 'deliveryStatus' }
      ],
      rows: filteredTx
    });
  };

  return (
    <div className="space-y-4">
      <ReportHeader
        title="Sales Reports"
        description="Accurate historical sales transactions using actual prices paid at purchase."
        breadcrumbs={[{ label: 'Reports & Exports' }, { label: 'Sales Reports' }]}
        datePreset={datePreset}
        onDatePresetChange={onDatePresetChange}
        customStart={customStart}
        onCustomStartChange={onCustomStartChange}
        customEnd={customEnd}
        onCustomEndChange={onCustomEndChange}
        onExport={handleExport}
        canExport={canExport}
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Total Orders', val: summary.totalOrders },
          { label: 'Products Sold', val: summary.totalProductsSold },
          { label: 'Quantity Sold', val: summary.totalQuantitySold },
          { label: 'Total Revenue', val: formatCurrency(summary.totalRevenue) },
          { label: 'Total Customers', val: summary.totalCustomers },
          { label: 'Repeat Customers', val: summary.repeatCustomers },
          { label: 'Avg Order Value', val: formatCurrency(summary.averageOrderValue) }
        ].map((m, i) => (
          <div key={i} className="bg-white rounded-xl border border-pink-100 p-3">
            <div className="text-[11px] font-semibold text-gray-500">{m.label}</div>
            <div className="text-sm font-bold text-gray-900 mt-0.5">{m.val}</div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-pink-100 p-3 flex flex-wrap items-center gap-2 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search Order ID, Customer, Phone, Product, SKU, Barcode..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="w-full pl-8 pr-3 py-2 border border-pink-100 rounded-xl outline-none"
          />
        </div>
        <select value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }} className="border border-pink-100 rounded-xl px-2.5 py-2 bg-white">
          <option value="all">All Categories</option>
          {(categories || []).map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>
        <select value={brandFilter} onChange={(e) => { setBrandFilter(e.target.value); setPage(1); }} className="border border-pink-100 rounded-xl px-2.5 py-2 bg-white">
          <option value="all">All Brands</option>
          {(brands || []).map(b => <option key={b.id} value={b.name}>{b.name}</option>)}
        </select>
        <select value={employeeFilter} onChange={(e) => { setEmployeeFilter(e.target.value); setPage(1); }} className="border border-pink-100 rounded-xl px-2.5 py-2 bg-white">
          <option value="all">All Employees</option>
          {(employees || []).map(emp => <option key={emp.id} value={emp.id}>{emp.fullName || emp.name}</option>)}
        </select>
        <select value={paymentFilter} onChange={(e) => { setPaymentFilter(e.target.value); setPage(1); }} className="border border-pink-100 rounded-xl px-2.5 py-2 bg-white">
          <option value="all">All Payments</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
          <option value="refunded">Refunded</option>
        </select>
        <select value={deliveryFilter} onChange={(e) => { setDeliveryFilter(e.target.value); setPage(1); }} className="border border-pink-100 rounded-xl px-2.5 py-2 bg-white">
          <option value="all">All Delivery Statuses</option>
          <option value="placed">Placed</option>
          <option value="processing">Processing</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-pink-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100">
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Order ID</th>
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">Phone</th>
                <th className="py-2.5 px-3">Product</th>
                <th className="py-2.5 px-3">SKU / Barcode</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Unit Price</th>
                <th className="py-2.5 px-3 text-right">Discount</th>
                <th className="py-2.5 px-3 text-right">Total</th>
                <th className="py-2.5 px-3">Employee</th>
                <th className="py-2.5 px-3">Payment</th>
                <th className="py-2.5 px-3">Delivery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {paginatedTx.length === 0 ? (
                <tr><td colSpan={13} className="py-10 text-center text-gray-400">No sales transactions match the selected filters.</td></tr>
              ) : paginatedTx.map(tx => (
                <tr key={tx.id} className="hover:bg-pink-50/30 transition-colors">
                  <td className="py-2.5 px-3">{formatDateShort(tx.purchasedAt)}</td>
                  <td className="py-2.5 px-3 font-mono font-semibold">
                    {onOpenOrderInvoice && tx.orderRef ? (
                      <button
                        type="button"
                        onClick={() => onOpenOrderInvoice(tx.orderRef)}
                        className="text-sky-700 hover:underline cursor-pointer"
                      >
                        {tx.orderId}
                      </button>
                    ) : tx.orderId}
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-gray-900">{tx.customerName}</td>
                  <td className="py-2.5 px-3 font-mono">{formatPhoneForRole(tx.customerPhone, allowPhone)}</td>
                  <td className="py-2.5 px-3">{tx.productName}</td>
                  <td className="py-2.5 px-3 font-mono text-gray-600">{tx.sku || tx.barcode || 'N/A'}</td>
                  <td className="py-2.5 px-3 text-right font-bold">{tx.quantity}</td>
                  <td className="py-2.5 px-3 text-right">{formatCurrency(tx.unitPrice)}</td>
                  <td className="py-2.5 px-3 text-right">{formatCurrency(tx.discount)}</td>
                  <td className="py-2.5 px-3 text-right font-extrabold text-[#D81B60]">{formatCurrency(tx.lineTotal)}</td>
                  <td className="py-2.5 px-3 text-gray-600">{tx.employeeName || '—'}</td>
                  <td className="py-2.5 px-3 capitalize">{tx.paymentStatus}</td>
                  <td className="py-2.5 px-3 capitalize">{tx.deliveryStatus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ReportPagination
          page={page}
          totalPages={totalPages}
          totalItems={filteredTx.length}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
