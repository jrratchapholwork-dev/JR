// ด่านแรก (middleware): /admin สำหรับคนที่ไม่ใช่ admin = หน้า 404 ธรรมดา
import { test, expect, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';
import { SESSION_COOKIE, authConfig, createSessionToken } from '@/lib/auth/token';

const ENV = { ADMIN_EMAIL: 'boss@example.com', ADMIN_PASSWORD: 'correct-horse-battery', SESSION_SECRET: 'x'.repeat(40) };
const rewrite = (r: Response) => r.headers.get('x-middleware-rewrite') ?? '';

function setEnv() {
  Object.assign(process.env, ENV);
}
afterEach(() => {
  for (const k of Object.keys(ENV)) delete process.env[k];
});

function req(path: string, token?: string) {
  const r = new NextRequest('http://localhost' + path);
  if (token) r.cookies.set(SESSION_COOKIE, token);
  return r;
}

test('ยังไม่ได้ตั้งค่าลับ -> /admin เป็น 404 แม้มี cookie', async () => {
  const token = await createSessionToken(authConfig(ENV)!, new Date());
  expect(rewrite(await middleware(req('/admin', token)))).toContain('/_not-found-page');
});

test('ไม่ได้ล็อกอิน / cookie ปลอม -> 404', async () => {
  setEnv();
  expect(rewrite(await middleware(req('/admin')))).toContain('/_not-found-page');
  expect(rewrite(await middleware(req('/admin/x', 'v1.9999999999.' + 'a'.repeat(64))))).toContain('/_not-found-page');
});

test('admin -> เข้าได้ / หน้าอื่นไม่โดนบล็อก', async () => {
  setEnv();
  const token = await createSessionToken(authConfig(ENV)!, new Date());
  expect(rewrite(await middleware(req('/admin', token)))).toBe('');
  expect(rewrite(await middleware(req('/')))).toBe('');
  expect(rewrite(await middleware(req('/administrator')))).toBe('');
});
