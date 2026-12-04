import type { DataApi } from './api';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Real Supabase when both env vars exist, otherwise the localStorage mock. */
export const hasSupabase = Boolean(url && key);

let pending: Promise<DataApi> | null = null;

/** Both adapters are lazy chunks, so neither weighs on the first load. */
export function loadApi(): Promise<DataApi> {
  if (!pending) {
    pending = hasSupabase
      ? import('./supabaseApi').then((m) => m.createSupabaseApi(url!, key!))
      : import('./mockApi').then((m) => m.createMockApi());
    // a failed load (e.g. a file removed by a deploy) must not be remembered, or Retry can never work
    pending.catch(() => {
      pending = null;
    });
  }
  return pending;
}

export type { DataApi };
