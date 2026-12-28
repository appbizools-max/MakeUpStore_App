import { apiRequest, API_BASE_URL } from './api';

export const SUPABASE_URL = API_BASE_URL;
export const SUPABASE_ANON_KEY = 'postgresql-api-mode';

// Drop-in PostgreSQL query client for the mobile app (routes all queries through /api/pg/*)
class MobilePgQueryBuilder {
  constructor(table) {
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
  eq(col, val) {
    this.state.filters.push({ type: 'eq', col, val });
    return this;
  }
  neq(col, val) {
    this.state.filters.push({ type: 'neq', col, val });
    return this;
  }
  ilike(col, val) {
    this.state.filters.push({ type: 'ilike', col, val });
    return this;
  }
  gte(col, val) {
    this.state.filters.push({ type: 'gte', col, val });
    return this;
  }
  lte(col, val) {
    this.state.filters.push({ type: 'lte', col, val });
    return this;
  }
  in(col, val) {
    this.state.filters.push({ type: 'in', col, val });
    return this;
  }
  not(col, op, val) {
    if (op === 'is' && val === null) {
      this.state.filters.push({ type: 'not_is_null', col });
    } else if (op === 'like') {
      this.state.filters.push({ type: 'not_like', col, val });
    }
    return this;
  }
  or(expr) {
    if (expr && typeof expr === 'string') {
      this.state.filters.push({ type: 'or', col: '_or', val: expr });
    }
    return this;
  }
  order(col, opts) {
    this.state.orders.push({ col, ascending: opts?.ascending !== false });
    return this;
  }
  limit(n) {
    this.state.limitVal = n;
    return this;
  }
  range(from, to) {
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

  async execute() {
    try {
      const json = await apiRequest(`/api/pg/${encodeURIComponent(this.table)}`, {
        method: 'POST',
        body: this.state,
      });
      return json || { data: null, error: null };
    } catch (err) {
      return {
        data: null,
        error: { message: err instanceof Error ? err.message : 'Network error' },
      };
    }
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
    return new MobilePgQueryBuilder(table);
  },
  channel() {
    return {
      on() { return this; },
      subscribe() { return this; },
    };
  },
  removeChannel() {},
  auth: {
    async getSession() { return { data: { session: null }, error: null }; },
    async signOut() { return { error: null }; },
  },
  storage: {
    from() {
      return {
        async upload() { return { data: null, error: { message: 'Local storage fallback' } }; },
        getPublicUrl(path) { return { data: { publicUrl: path } }; },
      };
    },
  },
};

export default supabase;
