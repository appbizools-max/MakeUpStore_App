import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Package,
  Users,
  UserCheck,
  TrendingUp,
  BarChart2
} from 'lucide-react';
import {
  resolveReportDateRange,
  extractHistoricalTransactions,
  fetchCustomerFollowups,
  fetchFulfillmentActivities,
  canViewCustomerPhone,
  toISTDateString
} from '../../services/reportsService';
import { hasActionPermission } from '../../utils/permissionEngine';
import ProductReportsView from '../reports/ProductReportsView';
import CustomerReportsView from '../reports/CustomerReportsView';
import EmployeeReportsView from '../reports/EmployeeReportsView';
import SalesReportsView from '../reports/SalesReportsView';
import ProductPerformanceView from '../reports/ProductPerformanceView';

const REPORT_CATEGORIES = [
  { id: 'product_reports', label: 'Product Reports', icon: Package },
  { id: 'customer_reports', label: 'Customer Reports', icon: Users },
  { id: 'employee_reports', label: 'Employee Reports', icon: UserCheck },
  { id: 'sales_reports', label: 'Sales Reports', icon: TrendingUp },
  { id: 'product_performance', label: 'Product Performance', icon: BarChart2 }
];

export default function ReportsManager({
  orders = [],
  products = [],
  users = [],
  employees = [],
  categories = [],
  brands = [],
  currentAuthUser = null,
  onOpenOrderInvoice = null
}) {
  const [activeCategory, setActiveCategory] = useState('product_reports');
  const [datePreset, setDatePreset] = useState('this_month');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return toISTDateString(d);
  });
  const [customEnd, setCustomEnd] = useState(() => toISTDateString(new Date()));

  const [followupsList, setFollowupsList] = useState([]);
  const [fulfillmentActivities, setFulfillmentActivities] = useState([]);
  const [preselectedCustomerId, setPreselectedCustomerId] = useState(null);

  const loadAsyncReportData = useCallback(async () => {
    const [fu, act] = await Promise.all([
      fetchCustomerFollowups(),
      fetchFulfillmentActivities()
    ]);
    setFollowupsList(fu);
    setFulfillmentActivities(act);
  }, []);

  useEffect(() => {
    loadAsyncReportData();
  }, [loadAsyncReportData]);

  const followupsMap = useMemo(() => {
    const map = new Map();
    followupsList.forEach(f => {
      map.set(`${f.customer_id}__${f.product_id}`, f);
    });
    return map;
  }, [followupsList]);

  const dateRange = useMemo(() => {
    return resolveReportDateRange(datePreset, customStart, customEnd);
  }, [datePreset, customStart, customEnd]);

  const transactions = useMemo(() => {
    return extractHistoricalTransactions(orders, products);
  }, [orders, products]);

  const canExport = hasActionPermission(currentAuthUser?.permissions, 'reports', 'export', currentAuthUser);
  const allowPhone = canViewCustomerPhone(currentAuthUser);

  const handleFollowupSaved = ({ currentRecord }) => {
    if (!currentRecord) return;
    setFollowupsList(prev => {
      const idx = prev.findIndex(f => f.customer_id === currentRecord.customer_id && f.product_id === currentRecord.product_id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = currentRecord;
        return copy;
      }
      return [currentRecord, ...prev];
    });
  };

  const handleNavigateToCustomer = (customerId) => {
    setPreselectedCustomerId(customerId);
    setActiveCategory('customer_reports');
  };

  const sharedProps = {
    dateRange,
    datePreset,
    onDatePresetChange: setDatePreset,
    customStart,
    onCustomStartChange: setCustomStart,
    customEnd,
    onCustomEndChange: setCustomEnd,
    canExport,
    allowPhone
  };

  return (
    <div className="space-y-4">
      {/* Compact 5-Category Navigation Selector */}
      <div className="bg-white rounded-2xl border border-pink-100/90 p-1.5 flex flex-wrap gap-1.5 shadow-2xs">
        {REPORT_CATEGORIES.map(cat => {
          const Icon = cat.icon;
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setActiveCategory(cat.id);
                if (cat.id !== 'customer_reports') setPreselectedCustomerId(null);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                active
                  ? 'bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white shadow-sm'
                  : 'text-gray-600 hover:bg-pink-50/60 hover:text-[#D81B60]'
              }`}
            >
              <Icon size={15} />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div>

      {activeCategory === 'product_reports' && (
        <ProductReportsView
          {...sharedProps}
          products={products}
          transactions={transactions}
          categories={categories}
          brands={brands}
          employees={employees}
          followupsMap={followupsMap}
          currentAuthUser={currentAuthUser}
          onFollowupSaved={handleFollowupSaved}
          onNavigateToCustomer={handleNavigateToCustomer}
        />
      )}

      {activeCategory === 'customer_reports' && (
        <CustomerReportsView
          {...sharedProps}
          users={users}
          transactions={transactions}
          categories={categories}
          brands={brands}
          preselectedCustomerId={preselectedCustomerId}
        />
      )}

      {activeCategory === 'employee_reports' && (
        <EmployeeReportsView
          {...sharedProps}
          employees={employees}
          fulfillmentActivities={fulfillmentActivities}
          orders={orders}
        />
      )}

      {activeCategory === 'sales_reports' && (
        <SalesReportsView
          {...sharedProps}
          transactions={transactions}
          categories={categories}
          brands={brands}
          employees={employees}
          onOpenOrderInvoice={onOpenOrderInvoice}
        />
      )}

      {activeCategory === 'product_performance' && (
        <ProductPerformanceView
          {...sharedProps}
          products={products}
          transactions={transactions}
        />
      )}
    </div>
  );
}
