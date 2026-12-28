// Drop-in PostgreSQL query client compatible with the existing admin/ codebase
let syncBroadcastTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleCatalogSyncBroadcast(table: string, op: string) {
  if (syncBroadcastTimer) clearTimeout(syncBroadcastTimer);
  syncBroadcastTimer = setTimeout(() => {
    const ts = String(Date.now());
    try { localStorage.setItem('salbeau_catalog_sync_ts', ts); } catch { /* ignore */ }
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('salbeau_catalog_sync');
        ch.postMessage({ table, op, ts });
        ch.close();
      }
    } catch { /* ignore */ }
  }, 400);
}

class PgQueryBuilder {
  private table: string;
  private state: {
    op: 'select' | 'insert' | 'update' | 'upsert' | 'delete';
    columns: string;
    filters: Array<{ type: string; col: string; val?: unknown }>;
    orders: Array<{ col: string; ascending: boolean }>;
    limitVal: number | null;
    rangeVal: [number, number] | null;
    payload: unknown;
    onConflict: string;
    single: boolean;
  };

  constructor(table: string) {
    this.table = table;
    this.state = {
      op: 'select',
      columns: '*',
      filters: [],
      orders: [],
      limitVal: null,
      rangeVal: null,
      payload: null,
      onConflict: 'id',
      single: false,
    };
  }

  select(columns = '*') {
    if (this.state.op === 'select') this.state.columns = columns;
    return this;
  }
  insert(payload: unknown) {
    this.state.op = 'insert';
    this.state.payload = payload;
    return this;
  }
  update(payload: unknown) {
    this.state.op = 'update';
    this.state.payload = payload;
    return this;
  }
  upsert(payload: unknown, opts?: { onConflict?: string }) {
    this.state.op = 'upsert';
    this.state.payload = payload;
    if (opts?.onConflict) this.state.onConflict = opts.onConflict;
    return this;
  }
  delete() {
    this.state.op = 'delete';
    return this;
  }
  eq(col: string, val: unknown) {
    this.state.filters.push({ type: 'eq', col, val });
    return this;
  }
  neq(col: string, val: unknown) {
    this.state.filters.push({ type: 'neq', col, val });
    return this;
  }
  ilike(col: string, val: unknown) {
    this.state.filters.push({ type: 'ilike', col, val });
    return this;
  }
  gte(col: string, val: unknown) {
    this.state.filters.push({ type: 'gte', col, val });
    return this;
  }
  lte(col: string, val: unknown) {
    this.state.filters.push({ type: 'lte', col, val });
    return this;
  }
  in(col: string, val: unknown[]) {
    this.state.filters.push({ type: 'in', col, val });
    return this;
  }
  not(col: string, op: string, val: unknown) {
    if (op === 'is' && val === null) {
      this.state.filters.push({ type: 'not_is_null', col });
    } else if (op === 'like') {
      this.state.filters.push({ type: 'not_like', col, val });
    }
    return this;
  }
  or(expr: string) {
    if (expr && typeof expr === 'string') {
      this.state.filters.push({ type: 'or', col: '_or', val: expr });
    }
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.state.orders.push({ col, ascending: opts?.ascending !== false });
    return this;
  }
  limit(n: number) {
    this.state.limitVal = n;
    return this;
  }
  range(from: number, to: number) {
    this.state.rangeVal = [from, to];
    return this;
  }
  single() {
    this.state.single = true;
    return this;
  }
  maybeSingle() {
    this.state.single = true;
    return this;
  }

  private async execute() {
    try {
      const res = await fetch(`/api/pg/${encodeURIComponent(this.table)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.state),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return {
          data: null,
          error: { message: `PostgreSQL API returned HTTP ${res.status} (non-JSON response)` },
        };
      }
      const json = await res.json();
      if (!res.ok && !json?.error) {
        return {
          data: null,
          error: { message: `PostgreSQL API returned HTTP ${res.status}` },
        };
      }
      if (
        typeof window !== 'undefined' &&
        this.state.op !== 'select' &&
        !json?.error &&
        (this.table === 'products' ||
          this.table === 'categories' ||
          this.table === 'subcategories' ||
          this.table === 'brands' ||
          this.table === 'product_shades')
      ) {
        scheduleCatalogSyncBroadcast(this.table, this.state.op);
      }
      return json;
    } catch (err) {
      return { data: null, error: { message: err instanceof Error ? err.message : 'Network error' } };
    }
  }

  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?: ((value: unknown) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ) {
    return this.execute().then(onfulfilled, onrejected);
  }

  catch<TResult = never>(
    onrejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null
  ) {
    return this.execute().catch(onrejected);
  }

  finally(onfinally?: (() => void) | null) {
    return this.execute().finally(onfinally);
  }
}

export const pgClient = {
  from(table: string) {
    return new PgQueryBuilder(table);
  },
  channel() {
    return {
      on() { return this; },
      subscribe() { return this; },
    };
  },
  removeChannel() {},
  storage: {
    async listBuckets() {
      return { data: [], error: null };
    },
    from() {
      return {
        async upload() { return { data: null, error: { message: 'Use /api/storage/upload for S3 uploads' } }; },
        getPublicUrl(path: string) { return { data: { publicUrl: path } }; },
        async createSignedUrl(path: string, expiresIn = 900) {
          try {
            const clean = String(path || '').trim().replace(/^\/+/, '');
            if (clean.startsWith('b2b-kyc/') || clean.startsWith('delivery-proofs/')) {
              const res = await fetch(`/api/storage/private?key=${encodeURIComponent(clean)}&expiresIn=${encodeURIComponent(String(expiresIn))}`);
              const json = await res.json().catch(() => ({}));
              if (res.ok && json?.presignedUrl) {
                return { data: { signedUrl: json.presignedUrl }, error: null };
              }
              return { data: null, error: { message: json?.error || 'Failed to sign private URL' } };
            }
            return { data: { signedUrl: path }, error: null };
          } catch (err) {
            return { data: null, error: { message: err instanceof Error ? err.message : 'Signing failed' } };
          }
        },
        async remove(paths: string[]) {
          try {
            const res = await fetch('/api/storage/delete', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ keys: paths, urls: paths }),
            });
            const json = await res.json().catch(() => ({}));
            return { data: json.deletedKeys || [], error: res.ok ? null : { message: json.error || 'Delete failed' } };
          } catch (err) {
            return { data: null, error: { message: err instanceof Error ? err.message : 'Delete failed' } };
          }
        },
      };
    },
  },
};

export const supabase = pgClient;
export const supabaseAdmin = pgClient;
export default pgClient;
