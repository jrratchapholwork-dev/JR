'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { dbRpc } from '@/lib/db/neon';
import { handleLogin } from '@/lib/auth/login';
import { SESSION_COOKIE, SESSION_DAYS } from '@/lib/auth/token';

export async function loginAction(_prev: { message: string } | null, fd: FormData) {
  let res;
  try {
    res = await handleLogin(fd, { rpc: dbRpc(), env: process.env });
  } catch {
    return { message: 'ระบบขัดข้อง ลองใหม่อีกครั้ง' };
  }
  if (!res.ok) return { message: res.message };
  (await cookies()).set(SESSION_COOKIE, res.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return { message: res.message };
}

export async function logoutAction() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/');
}
