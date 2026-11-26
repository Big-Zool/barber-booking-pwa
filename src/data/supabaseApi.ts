import type { DataApi } from './api';
import { ApiError } from './types';

/** Placeholder until phase 10 wires the real adapter. */
export function createSupabaseApi(_url: string, _key: string): DataApi {
  throw new ApiError('unknown', 'Supabase adapter not built yet');
}
