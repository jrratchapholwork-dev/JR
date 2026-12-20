import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Rpc } from './rpc';

let admin: SupabaseClient | null = null;

/** client ฝั่งเซิร์ฟเวอร์ด้วย service role (ห้ามส่งไปฝั่ง browser เด็ดขาด) */
function serviceClient(): SupabaseClient {
  if (admin) return admin;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('ยังไม่ได้ตั้งค่า SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
  admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return admin;
}

export function supabaseRpc(): Rpc {
  return {
    async call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
      const { data, error } = await serviceClient().rpc(fn, args);
      if (error) throw new Error(`ฐานข้อมูลตอบกลับผิดพลาด (${fn}): ${error.message}`);
      return data as T;
    },
  };
}
