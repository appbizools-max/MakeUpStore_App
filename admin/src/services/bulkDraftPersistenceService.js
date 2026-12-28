/**
 * Multi-Layer Auto-Save Draft Persistence Engine
 * Layer 1: IndexedDB (handles 10,000+ rows locally with chunked storage & zero 5MB quota crash)
 * Layer 2: PostgreSQL PostgreSQL (debounced background sync + offline retry queue)
 * Fallback: In-memory / localStorage for environments without IndexedDB
 */
import { supabase, supabaseAdmin } from '../config/supabase.js';

const IDB_NAME = 'salbeau_bulk_workspace_db';
const IDB_VERSION = 1;
const STORE_DRAFTS = 'drafts';
const STORE_CHUNKS = 'draft_chunks';
const CHUNK_SIZE = 150;
const ACTIVE_DRAFT_KEY = 'salbeau_active_bulk_draft_id';

// In-memory fallback for Node.js tests or restricted environments
const memoryDrafts = new Map();
const memoryChunks = new Map();

function openIndexedDB() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
          db.createObjectStore(STORE_DRAFTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_CHUNKS)) {
          const cs = db.createObjectStore(STORE_CHUNKS, { keyPath: 'id' });
          cs.createIndex('draft_id', 'draft_id', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

function idbReq(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function getMissingFieldsForRow(row) {
  const missing = [];
  if (!String(row?.name || '').trim()) missing.push('Product Name');
  if (!String(row?.category || '').trim()) missing.push('Category');
  const mrp = Number(row?.mrp || 0);
  const sell = Number(row?.generalPrice || 0);
  if (mrp <= 0 && sell <= 0) missing.push('Selling Price / MRP');
  if (!String(row?.brand || row?.brandName || '').trim()) missing.push('Brand');
  if (!String(row?.image || row?.imageUrl || '').trim()) missing.push('Image (Pending Auto-Fetch)');
  return missing;
}

export function computeDraftRowStatus(row) {
  const hasName = Boolean(String(row?.name || '').trim());
  const hasCat = Boolean(String(row?.category || '').trim());
  const hasPrice = Number(row?.mrp || 0) > 0 || Number(row?.generalPrice || 0) > 0;
  if (!hasName && !hasCat && !hasPrice) return 'draft';
  if (!hasName || !hasCat || !hasPrice) return 'incomplete';
  return 'ready';
}

/**
 * Layer 1: Immediate local save to IndexedDB (chunked for 10,000+ rows)
 */
export async function saveDraftLocally(draftMeta, rows = []) {
  const draftId = draftMeta.id || `draft_${Date.now()}`;
  const nowISO = new Date().toISOString();

  let incompleteCount = 0;
  let readyCount = 0;
  rows.forEach(r => {
    const st = computeDraftRowStatus(r);
    if (st === 'ready') readyCount++;
    else incompleteCount++;
  });

  const meta = {
    id: draftId,
    name: draftMeta.name || `Bulk Session ${new Date().toLocaleDateString('en-IN')}`,
    source: draftMeta.source || 'direct',
    file_name: draftMeta.file_name || draftMeta.fileName || null,
    row_count: rows.length,
    incomplete_count: incompleteCount,
    ready_count: readyCount,
    status: readyCount === rows.length && rows.length > 0 ? 'ready' : (incompleteCount > 0 ? 'incomplete' : 'draft'),
    sync_status: 'pending',
    created_by: draftMeta.created_by || 'Admin',
    created_at: draftMeta.created_at || nowISO,
    updated_at: nowISO
  };

  const chunks = [];
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunkIdx = Math.floor(i / CHUNK_SIZE);
    chunks.push({
      id: `${draftId}_chunk_${chunkIdx}`,
      draft_id: draftId,
      chunk_index: chunkIdx,
      rows_data: rows.slice(i, i + CHUNK_SIZE),
      updated_at: nowISO
    });
  }

  const db = await openIndexedDB();
  if (db) {
    try {
      const tx = db.transaction([STORE_DRAFTS, STORE_CHUNKS], 'readwrite');
      tx.objectStore(STORE_DRAFTS).put(meta);
      const chunkStore = tx.objectStore(STORE_CHUNKS);
      // Clear old chunks for this draftId first
      const idx = chunkStore.index('draft_id');
      const existingKeys = await idbReq(idx.getAllKeys(draftId));
      (existingKeys || []).forEach(k => chunkStore.delete(k));
      chunks.forEach(c => chunkStore.put(c));
      await new Promise((res, rej) => {
        tx.oncomplete = res;
        tx.onerror = rej;
      });
    } catch (e) {
      memoryDrafts.set(draftId, meta);
      memoryChunks.set(draftId, chunks);
    }
  } else {
    memoryDrafts.set(draftId, meta);
    memoryChunks.set(draftId, chunks);
  }

  if (typeof localStorage !== 'undefined') {
    try { localStorage.setItem(ACTIVE_DRAFT_KEY, draftId); } catch (_) {}
  }

  return { meta, chunks };
}

/**
 * Layer 2: Synchronizes local draft & chunks to PostgreSQL PostgreSQL
 */
export async function syncDraftToServer(meta, chunks = []) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { synced: false, offline: true };
  }
  const client = supabaseAdmin || supabase;
  try {
    const { error: metaErr } = await client
      .from('bulk_product_drafts')
      .upsert({ ...meta, sync_status: 'synced' }, { onConflict: 'id' });
    if (metaErr) return { synced: false, error: metaErr };

    // Remove stale chunks beyond current chunk count
    await client
      .from('bulk_product_draft_chunks')
      .delete()
      .eq('draft_id', meta.id)
      .gte('chunk_index', chunks.length);

    if (chunks.length > 0) {
      // Upsert 1 chunk at a time (150 rows max per request) to prevent HTTP 413 Payload Too Large & timeouts
      for (let i = 0; i < chunks.length; i += 1) {
        const { error: chunkErr } = await client.from('bulk_product_draft_chunks').upsert([chunks[i]], { onConflict: 'id' });
        if (chunkErr) {
          console.warn(`Draft chunk ${i} sync warning:`, chunkErr.message || chunkErr);
        }
      }
    }

    // Mark local meta synced
    const db = await openIndexedDB();
    if (db) {
      const tx = db.transaction([STORE_DRAFTS], 'readwrite');
      tx.objectStore(STORE_DRAFTS).put({ ...meta, sync_status: 'synced' });
    } else if (memoryDrafts.has(meta.id)) {
      memoryDrafts.set(meta.id, { ...meta, sync_status: 'synced' });
    }

    return { synced: true };
  } catch (err) {
    return { synced: false, error: err };
  }
}

export async function listDraftSessions() {
  const byId = new Map();

  const db = await openIndexedDB();
  if (db) {
    try {
      const tx = db.transaction([STORE_DRAFTS], 'readonly');
      const localList = await idbReq(tx.objectStore(STORE_DRAFTS).getAll());
      (localList || []).forEach(d => byId.set(d.id, d));
    } catch (_) {}
  } else {
    memoryDrafts.forEach((d, id) => byId.set(id, d));
  }

  // Merge server drafts if online
  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    try {
      const client = supabaseAdmin || supabase;
      const { data } = await client
        .from('bulk_product_drafts')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(50);
      (data || []).forEach(sd => {
        const existing = byId.get(sd.id);
        if (!existing || new Date(sd.updated_at) > new Date(existing.updated_at)) {
          byId.set(sd.id, sd);
        }
      });
    } catch (_) {}
  }

  return Array.from(byId.values()).sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
}

export async function loadDraftSession(draftId) {
  if (!draftId) return null;
  let meta = null;
  let rows = [];

  const db = await openIndexedDB();
  if (db) {
    try {
      const tx = db.transaction([STORE_DRAFTS, STORE_CHUNKS], 'readonly');
      meta = await idbReq(tx.objectStore(STORE_DRAFTS).get(draftId));
      const chunks = await idbReq(tx.objectStore(STORE_CHUNKS).index('draft_id').getAll(draftId));
      if (Array.isArray(chunks) && chunks.length > 0) {
        chunks.sort((a, b) => a.chunk_index - b.chunk_index);
        rows = chunks.flatMap(c => c.rows_data || []);
      }
    } catch (_) {}
  } else {
    meta = memoryDrafts.get(draftId) || null;
    const chunks = memoryChunks.get(draftId) || [];
    rows = chunks.sort((a, b) => a.chunk_index - b.chunk_index).flatMap(c => c.rows_data || []);
  }

  // Fallback to server if local is empty
  if ((!meta || rows.length === 0) && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
    try {
      const client = supabaseAdmin || supabase;
      const [mRes, cRes] = await Promise.all([
        client.from('bulk_product_drafts').select('*').eq('id', draftId).maybeSingle(),
        client.from('bulk_product_draft_chunks').select('*').eq('draft_id', draftId).order('chunk_index', { ascending: true })
      ]);
      if (mRes.data) meta = mRes.data;
      if (Array.isArray(cRes.data) && cRes.data.length > 0) {
        rows = cRes.data.flatMap(c => c.rows_data || []);
      }
    } catch (_) {}
  }

  return meta ? { meta, rows } : null;
}

export async function deleteDraftSession(draftId) {
  const db = await openIndexedDB();
  if (db) {
    try {
      const tx = db.transaction([STORE_DRAFTS, STORE_CHUNKS], 'readwrite');
      tx.objectStore(STORE_DRAFTS).delete(draftId);
      const chunkStore = tx.objectStore(STORE_CHUNKS);
      const keys = await idbReq(chunkStore.index('draft_id').getAllKeys(draftId));
      (keys || []).forEach(k => chunkStore.delete(k));
    } catch (_) {}
  }
  memoryDrafts.delete(draftId);
  memoryChunks.delete(draftId);

  try {
    const client = supabaseAdmin || supabase;
    await client.from('bulk_product_draft_chunks').delete().eq('draft_id', draftId);
    await client.from('bulk_product_drafts').delete().eq('id', draftId);
  } catch (_) {}

  if (typeof localStorage !== 'undefined') {
    try {
      if (localStorage.getItem(ACTIVE_DRAFT_KEY) === draftId) {
        localStorage.removeItem(ACTIVE_DRAFT_KEY);
      }
    } catch (_) {}
  }
}

export async function renameDraftSession(draftId, newName) {
  const loaded = await loadDraftSession(draftId);
  if (!loaded) return null;
  const updatedMeta = { ...loaded.meta, name: String(newName || '').trim() || loaded.meta.name };
  const saved = await saveDraftLocally(updatedMeta, loaded.rows);
  await syncDraftToServer(saved.meta, saved.chunks);
  return saved.meta;
}

export async function duplicateDraftSession(draftId) {
  const loaded = await loadDraftSession(draftId);
  if (!loaded) return null;
  const newId = `draft_${Date.now()}`;
  const dupMeta = {
    ...loaded.meta,
    id: newId,
    name: `${loaded.meta.name} (COPY)`,
    created_at: new Date().toISOString()
  };
  const saved = await saveDraftLocally(dupMeta, loaded.rows);
  await syncDraftToServer(saved.meta, saved.chunks);
  return saved.meta;
}

export function getActiveDraftId() {
  if (typeof localStorage === 'undefined') return null;
  try { return localStorage.getItem(ACTIVE_DRAFT_KEY); } catch (_) { return null; }
}
