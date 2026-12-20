import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';

// ลิงก์ในอีเมลพากลับมาที่นี่ แลกรหัสเป็น session แล้วกลับหน้าแรก (ไม่พาไป /admin)
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  if (code) {
    const supabase = await createServerSupabase();
    await supabase.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL('/', url.origin));
}
