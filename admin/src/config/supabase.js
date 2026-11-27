import { createClient } from '@supabase/supabase-js';

const getEnv = (key, fallback) => {
  if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[key]) {
    return import.meta.env[key];
  }
  if (typeof process !== 'undefined' && process.env && process.env[key]) {
    return process.env[key];
  }
  return fallback;
};

const SUPABASE_URL = getEnv('VITE_SUPABASE_URL', 'https://mlhlpslhrvwjasbttghw.supabase.co');
const SUPABASE_ANON_KEY = getEnv('VITE_SUPABASE_ANON_KEY', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1saGxwc2xocnZ3amFzYnR0Z2h3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk1MzQ1NzQsImV4cCI6MjEwNTExMDU3NH0.UwI73FLqf2SxItqjj_IAxf1PN6lLkMrUSHxZpOunQHc');

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storageKey: 'salbeau-admin-auth-token',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});

// Backward-compatible safe alias for admin services without exposing service_role key to browser
export const supabaseAdmin = supabase;
export default supabase;
