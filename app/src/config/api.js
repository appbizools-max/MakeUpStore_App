import { storage } from '../utils/storage';

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:3000'
).replace(/\/$/, '');

export const IS_POSTGRES_API_MODE = Boolean(process.env.EXPO_PUBLIC_API_URL);
export const API_JWT_STORAGE_KEY = 'salbeau_api_jwt';

export async function apiRequest(path, { method = 'GET', body, timeoutMs = 25000 } = {}) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), timeoutMs);
  try {
    const token = storage.getSync(API_JWT_STORAGE_KEY) || (await storage.getItem(API_JWT_STORAGE_KEY).catch(() => null));
    const headers = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller?.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `HTTP ${res.status}`);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}
