// ล็อกอินด้วยอีเมล + รหัสผ่าน: ข้อความ error เหมือนกัน, ล็อกเมื่อผิดหลายครั้ง, บัตรผ่านปลอม/หมดอายุใช้ไม่ได้
import { describe, test, expect } from 'vitest';
import { freshDb } from './helpers/pg';
import { handleLogin, LOGIN_FAILED } from '@/lib/auth/login';
import { authConfig, createSessionToken, verifySessionToken, safeEqual, SESSION_DAYS } from '@/lib/auth/token';

const ENV = { ADMIN_EMAIL: 'Boss@Example.com ', ADMIN_PASSWORD: 'correct-horse-battery', SESSION_SECRET: 's'.repeat(40) };
const T0 = new Date('2026-12-20T10:00:00Z');
const at = (min: number) => () => new Date(T0.getTime() + min * 60_000);

function form(email: string, password: string) {
  const fd = new FormData();
  fd.set('email', email);
  fd.set('password', password);
  return fd;
}

describe('ค่าลับ', () => {
  test('ครบและยาวพอ -> ใช้ได้', () => {
    expect(authConfig(ENV)).toEqual({ email: 'boss@example.com', password: ENV.ADMIN_PASSWORD, secret: ENV.SESSION_SECRET });
  });
  test('ขาด/สั้นเกิน -> ปิดไว้ก่อน', () => {
    expect(authConfig({})).toBeNull();
    expect(authConfig({ ...ENV, ADMIN_EMAIL: '  ' })).toBeNull();
    expect(authConfig({ ...ENV, ADMIN_PASSWORD: 'short' })).toBeNull();
    expect(authConfig({ ...ENV, SESSION_SECRET: 'x'.repeat(31) })).toBeNull();
  });
  test('ตั้งค่าไม่ครบ -> ล็อกอินไม่ได้ แม้ใส่ถูก', async () => {
    const { rpc } = await freshDb();
    const r = await handleLogin(form('boss@example.com', 'short'), { rpc, env: { ...ENV, ADMIN_PASSWORD: 'short' } });
    expect(r).toEqual({ ok: false, message: LOGIN_FAILED });
  });
  test('safeEqual', async () => {
    expect(await safeEqual('abc', 'abc', 'k')).toBe(true);
    expect(await safeEqual('abc', 'abd', 'k')).toBe(false);
    expect(await safeEqual('', 'abc', 'k')).toBe(false);
  });
});

describe('ล็อกอิน', () => {
  test('ถูก -> ได้บัตรผ่าน (อีเมลตัวพิมพ์ใหญ่/ช่องว่างก็ได้)', async () => {
    const { rpc } = await freshDb();
    const r = await handleLogin(form('  BOSS@example.com', ENV.ADMIN_PASSWORD), { rpc, env: ENV, now: at(0) });
    expect(r.ok).toBe(true);
    if (r.ok) expect(await verifySessionToken(r.token, authConfig(ENV), T0)).toBe(true);
  });

  test('อีเมลผิดกับรหัสผิด ได้ข้อความเดียวกัน', async () => {
    const { rpc } = await freshDb();
    const a = await handleLogin(form('other@example.com', ENV.ADMIN_PASSWORD), { rpc, env: ENV, now: at(0) });
    const b = await handleLogin(form('boss@example.com', 'wrong-password-123'), { rpc, env: ENV, now: at(0) });
    expect(a).toEqual({ ok: false, message: LOGIN_FAILED });
    expect(b).toEqual({ ok: false, message: LOGIN_FAILED });
  });

  test('ผิด 5 ครั้งใน 15 นาที -> ล็อก แม้รหัสถูกก็เข้าไม่ได้ จนครบเวลา', async () => {
    const { rpc } = await freshDb();
    for (let i = 0; i < 4; i++) {
      expect((await handleLogin(form('boss@example.com', 'nope-nope-nope'), { rpc, env: ENV, now: at(i) })).message).toBe(LOGIN_FAILED);
    }
    const fifth = await handleLogin(form('boss@example.com', 'nope-nope-nope'), { rpc, env: ENV, now: at(4) });
    expect(fifth.ok).toBe(false);
    expect(fifth.message).toContain('ล็อกไว้ชั่วคราว');
    expect(fifth.message).toContain('17:19'); // 10:04Z + 15 นาที = 17:19 เวลาไทย

    const locked = await handleLogin(form('boss@example.com', ENV.ADMIN_PASSWORD), { rpc, env: ENV, now: at(10) });
    expect(locked.ok).toBe(false);
    expect(locked.message).toContain('ล็อกไว้ชั่วคราว');

    const later = await handleLogin(form('boss@example.com', ENV.ADMIN_PASSWORD), { rpc, env: ENV, now: at(20) });
    expect(later.ok).toBe(true);
  });

  test('ล็อกอินสำเร็จแล้วตัวนับครั้งที่ผิดเริ่มใหม่', async () => {
    const { rpc } = await freshDb();
    for (let i = 0; i < 4; i++) await handleLogin(form('x@example.com', 'nope-nope-nope'), { rpc, env: ENV, now: at(i) });
    expect((await handleLogin(form('boss@example.com', ENV.ADMIN_PASSWORD), { rpc, env: ENV, now: at(5) })).ok).toBe(true);
    const r = await handleLogin(form('x@example.com', 'nope-nope-nope'), { rpc, env: ENV, now: at(6) });
    expect(r.message).toBe(LOGIN_FAILED);
  });
});

describe('บัตรผ่าน (cookie)', () => {
  const cfg = authConfig(ENV)!;

  test('แก้แม้ 1 ตัวอักษร -> ใช้ไม่ได้', async () => {
    const t = await createSessionToken(cfg, T0);
    const last = t.slice(-1) === 'a' ? 'b' : 'a';
    expect(await verifySessionToken(t.slice(0, -1) + last, cfg, T0)).toBe(false);
    const [v, exp, sig] = t.split('.');
    expect(await verifySessionToken(`${v}.${Number(exp) + 999999}.${sig}`, cfg, T0)).toBe(false);
    expect(await verifySessionToken('garbage', cfg, T0)).toBe(false);
    expect(await verifySessionToken('', cfg, T0)).toBe(false);
  });

  test('หมดอายุหลัง 30 วัน', async () => {
    const t = await createSessionToken(cfg, T0);
    const day = 24 * 60 * 60 * 1000;
    expect(await verifySessionToken(t, cfg, new Date(T0.getTime() + (SESSION_DAYS - 1) * day))).toBe(true);
    expect(await verifySessionToken(t, cfg, new Date(T0.getTime() + SESSION_DAYS * day))).toBe(false);
  });

  test('เปลี่ยนรหัสผ่าน / อีเมล / SESSION_SECRET -> บัตรเก่าใช้ไม่ได้', async () => {
    const t = await createSessionToken(cfg, T0);
    expect(await verifySessionToken(t, authConfig({ ...ENV, ADMIN_PASSWORD: 'a-brand-new-password' }), T0)).toBe(false);
    expect(await verifySessionToken(t, authConfig({ ...ENV, ADMIN_EMAIL: 'new@example.com' }), T0)).toBe(false);
    expect(await verifySessionToken(t, authConfig({ ...ENV, SESSION_SECRET: 'z'.repeat(40) }), T0)).toBe(false);
  });
});

describe('ตัวต่อฐานข้อมูล', () => {
  test('ตัวเลข bigint กลับมาเป็น number ไม่ใช่ข้อความ', async () => {
    const { rpc } = await freshDb();
    const id = await rpc.call<number>('start_ingest_run', { p_source: 'jooble', p_now: T0.toISOString() });
    expect(typeof id).toBe('number');
  });
});
