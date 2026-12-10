import React, { useState, useMemo, useEffect } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Filter,
  RefreshCw,
  Package,
  Layers,
  Sparkles,
  ShoppingBag,
  BadgePlus,
  ArrowRight,
  User,
  AlertCircle,
  Eye,
  Check,
  X,
  FileText,
  Calendar,
  ChevronDown,
  ChevronUp,
  Tag,
  Download,
  FileSpreadsheet
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useAdmin } from '../../context/AdminContext';

export default function ApprovalCenterPage({ onNavigate }) {
  const {
    employeeOperations = [],
    approveEmployeeOperation,
    rejectEmployeeOperation,
    refreshEmployeeOperations,
    currentAuthUser
  } = useAdmin();

  const [filterStatus, setFilterStatus] = useState('pending'); // 'pending' | 'approved' | 'rejected' | 'all'
  const [filterModule, setFilterModule] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedOpId, setExpandedOpId] = useState(null);
  const [isProcessingId, setIsProcessingId] = useState(null);
  const [rejectionModalOp, setRejectionModalOp] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [previewImageModal, setPreviewImageModal] = useState(null);

  useEffect(() => {
    if (typeof refreshEmployeeOperations === 'function') {
      refreshEmployeeOperations();
    }
  }, []);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    if (refreshEmployeeOperations) {
      await refreshEmployeeOperations();
    }
    setTimeout(() => setIsRefreshing(false), 500);
  };

  // Flatten single or bulk product operation payloads into verifiable rows (including child shades)
  const extractProductVerificationList = (op) => {
    if (!op || (op.module || '').toLowerCase() !== 'products') return [];
    const raw = op.new_data;
    if (!raw) return [];
    return Array.isArray(raw) ? raw : [raw];
  };

  const resolveProductImage = (p, sh = null) => {
    if (sh?.image) return sh.image;
    if (Array.isArray(sh?.images) && sh.images[0]) return sh.images[0];
    if (p?.imageUrl) return p.imageUrl;
    if (p?.image) return p.image;
    if (p?.productImageUrl) return p.productImageUrl;
    if (Array.isArray(p?.images) && p.images[0]) return p.images[0];
    if (Array.isArray(p?.shades)) {
      const shadeWithImg = p.shades.find(s => s?.image || (Array.isArray(s?.images) && s.images[0]));
      if (shadeWithImg) return shadeWithImg.image || shadeWithImg.images[0];
    }
    return '';
  };

  const collectProductImages = (p) => {
    const urls = [];
    const pushUrl = (u) => {
      if (u && typeof u === 'string' && !urls.includes(u)) urls.push(u);
    };
    pushUrl(p?.imageUrl);
    pushUrl(p?.image);
    pushUrl(p?.productImageUrl);
    if (Array.isArray(p?.images)) p.images.forEach(pushUrl);
    if (Array.isArray(p?.shades)) {
      p.shades.forEach(sh => {
        pushUrl(sh?.image);
        if (Array.isArray(sh?.images)) sh.images.forEach(pushUrl);
      });
    }
    return urls;
  };

  const calcDiscPct = (mrpVal, priceVal) => {
    const m = Number(mrpVal || 0);
    const pr = Number(priceVal || 0);
    if (m <= 0 || pr <= 0 || pr >= m) return 0;
    return Math.round(((m - pr) / m) * 100);
  };

  const buildExcelRowsForOperations = (opsList) => {
    const excelRows = [];
    opsList.forEach((op) => {
      const items = extractProductVerificationList(op);
      items.forEach((p) => {
        const shades = Array.isArray(p.shades) && p.shades.length > 0 ? p.shades : [null];
        const discounts = p.discountPercentages || p.quantityTiers?.roleDiscounts || {};
        shades.forEach((sh) => {
          const primaryImg = resolveProductImage(p, sh);
          const mrpVal = Number(sh?.mrp ?? p.mrp ?? 0);
          const genPrice = Number(sh?.generalPrice ?? p.generalPrice ?? p.general_price ?? mrpVal);
          const salonPrice = Number(sh?.salonPrice ?? p.salonPrice ?? p.salon_price ?? mrpVal);
          const artistPrice = Number(sh?.artistPrice ?? p.artistPrice ?? p.artist_price ?? mrpVal);
          const beauticianPrice = Number(sh?.beauticianPrice ?? p.beauticianPrice ?? p.beautician_price ?? mrpVal);

          excelRows.push({
            'BARCODE': sh ? (sh.barcode || p.barcode || '') : (p.barcode || ''),
            'BRAND': p.brandName || p.brand_name || p.brand || '',
            'IMAGE': primaryImg,
            'SKU_NUMBER': sh ? (sh.sku || p.sku || p.parentSku || '') : (p.sku || p.parentSku || ''),
            'PRODUCT_NAME': p.name || op.record_title || '',
            'CATEGORY': p.category || '',
            'SUBCATEGORY': p.subcategory || '',
            'SHADE_NAME': sh ? (sh.name || '') : (p.shadeName || ''),
            'HEX & SWATCH': sh?.hexColor || sh?.hex || p.hexColor || '',
            'SIZE_OR_WEIGHT': sh?.size || p.size || p.netQty || '',
            'MRP': mrpVal,
            'GENERAL_DISCOUNT_%': Number(discounts.general ?? p.generalDiscount ?? calcDiscPct(mrpVal, genPrice)),
            'GENERAL_USER_PRICE': genPrice,
            'SALON_DISCOUNT_%': Number(discounts.salon ?? p.salonDiscount ?? calcDiscPct(mrpVal, salonPrice)),
            'SALON_PRICE': salonPrice,
            'MAKEUP_ARTIST_DISCOUNT_%': Number(discounts.artist ?? p.artistDiscount ?? calcDiscPct(mrpVal, artistPrice)),
            'MAKEUP_ARTIST_PRICE': artistPrice,
            'BEAUTICIAN_DISCOUNT_%': Number(discounts.beautician ?? p.beauticianDiscount ?? calcDiscPct(mrpVal, beauticianPrice)),
            'BEAUTICIAN_PRICE': beauticianPrice,
            'GST_%': Number(p.gstPercent ?? p.gst ?? 18),
            'PRODUCT_ACTIVE': p.enabled !== false ? 'TRUE' : 'FALSE',
            'STATUS': p.status || 'draft'
          });
        });
      });
    });
    return excelRows;
  };

  const handleDownloadVerificationExcel = (opsToExport, filenamePrefix = 'employee_products_verification') => {
    const rows = buildExcelRowsForOperations(opsToExport);
    if (rows.length === 0) {
      alert('No product rows available to export in the selected operations.');
      return;
    }
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    const keys = Object.keys(rows[0] || {});
    ws['!cols'] = keys.map(k => ({
      wch: Math.min(48, Math.max(k.length + 3, ...rows.slice(0, 50).map(r => String(r[k] ?? '').length + 2)))
    }));
    XLSX.utils.book_append_sheet(wb, ws, 'Physical Verification');
    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `${filenamePrefix}_${stamp}.xlsx`);
  };

  const pendingProductOps = useMemo(() => {
    return employeeOperations.filter(
      op => op.status === 'pending' && (op.module || '').toLowerCase() === 'products' && op.new_data
    );
  }, [employeeOperations]);

  const metrics = useMemo(() => {
    const total = employeeOperations.length;
    const pending = employeeOperations.filter(op => op.status === 'pending').length;
    const approved = employeeOperations.filter(op => op.status === 'approved').length;
    const rejected = employeeOperations.filter(op => op.status === 'rejected').length;
    return { total, pending, approved, rejected };
  }, [employeeOperations]);

  const filteredOperations = useMemo(() => {
    return employeeOperations.filter(op => {
      // Status Filter
      if (filterStatus !== 'all' && op.status !== filterStatus) return false;

      // Module Filter
      if (filterModule !== 'all' && (op.module || '').toLowerCase() !== filterModule.toLowerCase()) return false;

      // Search term
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const matchesName = (op.employee_name || '').toLowerCase().includes(q);
        const matchesOp = (op.operation_type || '').toLowerCase().includes(q);
        const matchesMod = (op.module || '').toLowerCase().includes(q);
        const matchesRecord = (op.record_title || op.entity_id || '').toLowerCase().includes(q);
        if (!matchesName && !matchesOp && !matchesMod && !matchesRecord) return false;
      }

      return true;
    });
  }, [employeeOperations, filterStatus, filterModule, searchTerm]);

  const handleApprove = async (op) => {
    if (!window.confirm(`Approve this ${op.operation_type} operation by ${op.employee_name}? Changes will be published to the live store immediately.`)) {
      return;
    }
    try {
      setIsProcessingId(op.id);
      await approveEmployeeOperation(op.id);
    } catch (err) {
      alert(`Approval failed: ${err.message || 'Unknown error'}`);
    } finally {
      setIsProcessingId(null);
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectionModalOp) return;
    try {
      setIsProcessingId(rejectionModalOp.id);
      await rejectEmployeeOperation(rejectionModalOp.id, rejectionReason.trim());
      setRejectionModalOp(null);
      setRejectionReason('');
    } catch (err) {
      alert(`Rejection failed: ${err.message || 'Unknown error'}`);
    } finally {
      setIsProcessingId(null);
    }
  };

  const formatDateTime = (isoDate) => {
    if (!isoDate) return 'N/A';
    try {
      return new Date(isoDate).toLocaleString('en-IN', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return 'N/A';
    }
  };

  const getModuleBadge = (mod) => {
    const m = (mod || '').toLowerCase();
    switch (m) {
      case 'products':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white text-[#D81B60] border border-pink-200">
            <Package size={11} /> Products
          </span>
        );
      case 'categories':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
            <Layers size={11} /> Categories
          </span>
        );
      case 'brands':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
            <BadgePlus size={11} /> Brands
          </span>
        );
      case 'orders':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
            <ShoppingBag size={11} /> Orders
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-gray-50 text-gray-700 border border-gray-200">
            <Tag size={11} /> {mod || 'General'}
          </span>
        );
    }
  };

  const getOperationTypeBadge = (opType) => {
    const t = (opType || '').toUpperCase();
    if (t.includes('CREATE') || t.includes('ADD')) {
      return <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-black text-[10.5px] border border-emerald-200">➕ {opType}</span>;
    }
    if (t.includes('UPDATE') || t.includes('EDIT')) {
      return <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 font-black text-[10.5px] border border-sky-200">✏️ {opType}</span>;
    }
    if (t.includes('DELETE') || t.includes('REMOVE')) {
      return <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 font-black text-[10.5px] border border-rose-200">🗑️ {opType}</span>;
    }
    return <span className="px-2 py-0.5 rounded-md bg-gray-50 text-gray-700 font-black text-[10.5px] border border-gray-200">{opType}</span>;
  };

  const renderDataDiff = (oldData, newData) => {
    if (!oldData && !newData) {
      return <div className="text-xs text-gray-500 italic">No diff payload recorded</div>;
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
        {oldData && (
          <div className="bg-rose-50/50 border border-rose-100 rounded-xl p-3">
            <div className="text-[11px] font-bold text-rose-800 uppercase tracking-wider mb-1 flex items-center gap-1">
              <span>Previous / Live Data</span>
            </div>
            <pre className="text-[11px] font-mono text-gray-700 overflow-x-auto max-h-48 whitespace-pre-wrap">
              {typeof oldData === 'object' ? JSON.stringify(oldData, null, 2) : String(oldData)}
            </pre>
          </div>
        )}
        {newData && (
          <div className="bg-emerald-50/50 border border-emerald-100 rounded-xl p-3">
            <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider mb-1 flex items-center gap-1">
              <span>Proposed Changes (Pending Approval)</span>
            </div>
            <pre className="text-[11px] font-mono text-gray-700 overflow-x-auto max-h-48 whitespace-pre-wrap">
              {typeof newData === 'object' ? JSON.stringify(newData, null, 2) : String(newData)}
            </pre>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in bg-white text-black min-h-screen pb-16">
      {/* 1. Header */}
      <div className="bg-white border border-[#FCE4EC] rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1.5">
            <div className="w-9 h-9 rounded-xl bg-[#D81B60] text-white flex items-center justify-center shadow-xs">
              <ShieldCheck size={20} />
            </div>
            <h1 className="text-xl font-bold text-black tracking-tight">
              Employee Operations & Approval Center
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-white text-[#D81B60] border border-[#F8B4CB]">
              Production Gatekeeper
            </span>
          </div>
          <p className="text-xs text-black font-normal">
            Every product catalog modification, category change, or price update submitted by an employee is queued here for review. Employee changes do not affect the live User App until approved.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          {pendingProductOps.length > 0 && (
            <button
              type="button"
              onClick={() => handleDownloadVerificationExcel(pendingProductOps, 'all_pending_products_verification')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95"
              title="Download all pending employee-submitted products as Excel for physical verification"
            >
              <FileSpreadsheet size={14} />
              <span>Download Pending Excel ({pendingProductOps.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#FCE4EC] hover:border-[#D81B60] hover:bg-[#FFF5F8] text-black text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
          >
            <RefreshCw size={14} className={`text-[#D81B60] ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Sync Live</span>
          </button>
        </div>
      </div>

      {/* 2. KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          onClick={() => setFilterStatus('pending')}
          className={`bg-white border rounded-2xl p-4 shadow-sm cursor-pointer transition-all ${
            filterStatus === 'pending' ? 'border-[#D81B60] ring-2 ring-[#D81B60]/10 bg-white' : 'border-[#FCE4EC] hover:border-[#D81B60]'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-black uppercase tracking-wider">Pending Approval</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
              <Clock size={14} />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-700">{metrics.pending}</div>
          <p className="text-[11px] text-black font-normal mt-0.5">Awaiting Administrator Review</p>
        </div>

        <div
          onClick={() => setFilterStatus('approved')}
          className={`bg-white border rounded-2xl p-4 shadow-sm cursor-pointer transition-all ${
            filterStatus === 'approved' ? 'border-[#D81B60] ring-2 ring-[#D81B60]/10 bg-white' : 'border-[#FCE4EC] hover:border-[#D81B60]'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-black uppercase tracking-wider">Approved & Live</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 size={14} />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-700">{metrics.approved}</div>
          <p className="text-[11px] text-black font-normal mt-0.5">Published to production User App</p>
        </div>

        <div
          onClick={() => setFilterStatus('rejected')}
          className={`bg-white border rounded-2xl p-4 shadow-sm cursor-pointer transition-all ${
            filterStatus === 'rejected' ? 'border-[#D81B60] ring-2 ring-[#D81B60]/10 bg-white' : 'border-[#FCE4EC] hover:border-[#D81B60]'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-black uppercase tracking-wider">Rejected</span>
            <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center">
              <XCircle size={14} />
            </div>
          </div>
          <div className="text-2xl font-black text-rose-700">{metrics.rejected}</div>
          <p className="text-[11px] text-black font-normal mt-0.5">Declined operations</p>
        </div>

        <div
          onClick={() => setFilterStatus('all')}
          className={`bg-white border rounded-2xl p-4 shadow-sm cursor-pointer transition-all ${
            filterStatus === 'all' ? 'border-[#D81B60] ring-2 ring-[#D81B60]/10 bg-white' : 'border-[#FCE4EC] hover:border-[#D81B60]'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-black uppercase tracking-wider">Total Operations</span>
            <div className="w-7 h-7 rounded-lg bg-white text-[#D81B60] flex items-center justify-center">
              <FileText size={14} />
            </div>
          </div>
          <div className="text-2xl font-black text-[#D81B60]">{metrics.total}</div>
          <p className="text-[11px] text-black font-normal mt-0.5">Full operation history</p>
        </div>
      </div>

      {/* 3. Filter Bar */}
      <div className="bg-white border border-[#FCE4EC] rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#D81B60]" />
            <input
              type="text"
              placeholder="Search by employee name, operation type, record title, or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2 text-xs text-black font-medium bg-white border border-[#FCE4EC] rounded-xl focus:outline-none focus:border-[#D81B60] focus:ring-2 focus:ring-[#D81B60]/15 placeholder:text-gray-400 transition-all"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-black flex items-center gap-1 shrink-0">
              <Filter size={13} className="text-[#D81B60]" /> Module:
            </span>
            <select
              value={filterModule}
              onChange={(e) => setFilterModule(e.target.value)}
              className="text-xs font-bold text-black bg-white border border-[#FCE4EC] rounded-xl px-3 py-2 outline-none focus:border-[#D81B60] cursor-pointer"
            >
              <option value="all">All Modules</option>
              <option value="products">Products</option>
              <option value="categories">Categories</option>
              <option value="brands">Brands</option>
              <option value="orders">Orders</option>
              <option value="attributes">Attributes</option>
            </select>
          </div>
        </div>

        {/* Status Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-[#FCE4EC]/60">
          {[
            { id: 'pending', label: 'Pending Approval', count: metrics.pending },
            { id: 'approved', label: 'Approved', count: metrics.approved },
            { id: 'rejected', label: 'Rejected', count: metrics.rejected },
            { id: 'all', label: 'All Operations', count: metrics.total }
          ].map((tab) => {
            const isActive = filterStatus === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterStatus(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#D81B60] text-white shadow-xs'
                    : 'bg-white text-black border border-[#FCE4EC] hover:bg-[#FFF5F8] hover:border-[#D81B60]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    isActive ? 'bg-white/25 text-white' : 'bg-white text-[#D81B60]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Operations Feed */}
      <div className="bg-white border border-[#FCE4EC] rounded-2xl shadow-sm overflow-hidden">
        {filteredOperations.length === 0 ? (
          <div className="py-20 text-center flex flex-col items-center justify-center p-6">
            <div className="w-16 h-16 rounded-full bg-white border border-[#FCE4EC] flex items-center justify-center text-[#D81B60] mb-3">
              <ShieldCheck size={28} />
            </div>
            <h3 className="text-base font-bold text-black mb-1">
              {filterStatus === 'pending' ? 'No Operations Pending Approval' : 'No Operations Found'}
            </h3>
            <p className="text-xs text-black font-normal max-w-sm">
              {filterStatus === 'pending'
                ? 'All employee product additions, price updates, and category edits have been reviewed and approved.'
                : 'Try adjusting your search query or module filters.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#FCE4EC]/70">
            {filteredOperations.map((op) => {
              const isExpanded = expandedOpId === op.id;
              const isPending = op.status === 'pending';
              const isApproved = op.status === 'approved';
              const isRejected = op.status === 'rejected';

              return (
                <div key={op.id} className="p-4 hover:bg-[#FFF5F8]/30 transition-colors">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    {/* Operation Info */}
                    <div className="flex items-start gap-3 flex-1">
                      <div className="w-9 h-9 rounded-xl bg-white border border-[#FCE4EC] flex items-center justify-center text-[#D81B60] shrink-0 font-bold">
                        <User size={16} />
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-black text-sm">{op.employee_name || 'Staff Member'}</span>
                          <span className="text-[11px] font-mono text-gray-500">({op.employee_id})</span>
                          {getModuleBadge(op.module)}
                          {getOperationTypeBadge(op.operation_type)}
                        </div>

                        <div className="text-xs text-black font-medium flex items-center gap-2">
                          <span className="text-gray-500">Record:</span>
                          <span className="font-bold text-black">{op.record_title || op.entity_id || 'N/A'}</span>
                          <span className="text-gray-400">•</span>
                          <span className="text-gray-500 flex items-center gap-1 font-mono">
                            <Clock size={11} /> {formatDateTime(op.created_at)}
                          </span>
                        </div>

                        {op.status === 'rejected' && op.rejection_reason && (
                          <div className="text-xs font-medium text-rose-700 bg-rose-50 px-2 py-1 rounded-md border border-rose-200">
                            Reason: {op.rejection_reason}
                          </div>
                        )}
                        {op.status === 'approved' && op.approved_at && (
                          <div className="text-[11px] font-medium text-emerald-700">
                            Approved by {op.approved_by || 'Admin'} at {formatDateTime(op.approved_at)}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Status & Actions */}
                    <div className="flex items-center gap-2 shrink-0 self-end lg:self-center flex-wrap">
                      {(op.module || '').toLowerCase() === 'products' && op.new_data && (
                        <button
                          type="button"
                          onClick={() => handleDownloadVerificationExcel([op], `verify_${(op.employee_name || 'staff').replace(/[^a-zA-Z0-9]/g, '_')}`)}
                          className="px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1 cursor-pointer transition-all"
                          title="Download Excel sheet for physical verification"
                        >
                          <Download size={12} />
                          <span>Excel</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpandedOpId(isExpanded ? null : op.id)}
                        className="px-3 py-1.5 rounded-xl border border-[#FCE4EC] hover:border-[#D81B60] text-xs font-bold text-black bg-white flex items-center gap-1 cursor-pointer transition-all"
                      >
                        <Eye size={12} className="text-[#D81B60]" />
                        <span>{isExpanded ? 'Hide Details' : 'Verify Catalog'}</span>
                        {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                      </button>

                      {isPending ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleApprove(op)}
                            disabled={isProcessingId === op.id}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1 cursor-pointer active:scale-95 disabled:opacity-50"
                          >
                            <Check size={13} />
                            <span>{isProcessingId === op.id ? 'Applying...' : 'Approve'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectionModalOp(op)}
                            disabled={isProcessingId === op.id}
                            className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1 cursor-pointer active:scale-95 disabled:opacity-50"
                          >
                            <X size={13} />
                            <span>Reject</span>
                          </button>
                        </>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black border ${
                            isApproved
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {isApproved ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                          <span>{isApproved ? 'Approved' : 'Rejected'}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Expanded Diff & Product Catalog Verification Table */}
                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-[#FCE4EC]/60 animate-fade-in space-y-3">
                      {(op.module || '').toLowerCase() === 'products' && extractProductVerificationList(op).length > 0 && (
                        <div className="rounded-xl border border-[#FCE4EC] overflow-hidden bg-white">
                          <div className="px-3 py-2 bg-[#FFF5F8] border-b border-[#FCE4EC] flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#9E2D5B] flex items-center gap-1.5">
                              <Package size={13} />
                              <span>Submitted Product Catalog ({extractProductVerificationList(op).length} item{extractProductVerificationList(op).length === 1 ? '' : 's'})</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDownloadVerificationExcel([op], `verify_${op.id}`)}
                              className="text-[11px] font-bold text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <FileSpreadsheet size={12} />
                              <span>Download Excel for Physical Check</span>
                            </button>
                          </div>
                          <div className="overflow-x-auto max-h-96">
                            <table className="w-full text-left text-[11px]">
                              <thead className="bg-gray-50 text-gray-600 uppercase font-black text-[10px] border-b border-gray-100 sticky top-0">
                                <tr>
                                  <th className="px-2.5 py-2.5 text-center w-10">#</th>
                                  <th className="px-2.5 py-2.5 text-center w-14">Image</th>
                                  <th className="px-3 py-2.5 min-w-[230px]">Product &amp; Details</th>
                                  <th className="px-2.5 py-2.5 text-center">Barcode</th>
                                  <th className="px-2.5 py-2.5 text-center">Brand</th>
                                  <th className="px-2.5 py-2.5 text-right">MRP (₹)</th>
                                  <th className="px-2.5 py-2.5 text-right">General (₹)</th>
                                  <th className="px-2.5 py-2.5 text-right text-[#D81B60]">Salon (₹)</th>
                                  <th className="px-2.5 py-2.5 text-right text-purple-700">Artist (₹)</th>
                                  <th className="px-2.5 py-2.5 text-right text-indigo-700">Beautician (₹)</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100">
                                {extractProductVerificationList(op).map((item, idx) => {
                                  const thumbUrl = resolveProductImage(item);
                                  const galleryUrls = collectProductImages(item);
                                  const shadesCount = Array.isArray(item.shades) ? item.shades.length : 0;
                                  return (
                                  <tr key={`${op.id}_item_${idx}`} className="hover:bg-[#FFF8FA]">
                                    <td className="px-2.5 py-2.5 text-center font-mono text-gray-500 align-middle">{idx + 1}</td>
                                    <td className="px-2.5 py-2.5 text-center align-middle">
                                      {thumbUrl ? (
                                        <button
                                          type="button"
                                          onClick={() => setPreviewImageModal({
                                            url: thumbUrl,
                                            title: item.name || op.record_title || 'Product Image',
                                            gallery: galleryUrls
                                          })}
                                          className="relative group/thumb inline-flex cursor-pointer"
                                          title="Click to view uploaded product images"
                                        >
                                          <img
                                            src={thumbUrl}
                                            alt={item.name || 'Product'}
                                            className="w-10 h-10 rounded-lg object-cover border border-pink-200 shadow-2xs group-hover/thumb:ring-2 group-hover/thumb:ring-[#D81B60]"
                                          />
                                          {galleryUrls.length > 1 && (
                                            <span className="absolute -bottom-1 -right-1 bg-[#D81B60] text-white text-[9px] font-black px-1 rounded-full">
                                              +{galleryUrls.length - 1}
                                            </span>
                                          )}
                                        </button>
                                      ) : (
                                        <div className="w-10 h-10 rounded-lg bg-gray-100 border border-gray-200 flex items-center justify-center text-[9px] text-gray-400 mx-auto">
                                          No Img
                                        </div>
                                      )}
                                    </td>
                                    <td className="px-3 py-2.5 align-middle">
                                      <div className="font-bold text-black leading-snug">{item.name || op.record_title || 'Unnamed'}</div>
                                      <div className="flex flex-wrap items-center gap-1 mt-1">
                                        {item.category && (
                                          <span className="px-1.5 py-0.5 rounded bg-pink-50 text-[#D81B60] border border-pink-100 text-[9px] font-bold">
                                            {item.category}
                                          </span>
                                        )}
                                        {item.subcategory && (
                                          <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 text-[9px] font-semibold">
                                            {item.subcategory}
                                          </span>
                                        )}
                                        {(item.sku || item.parentSku) && (
                                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[9px]">
                                            {item.sku || item.parentSku}
                                          </span>
                                        )}
                                        {item.size && (
                                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-100 text-[9px] font-bold">
                                            {item.size}
                                          </span>
                                        )}
                                        {shadesCount > 0 && (
                                          <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-100 text-[9px] font-bold">
                                            {shadesCount} {shadesCount === 1 ? 'Shade' : 'Shades'}
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="px-2.5 py-2.5 text-center font-mono text-[10px] text-gray-700 align-middle">
                                      {item.barcode || '—'}
                                    </td>
                                    <td className="px-2.5 py-2.5 text-center font-bold text-gray-800 align-middle">
                                      {item.brandName || item.brand_name || item.brand || '—'}
                                    </td>
                                    <td className="px-2.5 py-2.5 text-right font-bold text-black tabular-nums align-middle">
                                      ₹{Number(item.mrp || 0)}
                                    </td>
                                    <td className="px-2.5 py-2.5 text-right font-bold text-emerald-700 tabular-nums align-middle">
                                      ₹{Number(item.generalPrice ?? item.general_price ?? item.mrp ?? 0)}
                                    </td>
                                    <td className="px-2.5 py-2.5 text-right font-bold text-[#D81B60] tabular-nums align-middle">
                                      ₹{Number(item.salonPrice ?? item.salon_price ?? item.mrp ?? 0)}
                                    </td>
                                    <td className="px-2.5 py-2.5 text-right font-bold text-purple-700 tabular-nums align-middle">
                                      ₹{Number(item.artistPrice ?? item.artist_price ?? item.mrp ?? 0)}
                                    </td>
                                    <td className="px-2.5 py-2.5 text-right font-bold text-indigo-700 tabular-nums align-middle">
                                      ₹{Number(item.beauticianPrice ?? item.beautician_price ?? item.mrp ?? 0)}
                                    </td>
                                  </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Rejection Modal */}
      {rejectionModalOp && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end">
 <div className="bg-white h-full overflow-y-auto rounded-none p-6 max-w-md w-full border-l border-pink-100 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                  <AlertCircle size={18} />
                </div>
                <h3 className="text-base font-bold text-black">Reject Operation</h3>
              </div>
              <button
                type="button"
                onClick={() => setRejectionModalOp(null)}
                className="w-7 h-7 rounded-lg hover:bg-gray-100 text-gray-500 flex items-center justify-center text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-gray-600 font-medium">
              You are rejecting the <strong>{rejectionModalOp.operation_type}</strong> operation on{' '}
              <strong>{rejectionModalOp.record_title || rejectionModalOp.entity_id}</strong> submitted by{' '}
              <strong>{rejectionModalOp.employee_name}</strong>.
            </p>

            <div>
              <label className="block text-xs font-bold text-black mb-1">
                Rejection Reason (Optional):
              </label>
              <textarea
                rows={3}
                placeholder="e.g. Price too low, Incorrect brand specification, Duplicate SKU..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                className="w-full text-xs p-3 border border-[#FCE4EC] rounded-xl focus:border-[#D81B60] focus:outline-none placeholder:text-gray-400"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectionModalOp(null)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-black hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRejectConfirm}
                disabled={isProcessingId === rejectionModalOp.id}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all shadow-xs"
              >
                {isProcessingId === rejectionModalOp.id ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Image Lightbox Modal for Verifying Employee-Uploaded Images */}
      {previewImageModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex justify-end"
          onClick={() => setPreviewImageModal(null)}
        >
          <div
 className="bg-white h-full overflow-y-auto rounded-none p-5 sm:max-w-lg w-full border-l border-pink-100 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="font-bold text-sm text-black truncate pr-4">{previewImageModal.title}</div>
              <button
                type="button"
                onClick={() => setPreviewImageModal(null)}
                className="px-3 py-1 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-bold text-gray-700 cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="w-full max-h-[60vh] bg-gray-50 rounded-2xl border border-gray-100 flex items-center justify-center overflow-hidden p-3">
              <img
                src={previewImageModal.url}
                alt={previewImageModal.title}
                className="max-h-[55vh] w-auto object-contain rounded-xl"
              />
            </div>
            {Array.isArray(previewImageModal.gallery) && previewImageModal.gallery.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {previewImageModal.gallery.map((gUrl, gIdx) => (
                  <button
                    key={gIdx}
                    type="button"
                    onClick={() => setPreviewImageModal(prev => ({ ...prev, url: gUrl }))}
                    className={`w-14 h-14 rounded-xl border-2 overflow-hidden shrink-0 cursor-pointer ${
                      previewImageModal.url === gUrl ? 'border-[#D81B60] ring-2 ring-pink-200' : 'border-gray-200'
                    }`}
                  >
                    <img src={gUrl} alt={`Preview ${gIdx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
