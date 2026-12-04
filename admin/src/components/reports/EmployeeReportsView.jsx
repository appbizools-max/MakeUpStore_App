import React, { useState, useMemo } from 'react';
import { Search, Eye, ArrowLeft } from 'lucide-react';
import { buildEmployeePerformanceRows } from '../../services/reportsService';
import {
  ReportHeader,
  ReportPagination,
  runUnifiedExport,
  formatDateShort
} from './ReportSharedUI';

export default function EmployeeReportsView({
  employees = [],
  fulfillmentActivities = [],
  orders = [],
  dateRange,
  datePreset,
  onDatePresetChange,
  customStart,
  onCustomStartChange,
  customEnd,
  onCustomEndChange,
  canExport
}) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [activityFilter, setActivityFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [selectedEmp, setSelectedEmp] = useState(null);
  const [sectionTab, setSectionTab] = useState('packing'); // 'packing' | 'dispatch' | 'delivery'

  // Detail filters
  const [detProduct, setDetProduct] = useState('');
  const [detOrderId, setDetOrderId] = useState('');
  const [detCustomer, setDetCustomer] = useState('');
  const [detStatus, setDetStatus] = useState('all');

  const empRows = useMemo(() => {
    return buildEmployeePerformanceRows(employees, fulfillmentActivities, orders, dateRange);
  }, [employees, fulfillmentActivities, orders, dateRange]);

  const roleOptions = useMemo(() => {
    return Array.from(new Set(empRows.map(e => e.role).filter(Boolean))).sort();
  }, [empRows]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return empRows.filter(e => {
      if (roleFilter !== 'all' && e.role !== roleFilter) return false;
      if (activityFilter === 'packing' && e.ordersPacked === 0) return false;
      if (activityFilter === 'dispatch' && e.ordersDispatched === 0) return false;
      if (activityFilter === 'delivery' && e.ordersDelivered === 0) return false;
      if (q) {
        const match =
          e.employeeName.toLowerCase().includes(q) ||
          String(e.employeeCode).toLowerCase().includes(q) ||
          String(e.employeeId).toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [empRows, search, roleFilter, activityFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize));
  const paginatedEmployees = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredEmployees.slice(start, start + pageSize);
  }, [filteredEmployees, page]);

  const activeEmpRecord = useMemo(() => {
    if (!selectedEmp) return null;
    return empRows.find(e => String(e.employeeId) === String(selectedEmp.employeeId)) || selectedEmp;
  }, [selectedEmp, empRows]);

  const sectionRecords = useMemo(() => {
    if (!activeEmpRecord) return [];
    const list =
      sectionTab === 'packing'
        ? activeEmpRecord.packingRecords
        : sectionTab === 'dispatch'
        ? activeEmpRecord.dispatchRecords
        : activeEmpRecord.deliveryRecords;

    return list.filter(r => {
      if (detProduct && !r.productName.toLowerCase().includes(detProduct.toLowerCase())) return false;
      if (detOrderId && !String(r.orderId).toLowerCase().includes(detOrderId.toLowerCase())) return false;
      if (detCustomer && !r.customerName.toLowerCase().includes(detCustomer.toLowerCase())) return false;
      if (detStatus !== 'all' && String(r.status).toLowerCase() !== detStatus) return false;
      return true;
    });
  }, [activeEmpRecord, sectionTab, detProduct, detOrderId, detCustomer, detStatus]);

  const handleExportMain = (format) => {
    return runUnifiedExport(format, {
      title: 'Employee Performance Report',
      fileName: 'Salbeau_Employee_Performance',
      columns: [
        { label: 'Employee Name', key: 'employeeName' },
        { label: 'Employee ID', key: 'employeeCode' },
        { label: 'Role', key: 'role' },
        { label: 'Orders Packed', key: 'ordersPacked' },
        { label: 'Qty Packed', key: 'quantityPacked' },
        { label: 'Orders Dispatched', key: 'ordersDispatched' },
        { label: 'Qty Dispatched', key: 'quantityDispatched' },
        { label: 'Orders Delivered', key: 'ordersDelivered' },
        { label: 'Qty Delivered', key: 'quantityDelivered' },
        { label: 'Customers Served', key: 'customersServed' }
      ],
      rows: filteredEmployees
    });
  };

  const handleExportSection = (format) => {
    const label = sectionTab === 'packing' ? 'Packing Report' : sectionTab === 'dispatch' ? 'Dispatch Report' : 'Delivery Report';
    return runUnifiedExport(format, {
      title: `${activeEmpRecord.employeeName} — ${label}`,
      fileName: `Employee_${sectionTab}_${activeEmpRecord.employeeCode}`,
      columns: [
        { label: 'Date', exportValue: r => formatDateShort(r.date) },
        { label: 'Order ID', key: 'orderId' },
        { label: 'Customer', key: 'customerName' },
        { label: 'Product', key: 'productName' },
        { label: 'Quantity', key: 'quantity' },
        { label: 'Status', key: 'status' }
      ],
      rows: sectionRecords
    });
  };

  if (activeEmpRecord) {
    return (
      <div className="space-y-4">
        <ReportHeader
          title={`${activeEmpRecord.employeeName} — Employee Performance`}
          description={`ID: ${activeEmpRecord.employeeCode} • Role: ${activeEmpRecord.role}`}
          breadcrumbs={[
            { label: 'Reports & Exports' },
            { label: 'Employee Reports', onClick: () => setSelectedEmp(null) },
            { label: activeEmpRecord.employeeName }
          ]}
          datePreset={datePreset}
          onDatePresetChange={onDatePresetChange}
          customStart={customStart}
          onCustomStartChange={onCustomStartChange}
          customEnd={customEnd}
          onCustomEndChange={onCustomEndChange}
          onExport={handleExportSection}
          canExport={canExport}
        />

        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex flex-wrap items-center bg-white border border-pink-100 rounded-xl p-1 gap-1 max-w-full">
            {[
              { id: 'packing', label: `1. Packing (${activeEmpRecord.ordersPacked})` },
              { id: 'dispatch', label: `2. Dispatch (${activeEmpRecord.ordersDispatched})` },
              { id: 'delivery', label: `3. Delivery (${activeEmpRecord.ordersDelivered})` }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSectionTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  sectionTab === tab.id ? 'bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white shadow-sm' : 'text-gray-600 hover:bg-pink-50/50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSelectedEmp(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-pink-100 bg-white text-xs font-semibold text-gray-700 hover:bg-pink-50/50 cursor-pointer"
          >
            <ArrowLeft size={14} /> Back to Employees
          </button>
        </div>

        {/* Section KPIs */}
        {sectionTab === 'packing' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-pink-100 p-3"><div className="text-[11px] text-gray-500 font-semibold">Orders Packed</div><div className="text-base font-bold">{activeEmpRecord.ordersPacked}</div></div>
            <div className="bg-white rounded-xl border border-pink-100 p-3"><div className="text-[11px] text-gray-500 font-semibold">Products Packed</div><div className="text-base font-bold">{activeEmpRecord.productsPacked}</div></div>
            <div className="bg-white rounded-xl border border-pink-100 p-3"><div className="text-[11px] text-gray-500 font-semibold">Total Qty Packed</div><div className="text-base font-bold">{activeEmpRecord.quantityPacked}</div></div>
            <div className="bg-white rounded-xl border border-pink-100 p-3"><div className="text-[11px] text-gray-500 font-semibold">Activity Count</div><div className="text-base font-bold">{activeEmpRecord.packingActivityCount}</div></div>
          </div>
        )}

        {sectionTab === 'dispatch' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-xl border border-pink-100 p-3"><div className="text-[11px] text-gray-500 font-semibold">Orders Dispatched</div><div className="text-base font-bold">{activeEmpRecord.ordersDispatched}</div></div>
            <div className="bg-white rounded-xl border border-pink-100 p-3"><div className="text-[11px] text-gray-500 font-semibold">Products Dispatched</div><div className="text-base font-bold">{activeEmpRecord.productsDispatched}</div></div>
            <div className="bg-white rounded-xl border border-pink-100 p-3"><div className="text-[11px] text-gray-500 font-semibold">Total Qty Dispatched</div><div className="text-base font-bold">{activeEmpRecord.quantityDispatched}</div></div>
          </div>
        )}

        {sectionTab === 'delivery' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-pink-100 p-3"><div className="text-[11px] text-gray-500 font-semibold">Orders Delivered</div><div className="text-base font-bold">{activeEmpRecord.ordersDelivered}</div></div>
            <div className="bg-white rounded-xl border border-pink-100 p-3"><div className="text-[11px] text-gray-500 font-semibold">Products Delivered</div><div className="text-base font-bold">{activeEmpRecord.productsDelivered}</div></div>
            <div className="bg-white rounded-xl border border-pink-100 p-3"><div className="text-[11px] text-gray-500 font-semibold">Total Qty Delivered</div><div className="text-base font-bold">{activeEmpRecord.quantityDelivered}</div></div>
            <div className="bg-white rounded-xl border border-pink-100 p-3"><div className="text-[11px] text-gray-500 font-semibold">Customers Served</div><div className="text-base font-bold">{activeEmpRecord.customersServed}</div></div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-pink-100 p-3 flex flex-wrap items-center gap-2 text-xs">
          <input type="text" placeholder="Filter by Product..." value={detProduct} onChange={(e) => setDetProduct(e.target.value)} className="border border-pink-100 rounded-lg px-2.5 py-1.5" />
          <input type="text" placeholder="Filter by Order ID..." value={detOrderId} onChange={(e) => setDetOrderId(e.target.value)} className="border border-pink-100 rounded-lg px-2.5 py-1.5" />
          <input type="text" placeholder="Filter by Customer..." value={detCustomer} onChange={(e) => setDetCustomer(e.target.value)} className="border border-pink-100 rounded-lg px-2.5 py-1.5" />
          <select value={detStatus} onChange={(e) => setDetStatus(e.target.value)} className="border border-pink-100 rounded-lg px-2.5 py-1.5 bg-white">
            <option value="all">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="processing">Processing</option>
            <option value="shipped">Shipped</option>
            <option value="delivered">Delivered</option>
          </select>
        </div>

        <div className="bg-white rounded-2xl border border-pink-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100">
                <tr>
                  <th className="py-2.5 px-3">Date &amp; Time</th>
                  <th className="py-2.5 px-3">Order ID</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Product</th>
                  <th className="py-2.5 px-3 text-right">Quantity</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sectionRecords.length === 0 ? (
                  <tr><td colSpan={6} className="py-8 text-center text-gray-400">No {sectionTab} activity records found for this employee.</td></tr>
                ) : sectionRecords.map(r => (
                  <tr key={r.id} className="hover:bg-pink-50/30 transition-colors">
                    <td className="py-2.5 px-3">{formatDateShort(r.date)}</td>
                    <td className="py-2.5 px-3 font-mono font-semibold">{r.orderId}</td>
                    <td className="py-2.5 px-3">{r.customerName}</td>
                    <td className="py-2.5 px-3 font-semibold text-gray-900">{r.productName}</td>
                    <td className="py-2.5 px-3 text-right font-bold">{r.quantity}</td>
                    <td className="py-2.5 px-3 capitalize">{r.status}</td>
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
        title="Employee Reports"
        description="Track verified packing, dispatch, and delivery contributions per employee without double-counting."
        breadcrumbs={[{ label: 'Reports & Exports' }, { label: 'Employee Reports' }]}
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
            placeholder="Search by Employee Name or ID..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="w-full pl-8 pr-3 py-2 border border-pink-100 rounded-xl outline-none"
          />
        </div>
        <select value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }} className="border border-pink-100 rounded-xl px-3 py-2 bg-white">
          <option value="all">All Roles</option>
          {roleOptions.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
        <select value={activityFilter} onChange={(e) => { setActivityFilter(e.target.value); setPage(1); }} className="border border-pink-100 rounded-xl px-3 py-2 bg-white">
          <option value="all">All Activities</option>
          <option value="packing">Active Packers</option>
          <option value="dispatch">Active Dispatchers</option>
          <option value="delivery">Active Delivery Partners</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-pink-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100">
              <tr>
                <th className="py-2.5 px-3">Employee Name</th>
                <th className="py-2.5 px-3">ID</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3 text-right">Orders Packed</th>
                <th className="py-2.5 px-3 text-right">Qty Packed</th>
                <th className="py-2.5 px-3 text-right">Orders Dispatched</th>
                <th className="py-2.5 px-3 text-right">Qty Dispatched</th>
                <th className="py-2.5 px-3 text-right">Orders Delivered</th>
                <th className="py-2.5 px-3 text-right">Qty Delivered</th>
                <th className="py-2.5 px-3 text-right">Customers Served</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {paginatedEmployees.length === 0 ? (
                <tr><td colSpan={11} className="py-10 text-center text-gray-400">No employees found matching filters.</td></tr>
              ) : paginatedEmployees.map(emp => (
                <tr key={emp.employeeId} className="hover:bg-pink-50/30 transition-colors">
                  <td className="py-2.5 px-3 font-semibold text-gray-900">{emp.employeeName}</td>
                  <td className="py-2.5 px-3 font-mono text-gray-600">{emp.employeeCode}</td>
                  <td className="py-2.5 px-3">{emp.role}</td>
                  <td className="py-2.5 px-3 text-right">{emp.ordersPacked}</td>
                  <td className="py-2.5 px-3 text-right font-bold">{emp.quantityPacked}</td>
                  <td className="py-2.5 px-3 text-right">{emp.ordersDispatched}</td>
                  <td className="py-2.5 px-3 text-right font-bold">{emp.quantityDispatched}</td>
                  <td className="py-2.5 px-3 text-right">{emp.ordersDelivered}</td>
                  <td className="py-2.5 px-3 text-right font-bold">{emp.quantityDelivered}</td>
                  <td className="py-2.5 px-3 text-right">{emp.customersServed}</td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedEmp(emp)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white shadow-sm text-[11px] font-semibold hover:bg-gray-800 cursor-pointer"
                    >
                      <Eye size={12} /> Details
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
          totalItems={filteredEmployees.length}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
