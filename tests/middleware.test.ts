// ด่านแรก (middleware): /admin สำหรับคนที่ไม่ใช่ admin = หน้า 404 ธรรมดา
import { test, expect, vi, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const user = vi.hoisted(() => ({ email: null as string | null }));
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: user.email ? { email: user.email } : null } }) } }),
}));

import { middleware } from '@/middleware';

const rewrite = (r: Response) => r.headers.get('x-middleware-rewrite') ?? '';

afterEach(() => {
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;
  delete process.env.ADMIN_EMAIL;
  user.email = null;
});

function setEnv() {
  process.env.SUPABASE_URL = 'https://x.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'anon';
  process.env.ADMIN_EMAIL = 'boss@example.com';
}

test('ยังไม่ได้ตั้งค่า Supabase -> /admin เป็น 404', async () => {
  const r = await middleware(new NextRequest('http://localhost/admin'));
  expect(rewrite(r)).toContain('/_not-found-page');
});

test('ไม่ได้ล็อกอิน / ล็อกอินด้วยอีเมลอื่น -> 404', async () => {
  setEnv();
  expect(rewrite(await middleware(new NextRequest('http://localhost/admin')))).toContain('/_not-found-page');
  user.email = 'other@example.com';
  expect(rewrite(await middleware(new NextRequest('http://localhost/admin/x')))).toContain('/_not-found-page');
});

test('admin -> เข้าได้ / หน้าอื่นไม่โดนบล็อก', async () => {
  setEnv();
  user.email = 'BOSS@example.com';
  expect(rewrite(await middleware(new NextRequest('http://localhost/admin')))).toBe('');
  user.email = null;
  expect(rewrite(await middleware(new NextRequest('http://localhost/')))).toBe('');
  expect(rewrite(await middleware(new NextRequest('http://localhost/administrator')))).toBe('');
});
