// เทสต์ 7: กล่อง C แก้ได้เฉพาะ admin + ตรวจข้อมูล + เตือนเมื่อเก่าเกิน 14 วัน
import { describe, test, expect } from 'vitest';
import { handleSaveManualSource } from '@/lib/admin/handlers';
import { isStale, parseManualSourceForm } from '@/lib/admin/manualSource';
import { freshDb } from './helpers/pg';

function form(o: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
}

describe('บันทึกกล่อง C', () => {
  test('admin แก้ได้ และวันที่เช็กเปลี่ยนเป็นวันนี้ (เวลาไทย) อัตโนมัติ', async () => {
    const { db, rpc } = await freshDb();
    const id = (await db.query<any>("select id from manual_sources where name='JobsDB'")).rows[0].id;
    const now = () => new Date('2027-01-09T18:30:00Z'); // = 10 ม.ค. 2027 01:30 เวลาไทย
    const res = await handleSaveManualSource(
      form({ id: String(id), count: '12,001', status: 'ส่งอีเมลแล้ว', notes: 'ส่งไปที่ฝ่ายพาร์ทเนอร์' }),
      { isAdmin: async () => true, rpc, now },
    );
    expect(res?.ok).toBe(true);
    const r = (await db.query<any>("select approx_count, permission_status, notes, checked_on::text d from manual_sources where id=$1", [id])).rows[0];
    expect(r).toEqual({ approx_count: 12001, permission_status: 'ส่งอีเมลแล้ว', notes: 'ส่งไปที่ฝ่ายพาร์ทเนอร์', d: '2027-01-10' });
  });

  test('ไม่ใช่ admin -> ปฏิเสธ ข้อมูลไม่เปลี่ยน', async () => {
    const { db, rpc } = await freshDb();
    const res = await handleSaveManualSource(form({ id: '1', count: '1', status: 'อนุญาต' }), { isAdmin: async () => false, rpc });
    expect(res?.ok).toBe(false);
    expect(rpc.calls).toEqual([]);
    const r = (await db.query<any>('select approx_count from manual_sources where id=1')).rows[0];
    expect(r.approx_count).toBe(17600);
  });

  test('บัญชีฐานข้อมูลอื่นที่ไม่ใช่เจ้าของ (แม้ได้สิทธิ์ตาราง) ก็แก้/อ่านตาราง admin ไม่ได้ (RLS)', async () => {
    const { db } = await freshDb();
    await db.exec('create role outsider nologin; grant usage on schema public to outsider; grant all on all tables in schema public to outsider;');
    await db.exec('set role outsider');
    const upd = await db.query("update manual_sources set approx_count = 1 returning id");
    expect(upd.rows).toHaveLength(0);
    const sel = await db.query('select * from manual_sources');
    expect(sel.rows).toHaveLength(0);
    const usage = await db.query('select * from api_usage');
    expect(usage.rows).toHaveLength(0);
    await expect(db.query("select public.save_manual_source(1, now(), 1, 'อนุญาต', '')")).rejects.toThrow();
    await db.exec('reset role');
    const r = (await db.query<any>('select approx_count from manual_sources where id=1')).rows[0];
    expect(r.approx_count).toBe(17600);
  });

  test.each([
    [{ id: '1', count: '-5', status: 'ยังไม่ขอ' }, 'จำนวนงาน'],
    [{ id: '1', count: 'abc', status: 'ยังไม่ขอ' }, 'จำนวนงาน'],
    [{ id: '1', count: '1.5', status: 'ยังไม่ขอ' }, 'จำนวนงาน'],
    [{ id: '1', count: '', status: 'ยังไม่ขอ' }, 'จำนวนงาน'],
    [{ id: '1', count: '10', status: 'approved' }, 'สถานะ'],
    [{ id: 'x', count: '10', status: 'ยังไม่ขอ' }, 'ไม่พบแถว'],
  ])('ข้อมูลผิดรูปแบบถูกปฏิเสธ %o', (input, msg) => {
    const r = parseManualSourceForm(form(input));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(msg);
  });

  test('ตัวเลขมีจุลภาค/ช่องว่างรับได้', () => {
    const r = parseManualSourceForm(form({ id: '2', count: ' 17,600 ', status: 'รอตอบ' }));
    expect(r.ok && r.value.count).toBe(17600);
  });
});

describe('เตือน "ควรเช็กใหม่"', () => {
  test('ครบ 14 วันพอดียังไม่เตือน 15 วันขึ้นไปเตือน (นับวันไทย)', () => {
    expect(isStale('2026-12-20', new Date('2027-01-03T05:00:00Z'))).toBe(false); // 14 วัน
    expect(isStale('2026-12-20', new Date('2027-01-04T05:00:00Z'))).toBe(true); // 15 วัน
    // 3 ม.ค. 23:30 UTC = 4 ม.ค. 06:30 ไทย -> 15 วันแล้ว
    expect(isStale('2026-12-20', new Date('2027-01-03T23:30:00Z'))).toBe(true);
  });
});
