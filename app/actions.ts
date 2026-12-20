'use server';

import { supabaseRpc } from '@/lib/db/supabase';
import { liveSearch, type LiveSearchState } from '@/lib/search/liveSearch';

export async function liveSearchAction(_prev: LiveSearchState, fd: FormData): Promise<LiveSearchState> {
  return liveSearch(String(fd.get('q') ?? ''), { rpc: supabaseRpc() });
}
