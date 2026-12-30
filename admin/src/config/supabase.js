const getApiBase = () => {
  if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_URL) {
    return String(import.meta.env.VITE_API_URL).replace(/\/$/, '');
  }
  if (typeof process !== 'undefined' && process.env && process.env.VITE_API_URL) {
    return String(process.env.VITE_API_URL).replace(/\/$/, '');
  }
  return 'http://localhost:3000';
};

let backendOfflineUntil = 0;

class PgQueryBuilder {
  constructor(table) {
    this.table = table;
    this._execPromise = null;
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
  insert(payload) {
    this.state.op = 'insert';
    this.state.payload = payload;
    return this;
  }
  update(payload) {
    this.state.op = 'update';
    this.state.payload = payload;
    return this;
  }
  upsert(payload, opts) {
    this.state.op = 'upsert';
    this.state.payload = payload;
    if (opts?.onConflict) this.state.onConflict = opts.onConflict;
    return this;
  }
  delete() {
    this.state.op = 'delete';
    return this;
  }
  eq(col, val) { this.state.filters.push({ type: 'eq', col, val }); return this; }
  neq(col, val) { this.state.filters.push({ type: 'neq', col, val }); return this; }
  ilike(col, val) { this.state.filters.push({ type: 'ilike', col, val }); return this; }
  gte(col, val) { this.state.filters.push({ type: 'gte', col, val }); return this; }
  lte(col, val) { this.state.filters.push({ type: 'lte', col, val }); return this; }
  in(col, val) { this.state.filters.push({ type: 'in', col, val }); return this; }
  not(col, op, val) {
    if (op === 'is' && val === null) this.state.filters.push({ type: 'not_is_null', col });
    else if (op === 'like') this.state.filters.push({ type: 'not_like', col, val });
    return this;
  }
  or() { return this; }
  order(col, opts) {
    this.state.orders.push({ col, ascending: opts?.ascending !== false });
    return this;
  }
  limit(n) { this.state.limitVal = n; return this; }
  range(from, to) { this.state.rangeVal = [from, to]; return this; }
  single() { this.state.single = true; return this; }
  maybeSingle() { this.state.single = true; return this; }

  execute() {
    if (this._execPromise) return this._execPromise;
    this._execPromise = (async () => {
      if (Date.now() < backendOfflineUntil) {
        return { data: null, error: { message: 'PostgreSQL API offline (cooldown)' } };
      }
      try {
        const res = await fetch(`${getApiBase()}/api/pg/${encodeURIComponent(this.table)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.state),
        });
        const json = await res.json().catch(() => ({ data: null, error: { message: `HTTP ${res.status}` } }));
        return json;
      } catch (err) {
        backendOfflineUntil = Date.now() + 10000;
        return { data: null, error: { message: err?.message || 'PostgreSQL API unreachable' } };
      }
    })();
    return this._execPromise;
  }

  then(onfulfilled, onrejected) {
    return this.execute().then(onfulfilled, onrejected);
  }

  catch(onrejected) {
    return this.execute().catch(onrejected);
  }

  finally(onfinally) {
    return this.execute().finally(onfinally);
  }
}

export const supabase = {
  from(table) {
    return new PgQueryBuilder(table);
  },
  channel() {
    return { on() { return this; }, subscribe() { return this; } };
  },
  removeChannel() {},
  storage: {
    async listBuckets() { return { data: [], error: null }; },
    from() {
      return {
        async upload() { return { data: null, error: { message: 'Local storage fallback' } }; },
        getPublicUrl(path) { return { data: { publicUrl: path } }; },
        async createSignedUrl(path) { return { data: { signedUrl: path }, error: null }; },
      };
    },
  },
};

export const supabaseAdmin = supabase;
export default supabase;
