'use server';

import { headers } from 'next/headers';
import { createServerSupabase } from '@/lib/supabase/server';

export async function sendMagicLink(_prev: { message: string } | null, fd: FormData) {
  const email = String(fd.get('email') ?? '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { message: 'อีเมลไม่ถูกต้อง' };
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`;
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${origin}/auth/callback` } });
  // ตอบเหมือนกันทุกกรณี ไม่บอกว่าอีเมลนี้มีสิทธิ์อะไร
  if (error) return { message: 'ส่งลิงก์ไม่สำเร็จ ลองใหม่อีกครั้ง' };
  return { message: 'ส่งลิงก์ล็อกอินไปที่อีเมลแล้ว เปิดอีเมลแล้วกดลิงก์ได้เลย' };
}
