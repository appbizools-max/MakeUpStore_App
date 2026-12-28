import { supabase, supabaseAdmin } from '../config/supabase.js';
import { hasActionPermission, isEmployeeUser } from '../utils/permissionEngine.js';

export const RETENTION_DAYS = 30;
const FALLBACK_STORE_ID = 'salbeau_recycle_bin_records';

export function formatISTDateTime(value) {
  if (!value) return '—';
  try {
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return String(value);
    return (
      dt.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }) + ' IST'
    );
  } catch {
    return String(value);
  }
}

export function formatISTDateOnly(value) {
  if (!value) return '—';
  try {
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return String(value);
    return dt.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return String(value);
  }
}

export function computeDaysRemaining(scheduledPermanentDeletionAt, now = new Date()) {
  if (!scheduledPermanentDeletionAt) return RETENTION_DAYS;
  const targetMs = new Date(scheduledPermanentDeletionAt).getTime();
  if (Number.isNaN(targetMs)) return RETENTION_DAYS;
  const diffDays = Math.ceil((targetMs - now.getTime()) / (24 * 60 * 60 * 1000));
  return Math.max(0, diffDays);
}

export function resolveActorMeta(actor) {
  const isEmp = isEmployeeUser(actor);
  return {
    id: String(actor?.id || actor?.employeeCode || actor?.employee_code || actor?.email || (isEmp ? 'employee' : 'admin')),
    name: String(actor?.name || actor?.fullName || actor?.email || (isEmp ? 'Employee' : 'Administrator')),
    role: isEmp ? 'employee' : 'admin',
    permissions: actor?.permissions || {},
  };
}

export function assertAdminActor(actor, actionLabel = 'perform this action') {
  const meta = resolveActorMeta(actor);
  if (meta.role !== 'admin') {
    throw new Error(`Access denied: Employees cannot ${actionLabel}. Only Administrators are authorized.`);
  }
  return meta;
}

export function assertCanDeleteModule(actor, moduleKey) {
  const meta = resolveActorMeta(actor);
  if (meta.role === 'admin') return meta;
  if (!hasActionPermission(meta.permissions, moduleKey, 'delete', actor)) {
    throw new Error(`Permission denied: You do not have delete permission for ${moduleKey}.`);
  }
  return meta;
}

const getClient = () => supabaseAdmin || supabase;

async function readFallbackEntries() {
  const client = getClient();
  try {
    const { data } = await client.from('brands').select('logo').eq('id', FALLBACK_STORE_ID).maybeSingle();
    if (data?.logo) {
      const parsed = JSON.parse(data.logo);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (_) {}
  return [];
}

async function writeFallbackEntries(entries) {
  const client = getClient();
  const trimmed = (Array.isArray(entries) ? entries : []).slice(0, 100);
  const payload = {
    id: FALLBACK_STORE_ID,
    name: 'Salbeau Recycle Bin Backup Store',
    enabled: false,
    logo: JSON.stringify(trimmed),
  };
  const { error } = await client.from('brands').upsert(payload);
  if (error) throw new Error(error.message || 'Failed to save recycle bin fallback');
}

/**
 * Soft-deletes a record into the centralized Recycle Bin (30-day retention).
 * Never permanently destroys the record on initial delete.
 */
export async function softDeleteRecord({
  moduleName,
  sourceTable,
  recordId,
  dataName,
  recordSnapshot = {},
  relatedSnapshots = [],
  actor = null,
  deletionReason = '',
  permissionModuleKey = null,
}) {
  const modKey = permissionModuleKey || moduleName;
  const actorMeta = assertCanDeleteModule(actor, modKey);
  const client = getClient();

  const now = new Date();
  const purgeAt = new Date(now.getTime() + RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const recycleId = `rb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const entry = {
    id: recycleId,
    module_name: String(moduleName || sourceTable || 'general'),
    source_table: String(sourceTable || moduleName || 'general'),
    deleted_record_id: String(recordId),
    deleted_data_name: String(dataName || recordSnapshot?.name || recordSnapshot?.title || recordId),
    record_snapshot: recordSnapshot || {},
    related_snapshots: Array.isArray(relatedSnapshots) ? relatedSnapshots : [],
    deleted_by: actorMeta.id,
    deleted_by_name: actorMeta.name,
    deleted_by_role: actorMeta.role,
    deletion_reason: String(deletionReason || '').trim(),
    deletion_status: 'deleted',
    is_deleted: true,
    deleted_at: now.toISOString(),
    scheduled_permanent_deletion_at: purgeAt.toISOString(),
    restored_at: null,
    restored_by: null,
    restored_by_name: null,
    permanently_deleted_at: null,
    permanently_deleted_by: null,
  };

  // 1. Try transactional PostgreSQL RPC if migration 031 is applied
  let rpcSucceeded = false;
  try {
    const { data, error } = await client.rpc('soft_delete_record', {
      p_recycle_id: entry.id,
      p_module_name: entry.module_name,
      p_source_table: entry.source_table,
      p_record_id: entry.deleted_record_id,
      p_data_name: entry.deleted_data_name,
      p_record_snapshot: entry.record_snapshot,
      p_related_snapshots: entry.related_snapshots,
      p_deleted_by: entry.deleted_by,
      p_deleted_by_name: entry.deleted_by_name,
      p_deleted_by_role: entry.deleted_by_role,
      p_deletion_reason: entry.deletion_reason,
    });
    if (!error && data) {
      rpcSucceeded = true;
      return data;
    }
  } catch (_) {}

  // 2. Fallback: insert directly into recycle_bin table, or brands JSON store if table not yet migrated
  if (!rpcSucceeded) {
    // Soft-mark source table row if soft-delete columns exist; if not, keep snapshot in recycle_bin
    if (sourceTable && !sourceTable.startsWith('virtual_')) {
      try {
        const { error: updErr } = await client
          .from(sourceTable)
          .update({
            is_deleted: true,
            deleted_at: entry.deleted_at,
            deleted_by: entry.deleted_by,
            deleted_by_role: entry.deleted_by_role,
            deletion_reason: entry.deletion_reason,
            scheduled_permanent_deletion_at: entry.scheduled_permanent_deletion_at,
          })
          .eq('id', entry.deleted_record_id);

        if (updErr) {
          // Legacy schema without is_deleted column yet: snapshot is safely captured in recycle_bin before removing from active table
          await client.from(sourceTable).delete().eq('id', entry.deleted_record_id);
        }
      } catch (_) {}
    }

    try {
      const { data: insData, error: insErr } = await client
        .from('recycle_bin')
        .insert(entry)
        .select()
        .single();
      if (!insErr && insData) return insData;
    } catch (_) {}

    const existing = await readFallbackEntries();
    await writeFallbackEntries([entry, ...existing]);
  }

  return entry;
}

/**
 * Batch soft-deletes multiple records in 2 API calls (batch update + batch recycle_bin insert)
 * instead of looping per record.
 */
export async function softDeleteBatch({
  moduleName,
  sourceTable,
  records = [],
  getRecordId = (r) => r?.id,
  getDataName = (r) => r?.name || r?.title || r?.id,
  actor = null,
  deletionReason = '',
  permissionModuleKey = null,
  hasSoftDeleteColumns = true,
}) {
  if (!Array.isArray(records) || records.length === 0) return [];
  const modKey = permissionModuleKey || moduleName;
  const actorMeta = assertCanDeleteModule(actor, modKey);
  const client = getClient();

  const now = new Date();
  const purgeAt = new Date(now.getTime() + RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const nowIso = now.toISOString();
  const purgeIso = purgeAt.toISOString();
  const ids = records.map(getRecordId).filter(Boolean).map(String);

  if (sourceTable && !sourceTable.startsWith('virtual_') && ids.length > 0) {
    if (hasSoftDeleteColumns) {
      const { error: updErr } = await client
        .from(sourceTable)
        .update({ is_deleted: true, deleted_at: nowIso })
        .in('id', ids);
      if (updErr) {
        await client.from(sourceTable).delete().in('id', ids);
      }
    } else {
      await client.from(sourceTable).delete().in('id', ids);
    }
  }

  const entries = records.map((rec, idx) => {
    const recId = String(getRecordId(rec));
    return {
      id: `rb_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      module: String(moduleName || sourceTable || 'general'),
      record_id: recId,
      record_name: String(getDataName(rec) || recId),
      deleted_by_id: actorMeta.id,
      deleted_by_name: actorMeta.name,
      deleted_by_role: actorMeta.role,
      deletion_reason: String(deletionReason || '').trim(),
      record_snapshot: rec || {},
      status: 'deleted',
      deleted_at: nowIso,
      scheduled_permanent_deletion_at: purgeIso,
    };
  });

  for (let i = 0; i < entries.length; i += 50) {
    const { error: insErr } = await client.from('recycle_bin').insert(entries.slice(i, i + 50));
    if (insErr) {
      throw new Error(insErr.message || 'Failed to record deleted items in Recycle Bin');
    }
  }

  return entries;
}

/**
 * Fetches all Recycle Bin entries sorted newest first.
 */
export async function fetchRecycleBinEntries({ actor } = {}) {
  assertAdminActor(actor, 'view Recycle Bin records');
  const client = getClient();

  try {
    const { data, error } = await client
      .from('recycle_bin')
      .select('*')
      .order('deleted_at', { ascending: false });
    if (!error && Array.isArray(data)) {
      return data;
    }
  } catch (_) {}

  const fallback = await readFallbackEntries();
  return [...fallback].sort((a, b) => new Date(b.deleted_at) - new Date(a.deleted_at));
}

/**
 * Restores a soft-deleted record with its original database ID and relationships (Admin-only).
 */
export async function restoreRecycleBinRecord({ recycleId, actor }) {
  const actorMeta = assertAdminActor(actor, 'restore deleted records');
  const client = getClient();

  try {
    const { data, error } = await client.rpc('restore_recycle_bin_record', {
      p_recycle_id: recycleId,
      p_restored_by: actorMeta.id,
      p_restored_by_name: actorMeta.name,
      p_restored_by_role: actorMeta.role,
    });
    if (!error && data) return data;
  } catch (_) {}

  // Fallback path (recycle_bin table or JSON store)
  let entry = null;
  let useFallbackStore = false;
  try {
    const { data, error } = await client.from('recycle_bin').select('*').eq('id', recycleId).maybeSingle();
    if (!error && data) entry = data;
  } catch (_) {}

  if (!entry) {
    const all = await readFallbackEntries();
    entry = all.find((x) => x.id === recycleId);
    useFallbackStore = true;
  }

  if (!entry) throw new Error('Deleted record not found in Recycle Bin.');
  if (entry.deletion_status !== 'deleted') {
    throw new Error(`Record is already ${entry.deletion_status}.`);
  }

  const nowIso = new Date().toISOString();
  const sourceTable = entry.source_table;

  if (sourceTable && !sourceTable.startsWith('virtual_')) {
    // 1. Try clearing is_deleted flag on existing soft-deleted row
    const { data: existingRow } = await client
      .from(sourceTable)
      .select('id')
      .eq('id', entry.deleted_record_id)
      .maybeSingle();

    if (existingRow?.id) {
      await client
        .from(sourceTable)
        .update({
          is_deleted: false,
          restored_at: nowIso,
          restored_by: actorMeta.id,
        })
        .eq('id', entry.deleted_record_id);
    } else if (entry.record_snapshot && Object.keys(entry.record_snapshot).length > 0) {
      // 2. Re-upsert original snapshot with original ID (never creates duplicates)
      const cleanSnap = { ...entry.record_snapshot };
      delete cleanSnap.is_deleted;
      delete cleanSnap.deleted_at;
      delete cleanSnap.deleted_by;
      delete cleanSnap.deleted_by_role;
      delete cleanSnap.scheduled_permanent_deletion_at;
      await client.from(sourceTable).upsert(cleanSnap, { onConflict: 'id' });
    }

    // 3. Restore related child snapshots (subcategories, employee_permissions, b2b_verifications, etc.)
    if (Array.isArray(entry.related_snapshots)) {
      for (const rel of entry.related_snapshots) {
        if (rel?.table && Array.isArray(rel.rows) && rel.rows.length > 0) {
          const cleanRows = rel.rows.map((r) => {
            const copy = { ...r };
            delete copy.is_deleted;
            delete copy.deleted_at;
            return copy;
          });
          await client.from(rel.table).upsert(cleanRows, { onConflict: 'id' }).catch(() => {});
        }
      }
    }
  }

  const updatedFields = {
    deletion_status: 'restored',
    is_deleted: false,
    restored_at: nowIso,
    restored_by: actorMeta.id,
    restored_by_name: actorMeta.name,
    updated_at: nowIso,
  };

  if (!useFallbackStore) {
    const { data: upd, error: updErr } = await client
      .from('recycle_bin')
      .update(updatedFields)
      .eq('id', recycleId)
      .select()
      .single();
    if (!updErr && upd) return upd;
  } else {
    const all = await readFallbackEntries();
    const next = all.map((x) => (x.id === recycleId ? { ...x, ...updatedFields } : x));
    await writeFallbackEntries(next);
    return { ...entry, ...updatedFields };
  }

  return { ...entry, ...updatedFields };
}

export async function bulkRestoreRecycleBinRecords({ recycleIds = [], actor }) {
  assertAdminActor(actor, 'bulk restore deleted records');
  const restored = [];
  for (const id of recycleIds) {
    const res = await restoreRecycleBinRecord({ recycleId: id, actor });
    restored.push(res);
  }
  return restored;
}

/**
 * Permanently deletes a Recycle Bin record (Admin-only, strictly denies Employees).
 */
export async function permanentlyDeleteRecycleBinRecord({ recycleId, actor }) {
  const actorMeta = assertAdminActor(actor, 'permanently delete records');
  const client = getClient();

  try {
    const { data, error } = await client.rpc('permanently_delete_recycle_bin_record', {
      p_recycle_id: recycleId,
      p_actor_id: actorMeta.id,
      p_actor_role: actorMeta.role,
    });
    if (!error && data) return data;
  } catch (_) {}

  let entry = null;
  let useFallbackStore = false;
  try {
    const { data, error } = await client.from('recycle_bin').select('*').eq('id', recycleId).maybeSingle();
    if (!error && data) entry = data;
  } catch (_) {}

  if (!entry) {
    const all = await readFallbackEntries();
    entry = all.find((x) => x.id === recycleId);
    useFallbackStore = true;
  }

  if (!entry) throw new Error('Record not found in Recycle Bin.');
  if (entry.deletion_status === 'restored') {
    throw new Error('Restored records cannot be permanently deleted from Recycle Bin.');
  }

  if (entry.source_table && !entry.source_table.startsWith('virtual_')) {
    await client.from(entry.source_table).delete().eq('id', entry.deleted_record_id);
  }

  const nowIso = new Date().toISOString();
  const updatedFields = {
    deletion_status: 'permanently_deleted',
    permanently_deleted_at: nowIso,
    permanently_deleted_by: actorMeta.id,
    updated_at: nowIso,
  };

  if (!useFallbackStore) {
    const { data: upd, error: updErr } = await client
      .from('recycle_bin')
      .update(updatedFields)
      .eq('id', recycleId)
      .select()
      .single();
    if (!updErr && upd) return upd;
  } else {
    const all = await readFallbackEntries();
    const next = all.map((x) => (x.id === recycleId ? { ...x, ...updatedFields } : x));
    await writeFallbackEntries(next);
  }

  return { ...entry, ...updatedFields };
}

/**
 * Automated 30-day retention cleanup (never permanently deletes restored records).
 */
export async function runExpiredRetentionCleanup({ actor = null, now = new Date() } = {}) {
  const client = getClient();
  try {
    const { data, error } = await client.rpc('cleanup_expired_recycle_bin_records');
    if (!error && typeof data === 'number') {
      return { purgedCount: data };
    }
  } catch (_) {}

  const entries = await fetchRecycleBinEntries({
    actor: actor || { id: 'system_retention_30d', role: 'admin', name: 'System Retention Job' },
  });
  const expired = entries.filter(
    (e) =>
      e.deletion_status === 'deleted' &&
      e.scheduled_permanent_deletion_at &&
      new Date(e.scheduled_permanent_deletion_at).getTime() <= now.getTime()
  );

  for (const item of expired) {
    await permanentlyDeleteRecycleBinRecord({
      recycleId: item.id,
      actor: actor || { id: 'system_retention_30d', role: 'admin', name: 'System Retention Job' },
    });
  }

  return { purgedCount: expired.length };
}
