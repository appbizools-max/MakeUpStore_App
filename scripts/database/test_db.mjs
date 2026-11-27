import dns from 'node:dns';
dns.setDefaultResultOrder('ipv4first');

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://mlhlpslhrvwjasbttghw.supabase.co';
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1saGxwc2xocnZ3amFzYnR0Z2h3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk1MzQ1NzQsImV4cCI6MjEwNTExMDU3NH0.UwI73FLqf2SxItqjj_IAxf1PN6lLkMrUSHxZpOunQHc';

const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function testConn() {
  const { data, error } = await supabaseAdmin.from('categories').select('id, name, image');
  if (error) console.error('Error:', error);
  else console.log('Categories count:', data.length, 'Data:', data);
}

testConn();
