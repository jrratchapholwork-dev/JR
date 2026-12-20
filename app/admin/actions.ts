'use server';

import { revalidatePath } from 'next/cache';
import { assertAdminAction } from '@/lib/auth/admin';
import { dbRpc } from '@/lib/db/neon';
import { handleLiveCheck, handleSaveManualSource, type ActionState } from '@/lib/admin/handlers';

export async function runLiveCheckAction(_prev: ActionState, _fd: FormData): Promise<ActionState> {
  const res = await handleLiveCheck({ isAdmin: assertAdminAction, rpc: dbRpc() });
  revalidatePath('/admin');
  return res;
}

export async function saveManualSourceAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const res = await handleSaveManualSource(fd, { isAdmin: assertAdminAction, rpc: dbRpc() });
  if (res?.ok) revalidatePath('/admin');
  return res;
}
