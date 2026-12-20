'use server';

import { revalidatePath } from 'next/cache';
import { assertAdminAction } from '@/lib/auth/admin';
import { supabaseRpc } from '@/lib/db/supabase';
import { handleLiveCheck, handleSaveManualSource, type ActionState } from '@/lib/admin/handlers';

export async function runLiveCheckAction(_prev: ActionState, _fd: FormData): Promise<ActionState> {
  const res = await handleLiveCheck({ isAdmin: assertAdminAction, rpc: supabaseRpc() });
  revalidatePath('/admin');
  return res;
}

export async function saveManualSourceAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const res = await handleSaveManualSource(fd, { isAdmin: assertAdminAction, rpc: supabaseRpc() });
  if (res?.ok) revalidatePath('/admin');
  return res;
}
