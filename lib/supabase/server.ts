import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';

/** client สำหรับระบบล็อกอิน (ใช้ anon key + cookie ของผู้ใช้) */
export async function createServerSupabase() {
  const cookieStore = await cookies();
  return createServerClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // เรียกจาก server component ตั้ง cookie ไม่ได้ — middleware จะต่ออายุให้
        }
      },
    },
  });
}
