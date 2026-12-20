import 'server-only';
import { createServerSupabase } from '../supabase/server';

/** อีเมลของคนที่ล็อกอินอยู่ (ตรวจกับ Supabase จริงทุกครั้ง ไม่เชื่อ cookie อย่างเดียว) */
export async function getCurrentUserEmail(): Promise<string | null> {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) return null;
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    return data.user.email ?? null;
  } catch {
    return null;
  }
}
