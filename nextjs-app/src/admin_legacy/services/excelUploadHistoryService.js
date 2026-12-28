import * as XLSX from 'xlsx';

const LOCAL_HISTORY_KEY = 'salbeau_excel_upload_history';
const EXCEL_BUCKET = 'excel-uploads';

const readLocalHistory = () => {
  try {
    const raw = localStorage.getItem(LOCAL_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeLocalHistory = (list) => {
  try {
    // Never store base64 blobs in localStorage; keep metadata + storage URL only to prevent QuotaExceededError
    const trimmed = (list || []).slice(0, 20).map(({ file_base64, ...rest }) => ({
      ...rest,
      file_base64: ''
    }));
    localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
};

const fileToBase64 = (file) =>
  new Promise((resolve) => {
    try {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const commaIdx = res.indexOf(',');
        resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    } catch {
      resolve('');
    }
  });

const base64ToUint8Array = (base64) => {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

/**
 * Uploads the exact original Excel file to Supabase Storage (and captures base64 fallback).
 */
export async function uploadOriginalExcelFile(file, client) {
  if (!file) return { storage_bucket: EXCEL_BUCKET, storage_path: '', file_url: '', file_base64: '' };
  const safeName = String(file.name || 'upload.xlsx').replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `excel-imports/${Date.now()}_${safeName}`;
  let fileUrl = '';
  let uploadedPath = '';
  let bucketUsed = 'salbeau-prod-ops-data';

  // Primary: Upload to private AWS S3 ops-data bucket (excel-imports/ only)
  try {
    const formData = new FormData();
    formData.append('file', file, safeName);
    formData.append('fileName', safeName);
    const res = await fetch('/api/storage/excel', {
      method: 'POST',
      body: formData,
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.ok && json?.key) {
      uploadedPath = json.key;
      fileUrl = json.downloadUrl || `/api/storage/excel?key=${encodeURIComponent(json.key)}`;
      bucketUsed = json.bucket || 'salbeau-prod-ops-data';
    }
  } catch (err) {
    console.warn('S3 Excel upload failed, checking fallback:', err?.message || err);
  }

  // Fallback: legacy client.storage if S3 API unavailable
  if (!fileUrl && client?.storage) {
    try {
      const { data, error } = await client.storage
        .from(EXCEL_BUCKET)
        .upload(storagePath, file, { upsert: true, contentType: file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      if (!error && data) {
        uploadedPath = data.path || storagePath;
        const { data: pubData } = client.storage.from(EXCEL_BUCKET).getPublicUrl(uploadedPath);
        fileUrl = pubData?.publicUrl || '';
        bucketUsed = EXCEL_BUCKET;
      }
    } catch (err) {
      console.warn('Excel storage upload fallback to base64:', err?.message || err);
    }
  }

  // Only keep a tiny fallback base64 (<= 256KB) if storage upload failed, preventing 413 Payload Too Large & DB bloat
  let fileBase64 = '';
  if (!fileUrl && (file.size || 0) <= 256 * 1024) {
    fileBase64 = await fileToBase64(file);
  }

  return {
    storage_bucket: bucketUsed,
    storage_path: uploadedPath || storagePath,
    file_url: fileUrl,
    file_base64: fileBase64
  };
}

/**
 * Records an Excel upload event with original file reference and row-level details.
 */
export async function recordExcelUploadHistory(entry, client) {
  const id = entry.id || `xl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const record = {
    id,
    file_name: entry.file_name || 'Unknown.xlsx',
    brand_name: entry.brand_name || 'Mixed Brands',
    file_size_bytes: Number(entry.file_size_bytes || 0),
    storage_bucket: entry.storage_bucket || EXCEL_BUCKET,
    storage_path: entry.storage_path || '',
    file_url: entry.file_url || '',
    // Omit base64 from DB when file is already in Supabase Storage
    file_base64: entry.file_url ? '' : (entry.file_base64 || ''),
    total_products: Number(entry.total_products || 0),
    imported_count: Number(entry.imported_count || 0),
    failed_count: Number(entry.failed_count || 0),
    duplicate_count: Number(entry.duplicate_count || 0),
    upload_status: entry.upload_status || 'completed',
    uploaded_by_id: entry.uploaded_by_id || 'admin',
    uploaded_by_name: entry.uploaded_by_name || 'Administrator',
    import_details: Array.isArray(entry.import_details) ? entry.import_details : [],
    error_rows: Array.isArray(entry.error_rows) ? entry.error_rows : [],
    created_at: entry.created_at || new Date().toISOString()
  };

  const existingLocal = readLocalHistory();
  writeLocalHistory([record, ...existingLocal.filter(r => r.id !== id)]);

  if (client) {
    try {
      await client.from('excel_upload_history').upsert(record, { onConflict: 'id' });
    } catch (err) {
      console.warn('excel_upload_history DB insert note:', err?.message || err);
    }
  }

  return record;
}

export async function fetchExcelUploadHistory(client) {
  const local = readLocalHistory();
  if (!client) return local;
  try {
    const { data, error } = await client
      .from('excel_upload_history')
      .select('id, file_name, brand_name, file_size_bytes, storage_bucket, storage_path, file_url, total_products, imported_count, failed_count, duplicate_count, upload_status, uploaded_by_id, uploaded_by_name, import_details, error_rows, created_at')
      .order('created_at', { ascending: false })
      .limit(100);
    if (!error && Array.isArray(data)) {
      const merged = [...data];
      local.forEach(loc => {
        if (!merged.some(m => m.id === loc.id)) merged.push(loc);
      });
      merged.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
      writeLocalHistory(merged);
      return merged;
    }
  } catch (err) {
    console.warn('fetchExcelUploadHistory fallback to local:', err?.message || err);
  }
  return local;
}

export async function loadOriginalExcelBytes(record, client) {
  if (!record) return null;
  if (record.file_url) {
    try {
      const res = await fetch(record.file_url);
      if (res.ok) {
        const buf = await res.arrayBuffer();
        return new Uint8Array(buf);
      }
    } catch { /* fall through */ }
  }
  if (client?.storage && record.storage_path) {
    try {
      const { data, error } = await client.storage
        .from(record.storage_bucket || EXCEL_BUCKET)
        .download(record.storage_path);
      if (!error && data) {
        const buf = await data.arrayBuffer();
        return new Uint8Array(buf);
      }
    } catch { /* fall through */ }
  }
  if (record.file_base64) {
    return base64ToUint8Array(record.file_base64);
  }
  return null;
}

export async function downloadOriginalExcelFile(record, client) {
  const bytes = await loadOriginalExcelBytes(record, client);
  if (!bytes) {
    throw new Error('Original uploaded file is not available in storage for this legacy record.');
  }
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = record.file_name || 'uploaded_products.xlsx';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function parseOriginalExcelWorkbook(record, client) {
  const bytes = await loadOriginalExcelBytes(record, client);
  if (!bytes) {
    throw new Error('Original uploaded file is not available in storage for this legacy record.');
  }
  const workbook = XLSX.read(bytes, { type: 'array' });
  const sheets = workbook.SheetNames.map((sheetName) => {
    const ws = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    return { sheetName, rows };
  });
  return { sheets };
}

/**
 * Deletes ONLY the upload history log entry (and stored Excel copy) to save storage.
 * Never touches or deletes any imported products.
 */
export async function deleteExcelUploadHistoryEntry(id, client) {
  if (!id) return;
  const existingLocal = readLocalHistory();
  writeLocalHistory(existingLocal.filter((r) => r.id !== id));

  if (client) {
    const { error } = await client.from('excel_upload_history').delete().eq('id', id);
    if (error) {
      throw new Error(error.message || 'Failed to delete Excel upload history entry.');
    }
  }
}

export async function deleteMultipleExcelUploadHistoryEntries(ids, client) {
  const cleanIds = Array.isArray(ids) ? ids.filter(Boolean) : [];
  if (cleanIds.length === 0) return;
  const idSet = new Set(cleanIds);
  const existingLocal = readLocalHistory();
  writeLocalHistory(existingLocal.filter((r) => !idSet.has(r.id)));

  if (client) {
    const { error } = await client.from('excel_upload_history').delete().in('id', cleanIds);
    if (error) {
      throw new Error(error.message || 'Failed to delete selected Excel upload history entries.');
    }
  }
}

/**
 * Clears all Excel upload history log entries to free storage.
 * Never touches or deletes any imported products.
 */
export async function clearAllExcelUploadHistory(client) {
  writeLocalHistory([]);

  if (client) {
    const { error } = await client.from('excel_upload_history').delete().neq('id', '');
    if (error) {
      throw new Error(error.message || 'Failed to clear Excel upload history.');
    }
  }
}
