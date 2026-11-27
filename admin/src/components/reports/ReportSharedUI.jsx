import React, { useState, useEffect } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  ChevronRight,
  ChevronLeft,
  Calendar,
  X,
  Phone,
  MessageCircle,
  Clock,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import {
  REPORT_DATE_PRESETS,
  FOLLOWUP_STATUSES,
  CONTACT_METHODS,
  fetchFollowupHistory,
  saveFollowupRecord,
  buildTelHref,
  buildWhatsAppHref,
  toISTDateString
} from '../../services/reportsService';
import {
  exportReportToExcel,
  exportReportToCSV,
  exportReportToPDF
} from '../../services/reportExportService';

export function formatCurrency(val) {
  const num = Number(val) || 0;
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function formatDateShort(dateVal) {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return String(dateVal);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function ReportHeader({
  title,
  description,
  breadcrumbs = [],
  datePreset,
  onDatePresetChange,
  customStart,
  onCustomStartChange,
  customEnd,
  onCustomEndChange,
  onExport,
  canExport = true
}) {
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFeedback, setExportFeedback] = useState(null);

  const handleTriggerExport = (format) => {
    setExportOpen(false);
    if (!onExport) return;
    const res = onExport(format);
    if (res && res.message) {
      setExportFeedback({ ok: res.success, text: res.message });
    } else if (res && res.success) {
      setExportFeedback({ ok: true, text: `Exported ${res.count} rows to ${format.toUpperCase()}` });
    }
    setTimeout(() => setExportFeedback(null), 4000);
  };

  return (
    <div className="bg-white rounded-2xl border border-pink-100/90 p-4 sm:p-5 shadow-2xs space-y-3">
      {breadcrumbs.length > 0 && (
        <nav className="flex items-center gap-1.5 text-xs text-gray-500 flex-wrap">
          {breadcrumbs.map((bc, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <ChevronRight size={13} className="text-pink-300" />}
              {bc.onClick ? (
                <button
                  type="button"
                  onClick={bc.onClick}
                  className="hover:text-[#D81B60] font-semibold cursor-pointer transition-colors"
                >
                  {bc.label}
                </button>
              ) : (
                <span className="font-bold text-[#D81B60]">{bc.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
      )}

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-gray-900 tracking-tight">{title}</h2>
          {description && <p className="text-xs text-gray-500 mt-0.5">{description}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-[#FFF5F8] border border-pink-100 rounded-xl px-2.5 py-1.5">
            <Calendar size={14} className="text-[#D81B60] shrink-0" />
            <select
              value={datePreset}
              onChange={(e) => onDatePresetChange(e.target.value)}
              className="bg-transparent text-xs font-bold text-gray-800 outline-none cursor-pointer"
            >
              {REPORT_DATE_PRESETS.map(p => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </div>

          {datePreset === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                value={customStart}
                onChange={(e) => onCustomStartChange(e.target.value)}
                className="border border-pink-100 rounded-lg px-2 py-1.5 text-xs bg-white focus:border-[#D81B60] outline-none"
              />
              <span className="text-gray-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => onCustomEndChange(e.target.value)}
                className="border border-pink-100 rounded-lg px-2 py-1.5 text-xs bg-white focus:border-[#D81B60] outline-none"
              />
            </div>
          )}

          {canExport && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setExportOpen(o => !o)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#D81B60] to-[#E25586] hover:opacity-95 text-white text-xs font-bold shadow-sm cursor-pointer transition-all"
              >
                <Download size={14} /> Export
              </button>
              {exportOpen && (
                <div className="absolute right-0 mt-1.5 w-44 bg-white rounded-xl border border-pink-100 shadow-xl z-30 py-1 text-xs">
                  <button
                    type="button"
                    onClick={() => handleTriggerExport('xlsx')}
                    className="w-full px-3 py-2 text-left hover:bg-pink-50/50 flex items-center gap-2 text-gray-800 font-semibold cursor-pointer"
                  >
                    <FileSpreadsheet size={14} className="text-emerald-600" /> Excel (.xlsx)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTriggerExport('csv')}
                    className="w-full px-3 py-2 text-left hover:bg-pink-50/50 flex items-center gap-2 text-gray-800 font-semibold cursor-pointer"
                  >
                    <FileText size={14} className="text-sky-600" /> CSV (.csv)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTriggerExport('pdf')}
                    className="w-full px-3 py-2 text-left hover:bg-pink-50/50 flex items-center gap-2 text-gray-800 font-semibold cursor-pointer"
                  >
                    <Printer size={14} className="text-[#D81B60]" /> PDF Report
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {exportFeedback && (
        <div className={`px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2 ${
          exportFeedback.ok ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
        }`}>
          {exportFeedback.ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
          {exportFeedback.text}
        </div>
      )}
    </div>
  );
}

export function runUnifiedExport(format, config) {
  if (format === 'xlsx') return exportReportToExcel(config);
  if (format === 'csv') return exportReportToCSV(config);
  if (format === 'pdf') return exportReportToPDF(config);
  return { success: false, message: 'Unsupported export format' };
}

export function ReportPagination({ page, totalPages, totalItems, pageSize, onPageChange }) {
  if (totalItems === 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalItems);
  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-4 py-3 border-t border-pink-100/80 text-xs text-gray-600 bg-[#FFF5F8]/40">
      <span>Showing <strong className="text-gray-900">{start}–{end}</strong> of <strong className="text-[#D81B60]">{totalItems}</strong></span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="px-2.5 py-1 rounded-lg border border-pink-100 bg-white disabled:opacity-40 hover:bg-pink-50/60 hover:text-[#D81B60] cursor-pointer flex items-center gap-1 font-semibold"
        >
          <ChevronLeft size={13} /> Prev
        </button>
        <span className="px-2 font-bold text-gray-800">Page {page} / {totalPages}</span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="px-2.5 py-1 rounded-lg border border-pink-100 bg-white disabled:opacity-40 hover:bg-pink-50/60 hover:text-[#D81B60] cursor-pointer flex items-center gap-1 font-semibold"
        >
          Next <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
}

export function FollowupModal({
  isOpen,
  onClose,
  record,
  employees = [],
  currentAuthUser,
  allowPhone = true,
  onSaved
}) {
  const [status, setStatus] = useState('Contacted');
  const [contactMethod, setContactMethod] = useState('Phone Call');
  const [employeeId, setEmployeeId] = useState('');
  const [nextFollowupDate, setNextFollowupDate] = useState('');
  const [notes, setNotes] = useState('');
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !record) return;
    setStatus(record.followupStatus || 'Not Contacted');
    setEmployeeId(record.assignedEmployeeId || '');
    setNextFollowupDate(record.followupDueDate || toISTDateString(new Date(Date.now() + 30 * 86400000)));
    setNotes('');
    setLoadingHistory(true);
    fetchFollowupHistory(record.customerId, record.productId)
      .then(list => setHistory(list))
      .finally(() => setLoadingHistory(false));
  }, [isOpen, record]);

  if (!isOpen || !record) return null;

  const selectedEmp = employees.find(e => String(e.id || e.employeeCode) === String(employeeId));
  const telHref = allowPhone ? buildTelHref(record.phone) : null;
  const waHref = allowPhone ? buildWhatsAppHref(record.phone, `Hi ${record.customerName}, checking in from Salbeau Cosmetics regarding ${record.productName}.`) : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await saveFollowupRecord({
        customerId: record.customerId,
        customerName: record.customerName,
        customerPhone: record.phone,
        productId: record.productId,
        productName: record.productName,
        employeeId: employeeId || null,
        employeeName: selectedEmp ? (selectedEmp.fullName || selectedEmp.name) : (currentAuthUser?.name || 'Admin'),
        followupDate: record.followupDueDate,
        contactMethod,
        status,
        notes,
        nextFollowupDate,
        createdBy: currentAuthUser?.name || currentAuthUser?.email || 'Admin'
      });
      setHistory(prev => [res.historyEntry, ...prev]);
      setNotes('');
      if (onSaved) onSaved(res);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-pink-100/90 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-pink-100 bg-[#FFF5F8]/60">
          <div>
            <h3 className="text-base font-extrabold text-gray-900">Customer Follow-up &amp; History</h3>
            <p className="text-xs text-gray-500">
              {record.customerName} • <span className="font-bold text-[#D81B60]">{record.productName}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {telHref && (
              <a href={telHref} className="p-2 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100" title="Call Customer">
                <Phone size={15} />
              </a>
            )}
            {waHref && (
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="p-2 rounded-lg bg-green-50 text-green-700 hover:bg-green-100" title="WhatsApp Customer">
                <MessageCircle size={15} />
              </a>
            )}
            <button type="button" onClick={onClose} className="p-2 rounded-full bg-gray-100 hover:bg-pink-100 text-gray-500 hover:text-[#D81B60] cursor-pointer">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          <form onSubmit={handleSubmit} className="bg-[#FFF5F8]/50 rounded-2xl p-4 border border-pink-100 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Follow-up Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-2.5 py-2 bg-white"
                >
                  {FOLLOWUP_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Contact Method</label>
                <select
                  value={contactMethod}
                  onChange={(e) => setContactMethod(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-2.5 py-2 bg-white"
                >
                  {CONTACT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Assigned Employee</label>
                <select
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-2.5 py-2 bg-white"
                >
                  <option value="">Unassigned / Admin</option>
                  {employees.map(emp => (
                    <option key={emp.id || emp.employeeCode} value={emp.id || emp.employeeCode}>
                      {emp.fullName || emp.name} ({emp.designation || emp.role || 'Staff'})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Next Follow-up Date</label>
                <input
                  type="date"
                  value={nextFollowupDate}
                  onChange={(e) => setNextFollowupDate(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-2.5 py-2 bg-white"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-semibold text-gray-700 mb-1">Call Notes (appended to history)</label>
              <textarea
                rows={2}
                required
                placeholder="e.g., Customer said product is still available, asked to call next week..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 bg-white"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D81B60] to-[#E25586] hover:opacity-95 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Follow-up Log'}
              </button>
            </div>
          </form>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-1.5">
              <Clock size={13} /> Follow-up History ({history.length})
            </h4>
            {loadingHistory ? (
              <div className="text-xs text-gray-400 py-4">Loading contact history...</div>
            ) : history.length === 0 ? (
              <div className="text-xs text-gray-400 py-4 border border-dashed border-gray-200 rounded-xl text-center">
                No previous follow-up calls logged for this customer &amp; product.
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {history.map((h) => (
                  <div key={h.id} className="p-3 rounded-xl border border-gray-100 bg-white text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-gray-900">
                        {formatDateShort(h.contact_date)} — {h.status}
                      </span>
                      <span className="text-[11px] text-gray-500">
                        {h.contact_method} • {h.employee_name || h.created_by}
                      </span>
                    </div>
                    {h.notes && <p className="text-gray-700">{h.notes}</p>}
                    {h.next_followup_date && (
                      <div className="text-[11px] text-gray-500">Next follow-up: {formatDateShort(h.next_followup_date)}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
