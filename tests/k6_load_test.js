/**
 * Salbeau Distributed Staging Load Test (k6)
 * Run against staging/production-tier Supabase + PgBouncer infrastructure:
 *   k6 run -e SUPABASE_URL=https://<ref>.supabase.co -e SUPABASE_ANON_KEY=<key> tests/k6_load_test.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 100 },
    { duration: '1m', target: 500 },
    { duration: '1m', target: 1000 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.001'], // < 0.1% API error rate
    'http_req_duration{endpoint:home}': ['p(95)<1000'],
    'http_req_duration{endpoint:standard}': ['p(95)<500'],
    'http_req_duration{endpoint:search}': ['p(95)<800'],
  },
};

const BASE_URL = __ENV.SUPABASE_URL;
const ANON_KEY = __ENV.SUPABASE_ANON_KEY;

export default function () {
  const headers = {
    apikey: ANON_KEY,
    Authorization: `Bearer ${ANON_KEY}`,
  };

  // 1. Parallel Home API batch
  const homeResponses = http.batch([
    ['GET', `${BASE_URL}/rest/v1/categories?select=id,name,sort_order&order=sort_order.asc`, null, { headers, tags: { endpoint: 'standard' } }],
    ['GET', `${BASE_URL}/rest/v1/brands?select=id,name,enabled&id=not.like.app_%25`, null, { headers, tags: { endpoint: 'standard' } }],
    ['GET', `${BASE_URL}/rest/v1/products?select=id,name,brand_name,category,mrp,general_price,image&order=created_at.desc&limit=30`, null, { headers, tags: { endpoint: 'home' } }],
  ]);

  homeResponses.forEach((res) => {
    check(res, { 'home status 200': (r) => r.status === 200 });
  });

  // 2. Search API
  const searchRes = http.get(
    `${BASE_URL}/rest/v1/products?select=id,name,brand_name,mrp,general_price,image&name=ilike.*lip*&limit=20`,
    { headers, tags: { endpoint: 'search' } }
  );
  check(searchRes, { 'search status 200': (r) => r.status === 200 });

  sleep(1);
}
