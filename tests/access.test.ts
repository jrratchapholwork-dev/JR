// เทสต์ 1: คนที่ไม่ใช่ admin เข้า /admin ไม่ได้ (404) และเรียกคำสั่ง admin ตรงๆ ก็ถูกปฏิเสธ
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';

const session = vi.hoisted(() => ({ email: null as string | null }));
vi.mock('@/lib/auth/session', () => ({ getCurrentUserEmail: async () => session.email }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));
const rpcCalls = vi.hoisted(() => [] as string[]);
vi.mock('@/lib/db/supabase', () => ({
  supabaseRpc: () => ({
    call: async (fn: string) => {
      rpcCalls.push(fn);
      return { ok: true };
    },
  }),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

import { isAdminEmail, requireAdmin } from '@/lib/auth/admin';
import { runLiveCheckAction, saveManualSourceAction } from '@/app/admin/actions';
import { isAuthorizedCron } from '@/lib/cronAuth';

const ADMIN = 'Boss@Example.com';

beforeEach(() => {
  process.env.ADMIN_EMAIL = ADMIN;
  session.email = null;
  rpcCalls.length = 0;
});
afterEach(() => {
  delete process.env.ADMIN_EMAIL;
});

describe('เทียบอีเมล admin', () => {
  test('ตรงกันแม้ตัวพิมพ์เล็กใหญ่/ช่องว่างต่างกัน', () => {
    expect(isAdminEmail(' boss@example.com ', 'Boss@Example.com ')).toBe(true);
  });
  test('อีเมลอื่น / ว่าง / ไม่ได้ตั้ง ADMIN_EMAIL = ไม่ใช่ admin', () => {
    expect(isAdminEmail('other@example.com', ADMIN)).toBe(false);
    expect(isAdminEmail(null, ADMIN)).toBe(false);
    expect(isAdminEmail('', '')).toBe(false);
    expect(isAdminEmail('boss@example.com', undefined)).toBe(false);
    expect(isAdminEmail('boss@example.com', '   ')).toBe(false);
  });
});

describe('หน้า /admin', () => {
  test('ไม่ได้ล็อกอิน -> 404', async () => {
    await expect(requireAdmin()).rejects.toThrow('NEXT_NOT_FOUND');
  });
  test('ล็อกอินแต่ไม่ใช่ admin -> 404', async () => {
    session.email = 'someone@example.com';
    await expect(requireAdmin()).rejects.toThrow('NEXT_NOT_FOUND');
  });
  test('ไม่ได้ตั้ง ADMIN_EMAIL -> ทุกคนเจอ 404 (แม้แต่อีเมลที่ตรงกัน)', async () => {
    delete process.env.ADMIN_EMAIL;
    session.email = 'boss@example.com';
    await expect(requireAdmin()).rejects.toThrow('NEXT_NOT_FOUND');
  });
  test('admin -> ผ่าน', async () => {
    session.email = 'boss@example.com';
    await expect(requireAdmin()).resolves.toBe('boss@example.com');
  });
});

describe('เรียกคำสั่ง admin ตรงๆ (ไม่ผ่านหน้าเว็บ)', () => {
  test('ไม่ใช่ admin: เช็กสดถูกปฏิเสธ และไม่แตะฐานข้อมูล/Jooble เลย', async () => {
    session.email = 'hacker@example.com';
    const res = await runLiveCheckAction(null, new FormData());
    expect(res?.ok).toBe(false);
    expect(rpcCalls).toEqual([]);
  });
  test('ไม่ใช่ admin: บันทึกกล่อง C ถูกปฏิเสธ และไม่แตะฐานข้อมูล', async () => {
    const fd = new FormData();
    fd.set('id', '1');
    fd.set('count', '999');
    fd.set('status', 'อนุญาต');
    const res = await saveManualSourceAction(null, fd);
    expect(res?.ok).toBe(false);
    expect(rpcCalls).toEqual([]);
  });
  test('admin: บันทึกกล่อง C ผ่านไปถึงฐานข้อมูล', async () => {
    session.email = 'boss@example.com';
    const fd = new FormData();
    fd.set('id', '1');
    fd.set('count', '17,700');
    fd.set('status', 'ส่งอีเมลแล้ว');
    const res = await saveManualSourceAction(null, fd);
    expect(res?.ok).toBe(true);
    expect(rpcCalls).toEqual(['save_manual_source']);
  });
});

describe('cron', () => {
  test('ต้องมี CRON_SECRET ถูกต้องเท่านั้น', () => {
    expect(isAuthorizedCron('Bearer s3cret', 's3cret')).toBe(true);
    expect(isAuthorizedCron('Bearer wrong', 's3cret')).toBe(false);
    expect(isAuthorizedCron(null, 's3cret')).toBe(false);
    expect(isAuthorizedCron('Bearer ', '')).toBe(false);
    expect(isAuthorizedCron('Bearer undefined', undefined)).toBe(false);
  });
});
