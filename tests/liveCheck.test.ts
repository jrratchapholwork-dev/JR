// เทสต์ 4-6: เช็กสด (เว้น 30 นาที, โควตาไม่พอ, พังกลางทางยังเห็นผลเดิม)
import { describe, test, expect } from 'vitest';
import { performLiveCheck } from '@/lib/admin/liveCheck';
import { handleLiveCheck } from '@/lib/admin/handlers';
import { liveCheckAvailability, LIVE_CHECK_COST } from '@/lib/quota';
import { JoobleError } from '@/lib/sources/jooble';
import { freshDb, fakeJooble } from './helpers/pg';

const T0 = new Date('2026-12-20T07:00:00Z'); // 14:00 เวลาไทย
const at = (mins: number) => () => new Date(T0.getTime() + mins * 60_000);
const okJooble = () => fakeJooble((p) => ({ totalCount: p.keywords === '' ? 5000 : 300, jobs: [] }));

async function dash(rpc: any, now: Date) {
  return rpc.call('admin_dashboard', { p_now: now.toISOString() }) as Promise<any>;
}

describe('เช็กสำเร็จ', () => {
  test('ถาม 9 ครั้ง ใช้แค่ยอดรวม บันทึกผลและโควตา แล้วเปิดหน้าใหม่ก็ยังเห็น', async () => {
    const { rpc } = await freshDb();
    const j = okJooble();
    const out = await performLiveCheck({ rpc, now: at(0), jooble: j });
    expect(out.ok).toBe(true);
    expect(j.count()).toBe(LIVE_CHECK_COST);
    const d = await dash(rpc, at(1)());
    expect(d.latest_success_check.total_count).toBe(5000);
    expect(d.latest_success_check.category_counts['การตลาด']).toBe(300);
    expect(d.latest_success_check.calls_used).toBe(9);
    expect(d.quota.admin).toBe(9);
  });
});

describe('กดซ้ำภายใน 30 นาที', () => {
  test('ถูกปฏิเสธ บอกเวลาที่กดได้อีก และไม่เรียก Jooble', async () => {
    const { rpc } = await freshDb();
    await performLiveCheck({ rpc, now: at(0), jooble: okJooble() });
    const j2 = okJooble();
    const out = await performLiveCheck({ rpc, now: at(29), jooble: j2 });
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.reason).toBe('cooldown');
      expect(out.message).toContain('14:30'); // 14:00 + 30 นาที (เวลาไทย)
    }
    expect(j2.count()).toBe(0);
    // ครบ 30 นาทีแล้วกดได้
    const out3 = await performLiveCheck({ rpc, now: at(30), jooble: okJooble() });
    expect(out3.ok).toBe(true);
  });

  test('หน้าจอ: ปุ่มกดไม่ได้ระหว่างพัก', async () => {
    const { rpc } = await freshDb();
    await performLiveCheck({ rpc, now: at(0), jooble: okJooble() });
    const d = await dash(rpc, at(10)());
    const a = liveCheckAvailability(d.cooldown_from, d.quota, at(10)());
    expect(a.ok).toBe(false);
    if (!a.ok) expect(a.reason).toBe('cooldown');
  });

  test('กด 2 ครั้งพร้อมกัน (ดับเบิลคลิก/2 แท็บ) -> สำเร็จแค่ครั้งเดียว ใช้โควตาแค่ 9', async () => {
    const { rpc } = await freshDb();
    const j = okJooble();
    const [a, b] = await Promise.all([
      performLiveCheck({ rpc, now: at(0), jooble: j }),
      performLiveCheck({ rpc, now: at(0), jooble: j }),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(j.count()).toBe(9);
    const d = await dash(rpc, at(1)());
    expect(d.quota.admin).toBe(9);
  });
});

describe('โควตาไม่พอ', () => {
  test('หลังเช็ก 2 ครั้ง (18) ครั้งที่ 3 ถูกปฏิเสธทั้งหน้าจอและเซิร์ฟเวอร์', async () => {
    const { rpc } = await freshDb();
    await performLiveCheck({ rpc, now: at(0), jooble: okJooble() });
    await performLiveCheck({ rpc, now: at(31), jooble: okJooble() });
    const d = await dash(rpc, at(70)());
    const a = liveCheckAvailability(d.cooldown_from, d.quota, at(70)());
    expect(a.ok).toBe(false);
    if (!a.ok) expect(a.reason).toBe('quota');
    const j = okJooble();
    const out = await performLiveCheck({ rpc, now: at(70), jooble: j });
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.reason).toBe('quota');
    expect(j.count()).toBe(0);
  });

  test('ทั้งระบบเหลือไม่พอ (cron+user ใช้ไปเยอะ) ก็ปฏิเสธ', async () => {
    const { db, rpc } = await freshDb();
    await db.query("insert into api_usage values ('2026-12-20','cron',20),('2026-12-20','user',65)");
    const out = await performLiveCheck({ rpc, now: at(0), jooble: okJooble() });
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.reason).toBe('quota');
  });

  test('ข้ามเที่ยงคืนเวลาไทย โควตาเริ่มใหม่', async () => {
    const { rpc } = await freshDb();
    const day1 = new Date('2026-12-20T15:00:00Z'); // 22:00 ไทย
    await performLiveCheck({ rpc, now: () => day1, jooble: okJooble() });
    await performLiveCheck({ rpc, now: () => new Date(day1.getTime() + 31 * 60_000), jooble: okJooble() });
    const nextDay = new Date('2026-12-20T17:05:00Z'); // 00:05 ไทย วันที่ 21
    const out = await performLiveCheck({ rpc, now: () => nextDay, jooble: okJooble() });
    expect(out.ok).toBe(true);
  });
});

describe('เช็กพัง', () => {
  test('พังกลางทาง (ครั้งที่ 5): บอกสาเหตุ นับโควตาตามที่ใช้จริง และยังเห็นผลครั้งก่อน', async () => {
    const { rpc } = await freshDb();
    await performLiveCheck({ rpc, now: at(0), jooble: okJooble() });
    const broken = fakeJooble((_p, n) => (n === 5 ? new JoobleError('Jooble ไม่ตอบภายใน 8 วินาที') : { totalCount: 1, jobs: [] }));
    const out = await performLiveCheck({ rpc, now: at(40), jooble: broken });
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.reason).toBe('failed');
      expect(out.message).toContain('Jooble ไม่ตอบภายใน 8 วินาที');
      expect(out.callsUsed).toBe(5);
    }
    const d = await dash(rpc, at(41)());
    expect(d.quota.admin).toBe(9 + 5); // คืน 4 ครั้งที่ไม่ได้ใช้
    expect(d.latest_check.status).toBe('failed');
    expect(d.latest_check.error).toContain('Jooble ไม่ตอบ');
    expect(d.latest_success_check.total_count).toBe(5000); // ผลเดิมยังอยู่ ไม่ถูกทับด้วยตัวเลขครึ่งๆ
    // พังแต่ใช้โควตาไปแล้ว -> นับเวลาพัก 30 นาที
    expect(liveCheckAvailability(d.cooldown_from, d.quota, at(41)()).ok).toBe(false);
  });

  test('พังตั้งแต่ครั้งแรกโดยไม่ได้ใช้โควตา -> กดใหม่ได้ทันที', async () => {
    const { db, rpc } = await freshDb();
    const r = await rpc.call<any>('reserve_live_check', {
      p_now: at(0)().toISOString(), p_cost: 9, p_cooldown_minutes: 30, p_admin_cap: 18, p_total_cap: 90,
    });
    await rpc.call('finish_live_check', {
      p_id: r.id, p_now: at(0)().toISOString(), p_status: 'failed', p_total: null,
      p_categories: null, p_calls_used: 0, p_error: 'ยังไม่ได้ตั้งค่า JOOBLE_API_KEY',
    });
    const q = await db.query<any>("select calls from api_usage where consumer='admin'");
    expect(q.rows[0].calls).toBe(0);
    const out = await performLiveCheck({ rpc, now: at(1), jooble: okJooble() });
    expect(out.ok).toBe(true);
  });

  test('การเช็กที่ค้าง (ระบบหยุดกลางทาง) ไม่ล็อกปุ่มไว้ตลอดไป', async () => {
    const { rpc } = await freshDb();
    await rpc.call('reserve_live_check', {
      p_now: at(0)().toISOString(), p_cost: 9, p_cooldown_minutes: 30, p_admin_cap: 18, p_total_cap: 90,
    });
    const soon = await performLiveCheck({ rpc, now: at(2), jooble: okJooble() });
    expect(soon.ok).toBe(false);
    if (!soon.ok) expect(soon.reason).toBe('running');
    const later = await performLiveCheck({ rpc, now: at(31), jooble: okJooble() });
    expect(later.ok).toBe(true);
  });

  test('ไม่ใช่ admin เรียก handler ตรงๆ -> ไม่จองโควตา ไม่เรียก Jooble', async () => {
    const { rpc } = await freshDb();
    const j = okJooble();
    const res = await handleLiveCheck({ isAdmin: async () => false, rpc, now: at(0), jooble: j });
    expect(res?.ok).toBe(false);
    expect(j.count()).toBe(0);
    expect(rpc.calls).toEqual([]);
  });
});
