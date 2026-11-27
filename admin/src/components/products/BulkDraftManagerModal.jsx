import React, { useState } from 'react';
import { X, FileSpreadsheet, Copy, Trash2, Edit2, Check, Play, Clock } from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  loadDraftSession,
  renameDraftSession,
  duplicateDraftSession,
  deleteDraftSession
} from '../../services/bulkDraftPersistenceService';

export default function BulkDraftManagerModal({
  isOpen,
  onClose,
  drafts = [],
  activeDraftId,
  onResumeDraft,
  onRefreshDrafts
}) {
  const [renamingId, setRenamingId] = useState(null);
  const [renameVal, setRenameVal] = useState('');

  if (!isOpen) return null;

  const handleRenameSubmit = async (id) => {
    await renameDraftSession(id, renameVal);
    setRenamingId(null);
    if (onRefreshDrafts) onRefreshDrafts();
  };

  const handleDuplicate = async (id) => {
    await duplicateDraftSession(id);
    if (onRefreshDrafts) onRefreshDrafts();
  };

  const handleDelete = async (d) => {
    if (!window.confirm(`Delete draft "${d.name}" (${d.row_count} rows)?`)) return;
    await deleteDraftSession(d.id);
    if (onRefreshDrafts) onRefreshDrafts();
  };

  const handleExportDraft = async (d) => {
    const loaded = await loadDraftSession(d.id);
    if (!loaded || !loaded.rows?.length) return;
    const exportRows = loaded.rows.map(r => ({
      PRODUCT_NAME: r.name || '',
      CATEGORY: r.category || '',
      SUBCATEGORY: r.subcategory || '',
      BRAND: r.brand || r.brandName || '',
      MRP: r.mrp || '',
      SELLING_PRICE: r.generalPrice || '',
      SKU: r.sku || '',
      BARCODE: r.barcode || '',
      SHADE_NAME: r.shadeName || '',
      IMAGE: r.image || r.imageUrl || '',
      STATUS: r.draftStatus || r.status || 'draft',
      MISSING_FIELDS: Array.isArray(r.missingFields) ? r.missingFields.join(', ') : ''
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(exportRows);
    XLSX.utils.book_append_sheet(wb, ws, 'Draft_Products');
    XLSX.writeFile(wb, `${(d.name || 'Bulk_Draft').replace(/\s+/g, '_')}.xlsx`);
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-pink-100 shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-pink-100 bg-[#FFF5F8] flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-gray-900">Saved Bulk Product Drafts ({drafts.length})</h3>
            <p className="text-xs text-gray-500">Auto-saved locally (IndexedDB) &amp; synced to server. Resume or export anytime.</p>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-full bg-white border border-pink-100 hover:bg-pink-50 text-gray-600 cursor-pointer">
            <X size={16} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3 text-xs">
          {drafts.length === 0 ? (
            <div className="py-10 text-center text-gray-400 border border-dashed border-pink-200 rounded-2xl">
              No saved draft sessions yet. Start entering products or upload an Excel file — auto-save runs automatically.
            </div>
          ) : drafts.map(d => (
            <div key={d.id} className={`p-4 rounded-2xl border transition-all ${d.id === activeDraftId ? 'border-[#D81B60] bg-[#FFF5F8]/50' : 'border-pink-100 bg-white'}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  {renamingId === d.id ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={renameVal}
                        onChange={(e) => setRenameVal(e.target.value)}
                        className="border border-pink-200 rounded-lg px-2 py-1 text-xs font-bold"
                      />
                      <button type="button" onClick={() => handleRenameSubmit(d.id)} className="p-1 rounded bg-emerald-600 text-white cursor-pointer"><Check size={13} /></button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm text-gray-900">{d.name}</span>
                      {d.id === activeDraftId && (
                        <span className="px-2 py-0.5 rounded-full bg-[#D81B60] text-white text-[10px] font-bold">ACTIVE</span>
                      )}
                      <span className="px-2 py-0.5 rounded-full bg-pink-50 border border-pink-200 text-[#D81B60] text-[10px] font-bold uppercase">{d.status}</span>
                    </div>
                  )}
                  <div className="text-[11px] text-gray-600 flex flex-wrap items-center gap-3">
                    <span><strong>{d.row_count}</strong> Products</span>
                    <span>Ready: <strong className="text-emerald-700">{d.ready_count || 0}</strong></span>
                    <span>Incomplete: <strong className="text-amber-700">{d.incomplete_count || 0}</strong></span>
                    <span className="flex items-center gap-1"><Clock size={11} /> {new Date(d.updated_at).toLocaleString('en-IN')}</span>
                    {d.file_name && <span>File: {d.file_name}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onResumeDraft(d.id)}
                    className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white font-bold cursor-pointer flex items-center gap-1"
                  >
                    <Play size={12} /> Resume
                  </button>
                  <button
                    type="button"
                    onClick={() => { setRenamingId(d.id); setRenameVal(d.name); }}
                    className="p-1.5 rounded-lg border border-pink-100 hover:bg-pink-50 text-gray-700 cursor-pointer"
                    title="Rename"
                  >
                    <Edit2 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicate(d.id)}
                    className="p-1.5 rounded-lg border border-pink-100 hover:bg-pink-50 text-gray-700 cursor-pointer"
                    title="Duplicate"
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportDraft(d)}
                    className="p-1.5 rounded-lg border border-pink-100 hover:bg-pink-50 text-emerald-700 cursor-pointer"
                    title="Export Draft to Excel"
                  >
                    <FileSpreadsheet size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(d)}
                    className="p-1.5 rounded-lg border border-pink-100 hover:bg-rose-50 text-rose-600 cursor-pointer"
                    title="Delete Draft"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
