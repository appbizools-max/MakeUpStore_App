import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { query } from '@/lib/db';
import { transformTableMediaRow, collectS3KeysFromRow, deleteKeysFromS3 } from '@/lib/s3';

const ALLOWED_TABLES = new Set([
  'users',
  'employees',
  'employee_permissions',
  'employee_activity_logs',
  'employee_staged_operations',
  'employee_operations',
  'categories',
  'subcategories',
  'brands',
  'products',
  'product_types',
  'product_shades',
  'branches',
  'addresses',
  'orders',
  'order_items',
  'order_status_history',
  'order_items_history',
  'order_fulfillment_activities',
  'order_delivery_history',
  'upi_payment_verifications',
  'favorites',
  'abandoned_carts',
  'b2b_verifications',
  'verification_documents',
  'verification_history',
  'notifications',
  'customer_search_requests',
  'customer_followups',
  'customer_followup_history',
  'home_banners',
  'banners',
  'bogo_offers',
  'pricing_rules',
  'store_settings',
  'seo_settings',
  'app_configs',
  'bulk_product_drafts',
  'bulk_product_draft_chunks',
  'bulk_import_jobs',
  'excel_upload_history',
  'admin_security_profiles',
  'admin_2fa_audit_logs',
  'contact_inquiries',
  'expenses',
  'recycle_bin',
]);

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function jsonCors(body: unknown, init?: ResponseInit) {
  return NextResponse.json(body, {
    ...init,
    headers: { ...CORS_HEADERS, ...(init?.headers || {}) },
  });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

function safeCol(col: string): string {
  const clean = String(col || '').replace(/[^a-zA-Z0-9_]/g, '');
  if (!clean) throw new Error(`Invalid column: ${col}`);
  return `"${clean}"`;
}

const tableColsCache = new Map<string, { cols: Set<string>; ts: number }>();
async function getTableColumns(table: string): Promise<Set<string>> {
  const cached = tableColsCache.get(table);
  if (cached && Date.now() - cached.ts < 15000) return cached.cols;
  const res = await query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
    [table]
  );
  const cols = new Set(res.rows.map((r) => r.column_name));
  if (cols.size > 0) tableColsCache.set(table, { cols, ts: Date.now() });
  return cols;
}

function normalizeRowForTable(table: string, rawRow: Record<string, unknown>, validCols: Set<string>): Record<string, unknown> {
  const row: Record<string, unknown> = { ...rawRow };
  if ((table === 'brands' || table === 'categories' || table === 'subcategories') && !row.slug) {
    const base = String(row.name || row.id || Date.now()).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    row.slug = base || `item-${Date.now()}`;
  }
  if (table === 'employees') {
    if (!row.employee_code) {
      row.employee_code = `EMP-${Date.now().toString().slice(-4)}`;
    }
    if (!row.email || !String(row.email).trim()) {
      row.email = `${String(row.employee_code).toLowerCase().replace(/[^a-z0-9_-]/g, '')}@staff.salbeau.local`;
    }
    const allowedEmpRoles = new Set(['admin', 'superadmin', 'operations', 'catalog_manager', 'order_manager', 'finance', 'delivery_partner']);
    const rawRole = String(row.role || 'operations').toLowerCase().trim().replace(/\s+/g, '_');
    row.role = allowedEmpRoles.has(rawRole) ? rawRole : 'operations';
    if (row.status !== undefined && row.is_active === undefined) {
      row.is_active = String(row.status).toLowerCase() === 'active';
    }
    if (row.password_hash && !String(row.password_hash).startsWith('$2')) {
      row.password_hash = bcrypt.hashSync(String(row.password_hash), 10);
    }
  }
  if (table === 'recycle_bin') {
    if (row.module_name && !row.module) row.module = row.module_name;
    if (row.deleted_record_id && !row.record_id) row.record_id = row.deleted_record_id;
    if (row.deleted_data_name && !row.record_name) row.record_name = row.deleted_data_name;
    if (row.deleted_by && !row.deleted_by_id) row.deleted_by_id = row.deleted_by;
    if (row.deletion_status && !row.status) row.status = row.deletion_status;
    if (!row.deleted_by_name) row.deleted_by_name = 'Administrator';
    if (!row.deleted_by_role) row.deleted_by_role = 'admin';
  }
  if (table === 'products') {
    if (row.category && !row.category_name) row.category_name = row.category;
    if (row.category_name && !row.category) row.category = row.category_name;
    if (row.subcategory && !row.subcategory_name) row.subcategory_name = row.subcategory;
    if (row.subcategory_name && !row.subcategory) row.subcategory = row.subcategory_name;
    if (row.barcode === null || row.barcode === undefined) row.barcode = '';
    if (row.image === null || row.image === undefined) row.image = '';
    if (row.description === null || row.description === undefined) row.description = '';
  }
  if (validCols.size === 0) return transformTableMediaRow(table, row, 'write');
  const mediaNormalized = transformTableMediaRow(table, row, 'write');
  const filtered: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(mediaNormalized)) {
    if (validCols.has(k) && v !== undefined) {
      filtered[k] = v;
    }
  }
  return filtered;
}

export async function POST(
  req: Request,
  context: { params: Promise<{ table: string }> }
) {
  try {
    const { table } = await context.params;
    if (!ALLOWED_TABLES.has(table)) {
      return jsonCors({ data: null, error: { message: `Table ${table} is not allowed` } }, { status: 400 });
    }

    const body = await req.json();
    const {
      op = 'select',
      columns = '*',
      filters = [],
      orders = [],
      limitVal = null,
      rangeVal = null,
      payload = null,
      onConflict = 'id',
      single = false,
    } = body || {};

    const whereParts: string[] = [];
    const params: unknown[] = [];

    for (const f of filters as Array<{ type: string; col: string; val?: unknown }>) {
      if (!f || !f.col) continue;
      const colSql = safeCol(f.col);
      if (f.type === 'eq') {
        params.push(f.val);
        whereParts.push(`${colSql} = $${params.length}`);
      } else if (f.type === 'neq') {
        params.push(f.val);
        whereParts.push(`${colSql} <> $${params.length}`);
      } else if (f.type === 'ilike') {
        params.push(f.val);
        whereParts.push(`${colSql}::text ILIKE $${params.length}`);
      } else if (f.type === 'gte') {
        params.push(f.val);
        whereParts.push(`${colSql} >= $${params.length}`);
      } else if (f.type === 'lte') {
        params.push(f.val);
        whereParts.push(`${colSql} <= $${params.length}`);
      } else if (f.type === 'in' && Array.isArray(f.val) && f.val.length > 0) {
        params.push(f.val);
        whereParts.push(`${colSql} = ANY($${params.length})`);
      } else if (f.type === 'not_is_null') {
        whereParts.push(`${colSql} IS NOT NULL`);
      } else if (f.type === 'not_like') {
        params.push(f.val);
        whereParts.push(`${colSql}::text NOT LIKE $${params.length}`);
      } else if (f.type === 'or' && typeof f.val === 'string') {
        const clauses = f.val.split(',').map((s) => s.trim()).filter(Boolean);
        const orParts: string[] = [];
        for (const clause of clauses) {
          const firstDot = clause.indexOf('.');
          const secondDot = firstDot >= 0 ? clause.indexOf('.', firstDot + 1) : -1;
          if (firstDot <= 0 || secondDot <= firstDot + 1) continue;
          const oCol = safeCol(clause.slice(0, firstDot));
          const oOp = clause.slice(firstDot + 1, secondDot).toLowerCase();
          const oVal = clause.slice(secondDot + 1);
          if (oOp === 'like') {
            params.push(oVal);
            orParts.push(`${oCol}::text LIKE $${params.length}`);
          } else if (oOp === 'ilike') {
            params.push(oVal);
            orParts.push(`${oCol}::text ILIKE $${params.length}`);
          } else if (oOp === 'eq') {
            params.push(oVal);
            orParts.push(`${oCol} = $${params.length}`);
          } else if (oOp === 'neq') {
            params.push(oVal);
            orParts.push(`${oCol} <> $${params.length}`);
          }
        }
        if (orParts.length > 0) {
          whereParts.push(`(${orParts.join(' OR ')})`);
        }
      }
    }

    const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';

    if (op === 'select') {
      let selectSql = '*';
      if (columns && columns !== '*') {
        const cols = String(columns)
          .split(',')
          .map((c) => c.trim())
          .filter((c) => c && !c.includes('('));
        if (cols.length > 0) {
          selectSql = cols.map((c) => (c === '*' ? '*' : safeCol(c))).join(', ');
        }
      }
      const orderSql =
        Array.isArray(orders) && orders.length > 0
          ? `ORDER BY ${orders.map((o: { col: string; ascending?: boolean }) => `${safeCol(o.col)} ${o.ascending === false ? 'DESC' : 'ASC'}`).join(', ')}`
          : '';
      let limitSql = '';
      if (rangeVal && Array.isArray(rangeVal) && rangeVal.length === 2) {
        const [from, to] = rangeVal;
        const count = Math.max(1, Number(to) - Number(from) + 1);
        limitSql = `LIMIT ${count} OFFSET ${Math.max(0, Number(from))}`;
      } else if (limitVal) {
        limitSql = `LIMIT ${Math.max(1, Number(limitVal))}`;
      }

      const res = await query(`SELECT ${selectSql} FROM "${table}" ${whereSql} ${orderSql} ${limitSql}`, params);
      const resolvedRows = res.rows.map((r) => transformTableMediaRow(table, r as Record<string, unknown>, 'read'));
      return jsonCors({
        data: single ? (resolvedRows[0] || null) : resolvedRows,
        error: null,
        count: res.rowCount,
      });
    }

    if (op === 'insert' || op === 'upsert') {
      const rows = Array.isArray(payload) ? payload : [payload];
      if (rows.length === 0 || !rows[0]) {
        return jsonCors({ data: [], error: null });
      }
      const validCols = await getTableColumns(table);
      const inserted: unknown[] = [];
      for (const rawRow of rows) {
        const row = normalizeRowForTable(table, rawRow as Record<string, unknown>, validCols);
        const keys = Object.keys(row);
        if (keys.length === 0) continue;
        const colsSql = keys.map(safeCol).join(', ');
        const vals = keys.map((k) => {
          const v = row[k];
          return v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
        });
        const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
        let conflictSql = '';
        if (op === 'upsert') {
          const conflictCol = safeCol(onConflict || 'id');
          const updateSet = keys
            .filter((k) => k !== (onConflict || 'id'))
            .map((k) => `${safeCol(k)} = EXCLUDED.${safeCol(k)}`)
            .join(', ');
          conflictSql = updateSet
            ? `ON CONFLICT (${conflictCol}) DO UPDATE SET ${updateSet}`
            : `ON CONFLICT (${conflictCol}) DO NOTHING`;
        }
        try {
          const res = await query(
            `INSERT INTO "${table}" (${colsSql}) VALUES (${placeholders}) ${conflictSql} RETURNING *`,
            vals
          );
          if (res.rows[0]) inserted.push(res.rows[0]);
        } catch (pgErr: unknown) {
          const code = (pgErr as { code?: string })?.code;
          if (op === 'upsert' && code === '23505' && (table === 'categories' || table === 'brands') && row.name) {
            const updKeys = keys.filter((k) => k !== 'id' && k !== 'name' && k !== 'slug');
            let matchedExisting = false;
            if (updKeys.length > 0) {
              const updVals = updKeys.map((k) => {
                const v = row[k];
                return v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
              });
              const updSet = updKeys.map((k, idx) => `${safeCol(k)} = $${idx + 1}`).join(', ');
              const updRes = await query(
                `UPDATE "${table}" SET ${updSet} WHERE LOWER(name) = LOWER($${updKeys.length + 1}) RETURNING *`,
                [...updVals, String(row.name)]
              );
              if (updRes.rows[0]) {
                inserted.push(updRes.rows[0]);
                matchedExisting = true;
              }
            }
            if (!matchedExisting) {
              // Slug collision on a different brand/category name — disambiguate slug and retry
              const retryRow: Record<string, unknown> = {
                ...row,
                slug: `${String(row.slug || 'item')}-${Math.random().toString(36).slice(2, 6)}`,
              };
              const retryKeys = Object.keys(retryRow);
              const retryColsSql = retryKeys.map(safeCol).join(', ');
              const retryVals = retryKeys.map((k) => {
                const v = retryRow[k];
                return v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
              });
              const retryPlaceholders = retryKeys.map((_, i) => `$${i + 1}`).join(', ');
              const retryRes = await query(
                `INSERT INTO "${table}" (${retryColsSql}) VALUES (${retryPlaceholders}) ${conflictSql} RETURNING *`,
                retryVals
              );
              if (retryRes.rows[0]) inserted.push(retryRes.rows[0]);
            }
          } else if (table === 'products' && code === '23503') {
            // Foreign key fallback: brand_id or category_id may not match a UUID/PK row; clear FK and rely on brand_name/category_name
            const retryRow: Record<string, unknown> = { ...row, brand_id: null, category_id: null };
            const retryKeys = Object.keys(retryRow);
            const retryColsSql = retryKeys.map(safeCol).join(', ');
            const retryVals = retryKeys.map((k) => {
              const v = retryRow[k];
              return v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
            });
            const retryPlaceholders = retryKeys.map((_, i) => `$${i + 1}`).join(', ');
            const retryRes = await query(
              `INSERT INTO "${table}" (${retryColsSql}) VALUES (${retryPlaceholders}) ${conflictSql} RETURNING *`,
              retryVals
            );
            if (retryRes.rows[0]) inserted.push(retryRes.rows[0]);
          } else {
            throw pgErr;
          }
        }
      }
      const resolvedInserted = inserted.map((r) => transformTableMediaRow(table, r as Record<string, unknown>, 'read'));
      return jsonCors({ data: single ? (resolvedInserted[0] || null) : resolvedInserted, error: null });
    }

    if (op === 'update' && payload && typeof payload === 'object') {
      const validCols = await getTableColumns(table);
      const filteredPayload = normalizeRowForTable(table, payload as Record<string, unknown>, validCols);
      const keys = Object.keys(filteredPayload);
      if (keys.length === 0) {
        return jsonCors({ data: single ? null : [], error: null });
      }
      const setParts: string[] = [];
      const setParams: unknown[] = [];
      keys.forEach((k) => {
        const v = filteredPayload[k];
        setParams.push(v !== null && typeof v === 'object' ? JSON.stringify(v) : v);
        setParts.push(`${safeCol(k)} = $${setParams.length}`);
      });
      const shiftedWhere = whereParts
        .map((w) => w.replace(/\$(\d+)/g, (_, n) => `$${Number(n) + setParams.length}`))
        .join(' AND ');
      const fullWhere = shiftedWhere ? `WHERE ${shiftedWhere}` : '';
      const res = await query(
        `UPDATE "${table}" SET ${setParts.join(', ')} ${fullWhere} RETURNING *`,
        [...setParams, ...params]
      );
      const resolvedUpdated = res.rows.map((r) => transformTableMediaRow(table, r as Record<string, unknown>, 'read'));
      return jsonCors({ data: single ? (resolvedUpdated[0] || null) : resolvedUpdated, error: null });
    }

    if (op === 'delete') {
      const res = await query(`DELETE FROM "${table}" ${whereSql} RETURNING *`, params);
      const keysToDelete = res.rows.flatMap((r) => collectS3KeysFromRow(table, r as Record<string, unknown>));
      if (keysToDelete.length > 0) {
        deleteKeysFromS3(keysToDelete).catch((err) =>
          console.warn(`Non-fatal: failed to delete S3 objects for ${table}:`, err)
        );
      }
      const resolvedDeleted = res.rows.map((r) => transformTableMediaRow(table, r as Record<string, unknown>, 'read'));
      return jsonCors({ data: resolvedDeleted, error: null });
    }

    return jsonCors({ data: null, error: { message: `Unsupported op: ${op}` } }, { status: 400 });
  } catch (err) {
    return jsonCors(
      { data: null, error: { message: err instanceof Error ? err.message : 'PostgreSQL query error' } },
      { status: 500 }
    );
  }
}
