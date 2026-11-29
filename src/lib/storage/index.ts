import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Present only when the app is built with Supabase settings; otherwise the app stores data in this browser. */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

export { createLocalAdapter } from './local';
export { createSupabaseAdapter } from './supabase';
export type { StorageAdapter } from './adapter';
