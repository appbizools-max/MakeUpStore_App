import React, { useState, useEffect, useMemo } from 'react';
import {
  FileSpreadsheet,
  Download,
  Eye,
  AlertCircle,
  CheckCircle2,
  Package,
  Search,
  RefreshCw,
  X,
  Clock,
  User,
  ListChecks,
  Loader2,
  Trash2
} from 'lucide-react';
import { supabase, supabaseAdmin } from '../../config/supabase';
import {
  fetchExcelUploadHistory,
  downloadOriginalExcelFile,
  parseOriginalExcelWorkbook,
  deleteExcelUploadHistoryEntry,
  deleteMultipleExcelUploadHistoryEntries,
  clearAllExcelUploadHistory
} from '../../services/excelUploadHistoryService';

export default function ExcelUploadHistoryPage({ onNavigateToProducts }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [actionError, setActionError] = useState('');

  // Modal states
  const [excelPreviewModal, setExcelPreviewModal] = useState(null); // { record, sheets, activeSheetIdx }
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [detailsModalRecord, setDetailsModalRecord] = useState(null);
  const [errorsModalRecord, setErrorsModalRecord] = useState(null);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState(null); // { mode: 'single' | 'selected' | 'all', record?: object, ids?: string[] }
  const [isDeletingHistory, setIsDeletingHistory] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());

  const loadHistory = async () => {
    setLoading(true);
    setActionError('');
    try {
      const list = await fetchExcelUploadHistory(supabaseAdmin || supabase);
      setHistory(list);
    } catch (err) {
      setActionError(err?.message || 'Failed to load Excel upload history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const filteredHistory = useMemo(() => {
    if (!searchTerm.trim()) return history;
    const q = searchTerm.toLowerCase().trim();
    return history.filter(item =>
      String(item.file_name || '').toLowerCase().includes(q) ||
      String(item.brand_name || '').toLowerCase().includes(q) ||
      String(item.uploaded_by_name || '').toLowerCase().includes(q)
    );
  }, [history, searchTerm]);

  const handleViewExcel = async (record) => {
    setActionError('');
    setLoadingPreview(true);
    try {
      const { sheets } = await parseOriginalExcelWorkbook(record, supabaseAdmin || supabase);
      setExcelPreviewModal({ record, sheets, activeSheetIdx: 0 });
    } catch (err) {
      setActionError(err?.message || 'Unable to open original Excel file.');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleDownloadExcel = async (record) => {
    setActionError('');
    try {
      await downloadOriginalExcelFile(record, supabaseAdmin || supabase);
    } catch (err) {
      setActionError(err?.message || 'Unable to download original Excel file.');
    }
  };

  const handleConfirmDeleteHistory = async () => {
    if (!deleteConfirmTarget) return;
    setIsDeletingHistory(true);
    setActionError('');
    try {
      const client = supabaseAdmin || supabase;
      if (deleteConfirmTarget.mode === 'all') {
        await clearAllExcelUploadHistory(client);
        setHistory([]);
        setSelectedIds(new Set());
      } else if (deleteConfirmTarget.mode === 'selected' && Array.isArray(deleteConfirmTarget.ids)) {
        const idsToDelete = deleteConfirmTarget.ids;
        await deleteMultipleExcelUploadHistoryEntries(idsToDelete, client);
        const delSet = new Set(idsToDelete);
        setHistory((prev) => prev.filter((item) => !delSet.has(item.id)));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          idsToDelete.forEach((id) => next.delete(id));
          return next;
        });
      } else if (deleteConfirmTarget.record?.id) {
        const targetId = deleteConfirmTarget.record.id;
        await deleteExcelUploadHistoryEntry(targetId, client);
        setHistory((prev) => prev.filter((item) => item.id !== targetId));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(targetId);
          return next;
        });
      }
      setDeleteConfirmTarget(null);
    } catch (err) {
      setActionError(err?.message || 'Failed to delete Excel upload history.');
    } finally {
      setIsDeletingHistory(false);
    }
  };

  const getStatusBadge = (status) => {
    const s = String(status || 'completed').toLowerCase();
    if (s === 'completed') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (s === 'partial') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-rose-50 text-rose-700 border-rose-200';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-pink-100 p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FFF0F5] border border-pink-100 text-[#D81B60] flex items-center justify-center shrink-0">
            <FileSpreadsheet size={22} />
          </div>
          <div>
            <h1 className="text-lg font-black text-gray-900">Excel Upload History</h1>
            <p className="text-xs text-gray-500">
              View, download, and audit original uploaded Excel product sheets, import counts, and row errors.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder=""
              className="pl-8 pr-3 py-2 text-xs font-semibold rounded-xl border border-pink-100 bg-white outline-none focus:border-[#D81B60] w-56"
            />
          </div>
          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={() => setDeleteConfirmTarget({ mode: 'selected', ids: Array.from(selectedIds) })}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-2xs"
              title="Delete selected upload history logs to save storage (imported products are kept)"
            >
              <Trash2 size={14} />
              <span>Delete Selected ({selectedIds.size})</span>
            </button>
          )}
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setDeleteConfirmTarget({ mode: 'all' })}
              className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 flex items-center gap-1.5 cursor-pointer"
              title="Delete all upload history logs to save storage (imported products are kept)"
            >
              <Trash2 size={14} />
              <span>Clear History</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadHistory}
            className="px-3.5 py-2 rounded-xl border border-pink-200 bg-white hover:bg-[#FFF5F8] text-xs font-bold text-[#D81B60] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle size={15} className="text-rose-600 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button type="button" onClick={() => setActionError('')} className="text-rose-600 hover:text-rose-800 cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {/* History Table */}
      <div className="bg-white rounded-2xl border border-pink-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1050px]">
            <thead>
              <tr className="bg-[#FFF0F5] border-b border-[#FADCE8] text-[#30212B] text-[11px] uppercase font-black tracking-wider">
                <th className="py-3.5 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={filteredHistory.length > 0 && filteredHistory.every((r) => selectedIds.has(r.id))}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIds(new Set(filteredHistory.map((r) => r.id)));
                      } else {
                        setSelectedIds(new Set());
                      }
                    }}
                    className="w-3.5 h-3.5 accent-[#D81B60] rounded cursor-pointer"
                    title="Select all visible history rows"
                  />
                </th>
                <th className="py-3.5 px-4">Excel File Name</th>
                <th className="py-3.5 px-4">Brand</th>
                <th className="py-3.5 px-4">Upload Date &amp; Time</th>
                <th className="py-3.5 px-4 text-center">Total</th>
                <th className="py-3.5 px-4 text-center">Imported</th>
                <th className="py-3.5 px-4 text-center">Failed</th>
                <th className="py-3.5 px-4 text-center">Duplicates</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Uploaded By</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pink-100/60 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-gray-500 font-semibold">
                    <Loader2 size={20} className="animate-spin inline mr-2 text-[#D81B60]" />
                    Loading Excel upload history...
                  </td>
                </tr>
              ) : filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-14 text-center text-gray-400">
                    <FileSpreadsheet size={34} className="mx-auto mb-2 text-[#D81B60] opacity-40" />
                    <p className="font-bold text-sm text-gray-700">No Excel upload history recorded yet</p>
                    <p className="text-xs text-gray-400 mt-1">
                      Upload and submit a product sheet in Bulk Product Entry to store the original Excel file and history here.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredHistory.map((rec) => {
                  const hasOriginalFile = Boolean(rec.file_url || rec.storage_path || rec.file_base64);
                  const isSelected = selectedIds.has(rec.id);
                  return (
                    <tr key={rec.id} className={`transition-colors ${isSelected ? 'bg-pink-50/70' : 'hover:bg-[#FFF9FB]'}`}>
                      <td className="py-3.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => {
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(rec.id);
                              else next.delete(rec.id);
                              return next;
                            });
                          }}
                          className="w-3.5 h-3.5 accent-[#D81B60] rounded cursor-pointer"
                        />
                      </td>
                      <td className="py-3.5 px-4 font-bold text-gray-900">
                        <div className="flex items-center gap-2">
                          <FileSpreadsheet size={16} className="text-emerald-600 shrink-0" />
                          <span className="truncate max-w-[210px]" title={rec.file_name}>{rec.file_name}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-gray-700">{rec.brand_name || '—'}</td>
                      <td className="py-3.5 px-4 text-gray-600 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <Clock size={12} className="text-gray-400" />
                          <span>{rec.created_at ? new Date(rec.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center font-black text-gray-900">{rec.total_products ?? 0}</td>
                      <td className="py-3.5 px-4 text-center font-black text-emerald-700">{rec.imported_count ?? 0}</td>
                      <td className="py-3.5 px-4 text-center font-black text-rose-600">{rec.failed_count ?? 0}</td>
                      <td className="py-3.5 px-4 text-center font-bold text-amber-700">{rec.duplicate_count ?? 0}</td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${getStatusBadge(rec.upload_status)}`}>
                          {rec.upload_status || 'completed'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-gray-700">
                        <div className="flex items-center gap-1">
                          <User size={12} className="text-gray-400" />
                          <span>{rec.uploaded_by_name || 'Admin'}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={!hasOriginalFile || loadingPreview}
                            onClick={() => handleViewExcel(rec)}
                            className="px-2.5 py-1 rounded-lg bg-[#FFF0F5] hover:bg-[#D81B60] text-[#D81B60] hover:text-white border border-pink-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 transition-colors"
                            title="View Original Excel"
                          >
                            <Eye size={12} /> View Excel
                          </button>
                          <button
                            type="button"
                            disabled={!hasOriginalFile}
                            onClick={() => handleDownloadExcel(rec)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 transition-colors"
                            title="Download Original Excel"
                          >
                            <Download size={12} /> Download
                          </button>
                          <button
                            type="button"
                            onClick={() => setDetailsModalRecord(rec)}
                            className="px-2.5 py-1 rounded-lg bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            title="View Import Details"
                          >
                            <ListChecks size={12} /> Details
                          </button>
                          <button
                            type="button"
                            onClick={() => setErrorsModalRecord(rec)}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            title="View Row Errors"
                          >
                            <AlertCircle size={12} /> Errors ({(rec.error_rows || []).length})
                          </button>
                          {onNavigateToProducts && (
                            <button
                              type="button"
                              onClick={() => onNavigateToProducts(rec)}
                              className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              title="View Imported Products"
                            >
                              <Package size={12} /> Products
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmTarget({ mode: 'single', record: rec })}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            title="Delete history log to free storage (keeps imported products)"
                          >
                            <Trash2 size={12} /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal 1: View Original Excel Workbook */}
      {deleteConfirmTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl border border-pink-100 shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-pink-100 bg-[#FFF5F8] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
                  <Trash2 size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-900">
                    {deleteConfirmTarget.mode === 'all'
                      ? 'Clear All Excel Upload History?'
                      : deleteConfirmTarget.mode === 'selected'
                        ? `Delete ${deleteConfirmTarget.ids?.length || 0} Selected History Logs?`
                        : 'Delete Upload History Log?'}
                  </h3>
                  <p className="text-[11px] text-gray-500">Storage cleanup — imported products stay safe</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isDeletingHistory && setDeleteConfirmTarget(null)}
                className="w-8 h-8 rounded-full hover:bg-pink-100 text-gray-500 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-gray-700">
              <p>
                {deleteConfirmTarget.mode === 'all'
                  ? 'This will remove all Excel upload history records and stored Excel file copies to free database storage.'
                  : deleteConfirmTarget.mode === 'selected'
                    ? `This will remove ${deleteConfirmTarget.ids?.length || 0} selected Excel upload history log(s) and stored file copies to free database storage.`
                    : `This will remove the upload log for "${deleteConfirmTarget.record?.file_name || 'this file'}" to free database storage.`}
              </p>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                Your imported products and catalog data will NOT be deleted.
              </div>
            </div>
            <div className="px-5 py-4 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isDeletingHistory}
                onClick={() => setDeleteConfirmTarget(null)}
                className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingHistory}
                onClick={handleConfirmDeleteHistory}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeletingHistory ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                <span>{isDeletingHistory ? 'Deleting...' : 'Delete History Only'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {excelPreviewModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end">
 <div className="bg-white w-full sm:max-w-md h-full flex flex-col shadow-2xl border-l border-pink-100 overflow-hidden">
            <div className="p-5 border-b border-pink-100 flex items-center justify-between bg-[#FFF5F8]">
              <div>
                <h3 className="text-sm font-black text-gray-900">
                  Original Excel Preview — {excelPreviewModal.record.file_name}
                </h3>
                <p className="text-[11px] text-gray-500">
                  Showing exact stored workbook data ({excelPreviewModal.sheets.length} sheet{excelPreviewModal.sheets.length > 1 ? 's' : ''})
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadExcel(excelPreviewModal.record)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download size={13} /> Download Original
                </button>
                <button
                  type="button"
                  onClick={() => setExcelPreviewModal(null)}
                  className="w-8 h-8 rounded-full hover:bg-pink-100 text-gray-500 flex items-center justify-center cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {excelPreviewModal.sheets.length > 1 && (
              <div className="px-5 py-2 border-b border-gray-100 flex items-center gap-1.5 overflow-x-auto bg-gray-50">
                {excelPreviewModal.sheets.map((sh, idx) => (
                  <button
                    key={sh.sheetName}
                    type="button"
                    onClick={() => setExcelPreviewModal(prev => ({ ...prev, activeSheetIdx: idx }))}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      excelPreviewModal.activeSheetIdx === idx
                        ? 'bg-[#D81B60] text-white'
                        : 'bg-white text-gray-600 border border-gray-200'
                    }`}
                  >
                    {sh.sheetName}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-auto p-4">
              {(() => {
                const activeSheet = excelPreviewModal.sheets[excelPreviewModal.activeSheetIdx] || { rows: [] };
                const headerRow = activeSheet.rows[0] || [];
                const dataRows = activeSheet.rows.slice(1, 201);
                return (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-gray-100 border-b border-gray-200 font-bold text-gray-800">
                        {headerRow.map((h, i) => (
                          <th key={i} className="py-2 px-3 border-r border-gray-200 whitespace-nowrap">{String(h || `Col ${i + 1}`)}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {dataRows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-pink-50/30">
                          {headerRow.map((_, cIdx) => (
                            <td key={cIdx} className="py-1.5 px-3 border-r border-gray-100 whitespace-nowrap text-gray-700">
                              {String(row[cIdx] ?? '')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Import Details */}
      {detailsModalRecord && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end">
 <div className="bg-white w-full sm:max-w-lg h-full flex flex-col shadow-2xl border-l border-pink-100 overflow-hidden">
            <div className="p-5 border-b border-pink-100 flex items-center justify-between bg-[#FFF5F8]">
              <div>
                <h3 className="text-sm font-black text-gray-900">Import Details — {detailsModalRecord.file_name}</h3>
                <p className="text-[11px] text-gray-500">
                  Imported: {detailsModalRecord.imported_count} • Failed: {detailsModalRecord.failed_count} • Duplicates: {detailsModalRecord.duplicate_count}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailsModalRecord(null)}
                className="w-8 h-8 rounded-full hover:bg-pink-100 text-gray-500 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4">
              {(detailsModalRecord.import_details || []).length === 0 ? (
                <p className="text-center text-gray-400 text-xs py-8">No per-row import details stored for this batch.</p>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 font-bold text-gray-700">
                      <th className="py-2 px-3">Product Name</th>
                      <th className="py-2 px-3">Brand</th>
                      <th className="py-2 px-3">SKU</th>
                      <th className="py-2 px-3">Volume / Size</th>
                      <th className="py-2 px-3">HEX</th>
                      <th className="py-2 px-3 text-right">MRP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {(detailsModalRecord.import_details || []).map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3 font-semibold text-gray-900">{item.name}</td>
                        <td className="py-2 px-3 text-gray-600">{item.brand || '—'}</td>
                        <td className="py-2 px-3 font-mono text-gray-600">{item.sku || '—'}</td>
                        <td className="py-2 px-3 text-gray-700">{item.size || '—'}</td>
                        <td className="py-2 px-3">
                          {item.hexColor ? (
                            <span className="inline-flex items-center gap-1.5 font-mono">
                              <span className="w-3.5 h-3.5 rounded-full border border-gray-300" style={{ backgroundColor: item.hexColor }} />
                              {item.hexColor}
                            </span>
                          ) : '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-bold">₹{Number(item.mrp || 0).toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Row Errors */}
      {errorsModalRecord && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end">
 <div className="bg-white w-full sm:max-w-lg h-full flex flex-col shadow-2xl border-l border-rose-100 overflow-hidden">
            <div className="p-5 border-b border-rose-100 flex items-center justify-between bg-rose-50/70">
              <div>
                <h3 className="text-sm font-black text-rose-900">Import Errors — {errorsModalRecord.file_name}</h3>
                <p className="text-[11px] text-rose-700">
                  {(errorsModalRecord.error_rows || []).length} failed row(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setErrorsModalRecord(null)}
                className="w-8 h-8 rounded-full hover:bg-rose-100 text-rose-600 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4">
              {(errorsModalRecord.error_rows || []).length === 0 ? (
                <div className="text-center py-8 text-emerald-700 text-xs font-bold flex flex-col items-center gap-2">
                  <CheckCircle2 size={28} />
                  <span>Zero row errors in this upload!</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {(errorsModalRecord.error_rows || []).map((err, idx) => (
                    <div key={idx} className="p-3 rounded-xl border border-rose-100 bg-rose-50/40 text-xs">
                      <div className="font-bold text-gray-900">
                        Row #{err.rowNumber || idx + 1}: {err.name || 'Unnamed'} {err.sku ? `(${err.sku})` : ''}
                      </div>
                      <div className="text-rose-700 font-semibold mt-0.5">{err.reason}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
