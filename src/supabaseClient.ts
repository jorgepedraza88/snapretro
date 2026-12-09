import { createClient } from '@supabase/supabase-js';

import type { Database } from '@/types/database';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl) {
  throw new Error('Missing env.VITE_SUPABASE_URL');
}

if (!supabaseKey) {
  throw new Error('Missing env.VITE_SUPABASE_ANON_KEY');
}

export const supabase = createClient<Database>(supabaseUrl, supabaseKey);

/**
 * URL and headers of an Edge Function (supabase/functions), for callers that cannot go through
 * `supabase.functions.invoke`, such as a streaming `useCompletion`.
 */
export function edgeFunctionRequest(name: string) {
  return {
    url: `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/${name}`,
    headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` }
  };
}
