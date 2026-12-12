import React, { useEffect, useMemo, useState } from 'react';
import {
  RotateCcw,
  Search,
  Trash2,
  Eye,
  ShieldAlert,
  RefreshCw,
  CheckSquare,
  Square,
  X,
  Clock,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import {
  formatISTDateTime,
  formatISTDateOnly,
  computeDaysRemaining,
} from '../../services/recycleBinService';

export default function RestoreDataPage() {
  const {
    recycleBinEntries = [],
    recycleBinLoading = false,
    refreshRecycleBin,
    restoreFromRecycleBin,
    bulkRestoreFromRecycleBin,
    permanentlyDeleteFromRecycleBin,
  } = useAdmin();

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [actorFilter, setActorFilter] = useState('all');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('deleted');
  const [selectedIds, setSelectedIds] = useState([]);
  const [actionBusyId, setActionBusyId] = useState(null);
  const [bannerMsg, setBannerMsg] = useState(null);

  const [detailsEntry, setDetailsEntry] = useState(null);
  const [permDeleteTarget, setPermDeleteTarget] = useState(null);
  const [permConfirmText, setPermConfirmText] = useState('');

  useEffect(() => {
    refreshRecycleBin?.();
  }, [refreshRecycleBin]);

  const uniqueModules = useMemo(() => {
    const set = new Set(recycleBinEntries.map((e) => e.module_name).filter(Boolean));
    return Array.from(set).sort();
  }, [recycleBinEntries]);

  const uniqueActors = useMemo(() => {
    const set = new Set(recycleBinEntries.map((e) => e.deleted_by_name).filter(Boolean));
    return Array.from(set).sort();
  }, [recycleBinEntries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recycleBinEntries.filter((item) => {
      if (statusFilter !== 'all' && item.deletion_status !== statusFilter) return false;
      if (roleFilter !== 'all' && item.deleted_by_role !== roleFilter) return false;
      if (actorFilter !== 'all' && item.deleted_by_name !== actorFilter) return false;
      if (moduleFilter !== 'all' && item.module_name !== moduleFilter) return false;
      if (dateFilter) {
        const istDate = new Date(item.deleted_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        if (istDate !== dateFilter) return false;
      }
      if (q) {
        const hay = `${item.deleted_data_name || ''} ${item.deleted_record_id || ''} ${item.module_name || ''} ${item.deleted_by_name || ''} ${item.deletion_reason || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [recycleBinEntries, searchQuery, roleFilter, actorFilter, moduleFilter, dateFilter, statusFilter]);

  const selectableIds = useMemo(
    () => filteredEntries.filter((e) => e.deletion_status === 'deleted').map((e) => e.id),
    [filteredEntries]
  );

  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selectedIds.includes(id));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(selectableIds);
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleRestore = async (entry) => {
    setActionBusyId(entry.id);
    setBannerMsg(null);
    try {
      await restoreFromRecycleBin(entry.id);
      setSelectedIds((prev) => prev.filter((x) => x !== entry.id));
      setBannerMsg({ type: 'success', text: `Restored "${entry.deleted_data_name}" back to ${entry.module_name}.` });
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message || 'Failed to restore record.' });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleBulkRestore = async () => {
    if (selectedIds.length === 0) return;
    setActionBusyId('bulk');
    setBannerMsg(null);
    try {
      await bulkRestoreFromRecycleBin(selectedIds);
      const count = selectedIds.length;
      setSelectedIds([]);
      setBannerMsg({ type: 'success', text: `Successfully restored ${count} selected record(s).` });
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message || 'Bulk restore failed.' });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!permDeleteTarget) return;
    setActionBusyId(permDeleteTarget.id);
    setBannerMsg(null);
    try {
      await permanentlyDeleteFromRecycleBin(permDeleteTarget.id);
      setBannerMsg({ type: 'success', text: `Permanently deleted "${permDeleteTarget.deleted_data_name}".` });
      setPermDeleteTarget(null);
      setPermConfirmText('');
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message || 'Permanent deletion failed.' });
    } finally {
      setActionBusyId(null);
    }
  };

  const activeDeletedCount = recycleBinEntries.filter((e) => e.deletion_status === 'deleted').length;
  const restoredCount = recycleBinEntries.filter((e) => e.deletion_status === 'restored').length;

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-pink-100 p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-pink-50 border border-pink-200 text-[#D81B60] flex items-center justify-center">
              <RotateCcw size={20} />
            </div>
            <div>
              <h2 className="text-lg font-black text-gray-900 tracking-tight">
                Restore Data / Recycle Bin
              </h2>
              <p className="text-xs text-gray-500 font-medium">
                Centralized 30-day recovery vault for Admin &amp; Employee deletions (IST)
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
            Active Deleted: {activeDeletedCount}
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
            Restored: {restoredCount}
          </div>
          {selectedIds.length > 0 && (
            <button
              type="button"
              disabled={actionBusyId === 'bulk'}
              onClick={handleBulkRestore}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
            >
              <RotateCcw size={14} />
              Restore Selected ({selectedIds.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => refreshRecycleBin?.()}
            className="px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={14} className={recycleBinLoading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {bannerMsg && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between ${
            bannerMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{bannerMsg.text}</span>
          <button type="button" onClick={() => setBannerMsg(null)} className="cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-3xl border border-pink-100 p-4 sm:p-5 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
        <div className="lg:col-span-2 relative">
          <Search size={15} className="text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search data name, ID, actor, reason..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-pink-100 outline-none focus:border-[#D81B60] text-gray-800 font-medium"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-3 py-2.5 rounded-xl border border-pink-100 outline-none focus:border-[#D81B60] bg-white font-semibold text-gray-700"
        >
          <option value="all">All Roles (Admin / Employee)</option>
          <option value="admin">Admin Only</option>
          <option value="employee">Employee Only</option>
        </select>

        <select
          value={actorFilter}
          onChange={(e) => setActorFilter(e.target.value)}
          className="px-3 py-2.5 rounded-xl border border-pink-100 outline-none focus:border-[#D81B60] bg-white font-semibold text-gray-700"
        >
          <option value="all">All Staff / Admins</option>
          {uniqueActors.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>

        <select
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          className="px-3 py-2.5 rounded-xl border border-pink-100 outline-none focus:border-[#D81B60] bg-white font-semibold text-gray-700"
        >
          <option value="all">All Modules</option>
          {uniqueModules.map((mod) => (
            <option key={mod} value={mod}>{mod}</option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="w-1/2 px-2.5 py-2.5 rounded-xl border border-pink-100 outline-none focus:border-[#D81B60] bg-white font-semibold text-gray-700"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-1/2 px-2.5 py-2.5 rounded-xl border border-pink-100 outline-none focus:border-[#D81B60] bg-white font-semibold text-gray-700"
          >
            <option value="deleted">Deleted</option>
            <option value="restored">Restored</option>
            <option value="permanently_deleted">Purged</option>
            <option value="all">All Status</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-pink-100 shadow-xs overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[980px]">
          <thead className="bg-[#FFF5F8] text-gray-800 uppercase font-black text-[10.5px] border-b border-pink-100">
            <tr>
              <th className="py-3.5 px-3 w-10 text-center">
                <button type="button" onClick={toggleSelectAll} className="cursor-pointer text-[#D81B60]">
                  {allSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                </button>
              </th>
              <th className="py-3.5 px-3">Data Name</th>
              <th className="py-3.5 px-3">Module</th>
              <th className="py-3.5 px-3">Deleted By</th>
              <th className="py-3.5 px-3">User Role</th>
              <th className="py-3.5 px-3">Deleted Date &amp; Time (IST)</th>
              <th className="py-3.5 px-3">Days Remaining</th>
              <th className="py-3.5 px-3">Permanent Deletion Date</th>
              <th className="py-3.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filteredEntries.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-gray-400 font-semibold">
                  {recycleBinLoading ? 'Loading Recycle Bin records...' : 'No deleted records match your current filters.'}
                </td>
              </tr>
            ) : (
              filteredEntries.map((entry) => {
                const daysLeft = computeDaysRemaining(entry.scheduled_permanent_deletion_at);
                const isDeleted = entry.deletion_status === 'deleted';
                const isSelected = selectedIds.includes(entry.id);

                return (
                  <tr key={entry.id} className="hover:bg-pink-50/30 transition-colors">
                    <td className="py-3 px-3 text-center">
                      {isDeleted ? (
                        <button type="button" onClick={() => toggleSelectOne(entry.id)} className="cursor-pointer text-[#D81B60]">
                          {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                        </button>
                      ) : (
                        <span className="text-gray-300">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-gray-900">{entry.deleted_data_name}</div>
                      <div className="text-[10.5px] text-gray-400 font-mono">ID: {entry.deleted_record_id}</div>
                      {entry.deletion_reason && (
                        <div className="text-[10.5px] text-rose-600 font-medium mt-0.5">
                          Reason: {entry.deletion_reason}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2.5 py-1 rounded-full bg-pink-50 text-[#D81B60] border border-pink-200 font-bold uppercase text-[10px]">
                        {entry.module_name}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-gray-900">{entry.deleted_by_name}</div>
                      <div className="text-[10px] text-gray-400 font-mono">{entry.deleted_by}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                          entry.deleted_by_role === 'employee'
                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                            : 'bg-sky-50 text-sky-700 border-sky-200'
                        }`}
                      >
                        {entry.deleted_by_role === 'employee' ? 'Employee' : 'Admin'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-gray-700 font-medium whitespace-nowrap">
                      {formatISTDateTime(entry.deleted_at)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {isDeleted ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold border ${
                            daysLeft <= 5
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          <Clock size={12} /> {daysLeft} day{daysLeft === 1 ? '' : 's'}
                        </span>
                      ) : entry.deletion_status === 'restored' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 size={12} /> Restored
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-gray-100 text-gray-600">
                          Purged
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-gray-700 font-medium whitespace-nowrap">
                      {formatISTDateOnly(entry.scheduled_permanent_deletion_at)}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap space-x-1.5">
                      {isDeleted && (
                        <button
                          type="button"
                          disabled={actionBusyId === entry.id}
                          onClick={() => handleRestore(entry)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw size={12} /> Restore
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDetailsEntry(entry)}
                        className="px-2.5 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye size={12} /> View Details
                      </button>
                      {isDeleted && (
                        <button
                          type="button"
                          onClick={() => {
                            setPermDeleteTarget(entry);
                            setPermConfirmText('');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 size={12} /> Delete Permanently
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Right-Side Details Drawer */}
      {detailsEntry && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex justify-end animate-fade-in">
          <div className="bg-white h-full overflow-y-auto border-l border-pink-100 shadow-2xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-pink-100">
              <div>
                <h3 className="text-base font-black text-gray-900">Deleted Record Details</h3>
                <p className="text-xs text-gray-500">{detailsEntry.deleted_data_name}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailsEntry(null)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-pink-100 text-gray-600 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3 text-xs mb-4">
              <div className="flex justify-between py-1.5 border-b border-gray-100">
                <span className="text-gray-500 font-semibold">Module / Table</span>
                <span className="font-bold text-gray-900">{detailsEntry.module_name} ({detailsEntry.source_table})</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-gray-100">
                <span className="text-gray-500 font-semibold">Original Record ID</span>
                <span className="font-mono font-bold text-gray-900">{detailsEntry.deleted_record_id}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-gray-100">
                <span className="text-gray-500 font-semibold">Deleted By</span>
                <span className="font-bold text-gray-900">
                  {detailsEntry.deleted_by_name} ({detailsEntry.deleted_by_role}) • {detailsEntry.deleted_by}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-gray-100">
                <span className="text-gray-500 font-semibold">Deleted At (IST)</span>
                <span className="font-bold text-gray-900">{formatISTDateTime(detailsEntry.deleted_at)}</span>
              </div>
              {detailsEntry.restored_at && (
                <div className="flex justify-between py-1.5 border-b border-gray-100 text-emerald-700">
                  <span className="font-semibold">Restored By &amp; At</span>
                  <span className="font-bold">
                    {detailsEntry.restored_by_name || detailsEntry.restored_by} • {formatISTDateTime(detailsEntry.restored_at)}
                  </span>
                </div>
              )}
              {detailsEntry.deletion_reason && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-medium">
                  <strong>Reason:</strong> {detailsEntry.deletion_reason}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Right-Side Permanent Delete Confirmation Drawer */}
      {permDeleteTarget && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex justify-end animate-fade-in">
          <div className="bg-white h-full overflow-y-auto border-l border-rose-200 shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-rose-100">
              <div className="flex items-center gap-2.5 text-rose-700">
                <ShieldAlert size={22} />
                <h3 className="text-base font-black">Confirm Permanent Deletion</h3>
              </div>
              <button
                type="button"
                onClick={() => setPermDeleteTarget(null)}
                className="w-8 h-8 rounded-full bg-gray-100 text-gray-600 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-1.5 mb-4">
              <div className="font-black flex items-center gap-1.5">
                <AlertTriangle size={14} /> Irreversible Action
              </div>
              <p>
                You are about to permanently delete <strong>{permDeleteTarget.deleted_data_name}</strong> ({permDeleteTarget.module_name}). This record cannot be recovered afterward.
              </p>
            </div>

            <label className="block text-xs font-bold text-gray-800 mb-1.5">
              Type <span className="font-mono text-rose-700">DELETE</span> to confirm
            </label>
            <input
              type="text"
              value={permConfirmText}
              onChange={(e) => setPermConfirmText(e.target.value)}
              placeholder="DELETE"
              className="w-full p-3 rounded-xl border border-rose-200 outline-none focus:border-rose-600 text-xs font-mono mb-5"
            />

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPermDeleteTarget(null)}
                className="w-1/2 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={permConfirmText.trim().toUpperCase() !== 'DELETE' || actionBusyId === permDeleteTarget.id}
                onClick={handleConfirmPermanentDelete}
                className="w-1/2 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                {actionBusyId === permDeleteTarget.id ? 'Purging...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
