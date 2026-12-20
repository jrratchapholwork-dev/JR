// เทสต์ 8: เวลาเป็นเวลาไทย
import { describe, test, expect } from 'vitest';
import { formatThai, formatThaiDate, thaiDayKey, timeAgoThai, thaiDaysSince } from '@/lib/time';
import { freshDb } from './helpers/pg';

describe('แสดงเวลาไทย', () => {
  test('2026-12-20T18:30Z = 21 ธ.ค. 2569 01:30', () => {
    expect(formatThai('2026-12-20T18:30:00Z')).toBe('21 ธ.ค. 2569 01:30');
  });
  test('วันที่อย่างเดียว', () => {
    expect(formatThaiDate('2026-12-20')).toBe('20 ธ.ค. 2569');
    expect(formatThaiDate(new Date('2026-12-31T17:00:00Z'))).toBe('1 ม.ค. 2570');
  });
  test('ค่าว่าง/ผิด ไม่ทำให้หน้าพัง', () => {
    expect(formatThai(null)).toBe('—');
    expect(formatThai('nonsense')).toBe('—');
  });
  test('ผ่านมานานเท่าไร', () => {
    const now = new Date('2026-12-20T10:00:00Z');
    expect(timeAgoThai('2026-12-20T09:59:30Z', now)).toBe('เมื่อสักครู่');
    expect(timeAgoThai('2026-12-20T09:45:00Z', now)).toBe('15 นาทีที่แล้ว');
    expect(timeAgoThai('2026-12-20T08:00:00Z', now)).toBe('2 ชม. ที่แล้ว');
    expect(timeAgoThai('2026-12-17T10:00:00Z', now)).toBe('3 วันที่แล้ว');
  });
  test('นับวันตามปฏิทินไทย', () => {
    expect(thaiDaysSince('2026-12-20', new Date('2026-12-20T16:59:00Z'))).toBe(0); // 23:59 ไทย
    expect(thaiDaysSince('2026-12-20', new Date('2026-12-20T17:00:00Z'))).toBe(1); // 00:00 ไทย วันใหม่
  });
});

describe('วันของโควตาเปลี่ยนตอนเที่ยงคืนเวลาไทย', () => {
  test('ฝั่ง TypeScript', () => {
    expect(thaiDayKey('2026-12-20T16:59:59Z')).toBe('2026-12-20');
    expect(thaiDayKey('2026-12-20T17:00:00Z')).toBe('2026-12-21');
  });
  test('ฝั่งฐานข้อมูล: 23:59 กับ 00:00 ไทยนับคนละวัน', async () => {
    const { db, rpc } = await freshDb();
    await rpc.call('try_consume_quota', { p_now: '2026-12-20T16:59:00Z', p_consumer: 'user', p_calls: 3, p_consumer_cap: 52, p_total_cap: 90 });
    await rpc.call('try_consume_quota', { p_now: '2026-12-20T17:00:00Z', p_consumer: 'user', p_calls: 2, p_consumer_cap: 52, p_total_cap: 90 });
    const r = await db.query<any>('select day::text d, calls from api_usage order by day');
    expect(r.rows).toEqual([{ d: '2026-12-20', calls: 3 }, { d: '2026-12-21', calls: 2 }]);
  });
});
