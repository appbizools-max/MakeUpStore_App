import React, { useState, useMemo } from 'react';
import { buildProductPerformance } from '../../services/reportsService';
import {
  ReportHeader,
  ReportPagination,
  runUnifiedExport,
  formatCurrency,
  formatDateShort
} from './ReportSharedUI';

export default function ProductPerformanceView({
  products = [],
  transactions = [],
  dateRange,
  datePreset,
  onDatePresetChange,
  customStart,
  onCustomStartChange,
  customEnd,
  onCustomEndChange,
  canExport
}) {
  const [tab, setTab] = useState('best'); // 'best' | 'low' | 'no_sales'
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const { bestSellers, lowSellers, noSales } = useMemo(() => {
    return buildProductPerformance(products, transactions, dateRange);
  }, [products, transactions, dateRange]);

  const activeRows = tab === 'best' ? bestSellers : tab === 'low' ? lowSellers : noSales;
  const totalPages = Math.max(1, Math.ceil(activeRows.length / pageSize));
  const paginatedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return activeRows.slice(start, start + pageSize);
  }, [activeRows, page]);

  const handleExport = (format) => {
    const title = tab === 'best' ? 'Best Sellers' : tab === 'low' ? 'Low Sellers' : 'No Sales Products';
    const fileName = tab === 'best' ? 'Salbeau_Best_Sellers' : tab === 'low' ? 'Salbeau_Low_Sellers' : 'Salbeau_No_Sales';

    if (tab === 'no_sales') {
      return runUnifiedExport(format, {
        title,
        fileName,
        columns: [
          { label: 'Product', key: 'productName' },
          { label: 'Brand', key: 'brand' },
          { label: 'SKU', key: 'sku' },
          { label: 'Barcode', key: 'barcode' },
          { label: 'Category', key: 'category' },
          { label: 'Current Stock', key: 'currentStock' },
          { label: 'Last Sold Date', exportValue: r => formatDateShort(r.lastSoldDate) },
          { label: 'Days Since Last Sale', exportValue: r => r.daysSinceLastSale ?? 'Never Sold' }
        ],
        rows: noSales
      });
    }

    return runUnifiedExport(format, {
      title,
      fileName,
      columns: [
        { label: 'Rank', key: 'rank' },
        { label: 'Product Name', key: 'productName' },
        { label: 'Brand', key: 'brand' },
        { label: 'Category', key: 'category' },
        { label: 'SKU', key: 'sku' },
        { label: 'Barcode', key: 'barcode' },
        { label: 'Quantity Sold', key: 'totalQuantitySold' },
        { label: 'Orders', key: 'totalOrders' },
        { label: 'Customers', key: 'totalCustomers' },
        { label: 'Revenue (INR)', key: 'totalRevenue' },
        { label: 'Last Sold Date', exportValue: r => formatDateShort(r.lastSoldDate) },
        { label: 'Current Stock', key: 'currentStock' }
      ],
      rows: activeRows
    });
  };

  return (
    <div className="space-y-4">
      <ReportHeader
        title="Product Performance"
        description="Identify best sellers, low sellers, and zero-sale catalog products for the selected period."
        breadcrumbs={[{ label: 'Reports & Exports' }, { label: 'Product Performance' }]}
        datePreset={datePreset}
        onDatePresetChange={onDatePresetChange}
        customStart={customStart}
        onCustomStartChange={onCustomStartChange}
        customEnd={customEnd}
        onCustomEndChange={onCustomEndChange}
        onExport={handleExport}
        canExport={canExport}
      />

      <div className="flex flex-wrap items-center bg-white border border-pink-100 rounded-xl p-1 gap-1 max-w-full">
        {[
          { id: 'best', label: `Best Sellers (${bestSellers.length})` },
          { id: 'low', label: `Low Sellers (${lowSellers.length})` },
          { id: 'no_sales', label: `No Sales (${noSales.length})` }
        ].map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => { setTab(t.id); setPage(1); }}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === t.id ? 'bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white shadow-sm' : 'text-gray-600 hover:bg-pink-50/50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-pink-100 overflow-hidden">
        <div className="overflow-x-auto">
          {tab === 'no_sales' ? (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100">
                <tr>
                  <th className="py-2.5 px-3">Product</th>
                  <th className="py-2.5 px-3">SKU</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Current Stock</th>
                  <th className="py-2.5 px-3">Last Sold Date</th>
                  <th className="py-2.5 px-3 text-right">Days Since Last Sale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {paginatedRows.length === 0 ? (
                  <tr><td colSpan={6} className="py-10 text-center text-gray-400">Every product recorded sales during this period.</td></tr>
                ) : paginatedRows.map(r => (
                  <tr key={r.productId} className="hover:bg-pink-50/30 transition-colors">
                    <td className="py-2.5 px-3 font-semibold text-gray-900">{r.productName}</td>
                    <td className="py-2.5 px-3 font-mono text-gray-600">{r.sku}</td>
                    <td className="py-2.5 px-3">{r.category}</td>
                    <td className="py-2.5 px-3">{r.currentStock}</td>
                    <td className="py-2.5 px-3">{formatDateShort(r.lastSoldDate)}</td>
                    <td className="py-2.5 px-3 text-right font-extrabold text-[#D81B60]">
                      {r.daysSinceLastSale !== null ? `${r.daysSinceLastSale} days` : 'Never Sold'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100">
                <tr>
                  <th className="py-2.5 px-3">Rank</th>
                  <th className="py-2.5 px-3">Product</th>
                  <th className="py-2.5 px-3">SKU</th>
                  <th className="py-2.5 px-3 text-right">Quantity Sold</th>
                  <th className="py-2.5 px-3 text-right">Orders</th>
                  <th className="py-2.5 px-3 text-right">Customers</th>
                  <th className="py-2.5 px-3 text-right">Revenue</th>
                  <th className="py-2.5 px-3">Last Sold Date</th>
                  <th className="py-2.5 px-3">Current Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {paginatedRows.length === 0 ? (
                  <tr><td colSpan={9} className="py-10 text-center text-gray-400">No product sales found in this period.</td></tr>
                ) : paginatedRows.map(r => (
                  <tr key={r.productId} className="hover:bg-pink-50/30 transition-colors">
                    <td className="py-2.5 px-3 font-bold text-gray-900">#{r.rank}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        {r.productImage ? (
                          <img src={r.productImage} alt="" className="w-7 h-7 rounded-lg object-cover border border-pink-100 shrink-0" />
                        ) : (
                          <div className="w-7 h-7 rounded-lg bg-gray-100 flex items-center justify-center text-[9px] text-gray-400 shrink-0">IMG</div>
                        )}
                        <span className="font-semibold text-gray-900">{r.productName}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-gray-600">{r.sku}</td>
                    <td className="py-2.5 px-3 text-right font-bold">{r.totalQuantitySold}</td>
                    <td className="py-2.5 px-3 text-right">{r.totalOrders}</td>
                    <td className="py-2.5 px-3 text-right">{r.totalCustomers}</td>
                    <td className="py-2.5 px-3 text-right font-extrabold text-[#D81B60]">{formatCurrency(r.totalRevenue)}</td>
                    <td className="py-2.5 px-3">{formatDateShort(r.lastSoldDate)}</td>
                    <td className="py-2.5 px-3 text-[11px] text-gray-600">{r.currentStock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <ReportPagination
          page={page}
          totalPages={totalPages}
          totalItems={activeRows.length}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
