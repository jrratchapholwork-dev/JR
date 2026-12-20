import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { isAdminEmail } from '@/lib/auth/isAdminEmail';

// 1) ต่ออายุ session ล็อกอินของ Supabase ทุกครั้งที่เปิดหน้า
// 2) /admin: ไม่ใช่ admin -> ส่งหน้า 404 ธรรมดาตั้งแต่ด่านแรก (หน้าตาเหมือนหน้าที่ไม่มีอยู่จริงทุกอย่าง)
//    หน้า/ปุ่มใน /admin ยังเช็กสิทธิ์ซ้ำฝั่งเซิร์ฟเวอร์อีกชั้น
export async function middleware(request: NextRequest) {
  const isAdminPath = request.nextUrl.pathname === '/admin' || request.nextUrl.pathname.startsWith('/admin/');
  const notFound = () => NextResponse.rewrite(new URL('/_not-found-page', request.url));

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
    return isAdminPath ? notFound() : NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getUser();

  if (isAdminPath && !isAdminEmail(data.user?.email, process.env.ADMIN_EMAIL)) {
    const res = notFound();
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/cron).*)'],
};
