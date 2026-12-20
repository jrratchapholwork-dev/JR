import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, authConfig, verifySessionToken } from '@/lib/auth/token';

// /admin: ไม่ใช่ admin -> ส่งหน้า 404 ธรรมดาตั้งแต่ด่านแรก (หน้าตาเหมือนหน้าที่ไม่มีอยู่จริงทุกอย่าง)
// หน้า/ปุ่มใน /admin ยังเช็กสิทธิ์ซ้ำฝั่งเซิร์ฟเวอร์อีกชั้น
export async function middleware(request: NextRequest) {
  const p = request.nextUrl.pathname;
  if (p !== '/admin' && !p.startsWith('/admin/')) return NextResponse.next();
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const ok = await verifySessionToken(token, authConfig(process.env), new Date());
  if (!ok) return NextResponse.rewrite(new URL('/_not-found-page', request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ['/admin', '/admin/:path*'],
};
