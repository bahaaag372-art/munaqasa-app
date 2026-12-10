import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://ctwrfyvtfuiswhhsqtyl.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0d3JmeXZ0ZnVpc3doaHNxdHlsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwNjc1NTUsImV4cCI6MjExMTY0MzU1NX0.2SAgvCb3qMo-k_ClbLDaz_8CU7iF5sx7kLYUi_kYs0Y';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

function resolveConfigValue(candidate: string | undefined, fallback: string): string {
  const trimmed = candidate?.trim();
  if (!trimmed || trimmed.startsWith('MY_') || trimmed === 'undefined' || trimmed === 'null') {
    return fallback;
  }
  return trimmed;
}

export const SUPABASE_URL = resolveConfigValue(
  env.VITE_SUPABASE_URL,
  DEFAULT_SUPABASE_URL
);

export const SUPABASE_ANON_KEY = resolveConfigValue(
  env.VITE_SUPABASE_ANON_KEY,
  DEFAULT_SUPABASE_ANON_KEY
);

export const STORAGE_BUCKETS = {
  REQUEST_IMAGES: 'request-images',
  AD_BANNERS: 'ad-banners',
  PAYMENT_RECEIPTS: 'payment-receipts',
} as const;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});
