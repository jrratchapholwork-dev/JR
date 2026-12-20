// เทสต์ 2: การนับงานซ้ำ + เหตุผลที่คัดออก (ทดสอบทั้งโค้ด TS และ SQL จริง)
import { describe, test, expect } from 'vitest';
import { dedupeKey, isBangkok, isValidApplyUrl, prepareJob } from '@/lib/jobs/rules';
import { freshDb, insertJob } from './helpers/pg';

const NOW = '2026-12-20T05:00:00Z';

describe('dedupe_key', () => {
  test('ไม่สนตัวพิมพ์เล็กใหญ่และช่องว่าง (รวมช่องว่างกลางคำ)', () => {
    expect(dedupeKey('ACME  Co.', 'Sales  Exec')).toBe(dedupeKey('acme co.', 'sales exec'));
    expect(dedupeKey(' Acme ', 'SalesExec')).toBe(dedupeKey('acme', 'sales exec'));
  });
  test('ช่องว่างพิเศษ (NBSP / zero-width) ก็ตัดออก', () => {
    expect(dedupeKey('Acme\u00a0Co', 'Sales\u200bExec')).toBe(dedupeKey('acmeco', 'salesexec'));
  });
  test('ภาษาไทย: สระที่พิมพ์คนละลำดับแบบ NFC เท่ากัน และเว้นวรรคไม่มีผล', () => {
    expect(dedupeKey('บริษัท เอ จำกัด', 'พนักงาน ขาย')).toBe(dedupeKey('บริษัทเอจำกัด', 'พนักงานขาย'));
  });
  test('ต่างบริษัท = ไม่ซ้ำ', () => {
    expect(dedupeKey('A', 'Sales')).not.toBe(dedupeKey('B', 'Sales'));
  });
});

describe('กฎพื้นฐาน', () => {
  test('กรุงเทพ', () => {
    expect(isBangkok('Bangkok')).toBe(true);
    expect(isBangkok('กรุงเทพมหานคร')).toBe(true);
    expect(isBangkok('เขตบางนา กทม.')).toBe(true);
    expect(isBangkok('Sathorn, Thailand')).toBe(true);
    expect(isBangkok('Chiang Mai')).toBe(false);
    expect(isBangkok('พระนครศรีอยุธยา')).toBe(false);
    expect(isBangkok('')).toBe(false);
  });
  test('ลิงก์สมัคร', () => {
    expect(isValidApplyUrl('https://jooble.org/desc/1')).toBe(true);
    expect(isValidApplyUrl('javascript:alert(1)')).toBe(false);
    expect(isValidApplyUrl('not a url')).toBe(false);
    expect(isValidApplyUrl('http://localhost')).toBe(false);
  });
  test('ข้อมูลไม่ครบ = ไม่มีชื่อตำแหน่ง/บริษัท/ลิงก์ที่ใช้ได้', () => {
    expect(prepareJob({ external_id: '1', title: 'Dev', company: 'A', apply_url: 'https://a.co/1' }).is_complete).toBe(true);
    expect(prepareJob({ external_id: '1', title: 'Dev', company: '', apply_url: 'https://a.co/1' }).is_complete).toBe(false);
    expect(prepareJob({ external_id: '1', title: '  ', company: 'A', apply_url: 'https://a.co/1' }).is_complete).toBe(false);
    expect(prepareJob({ external_id: '1', title: 'Dev', company: 'A', apply_url: 'ftp://a.co' }).is_complete).toBe(false);
  });
});

describe('นับในฐานข้อมูล (SQL จริง)', () => {
  test('งานซ้ำนับครั้งเดียว และแหล่งที่เจอก่อนได้เครดิต', async () => {
    const { db, rpc } = await freshDb();
    const key = dedupeKey('Acme', 'Sales Exec');
    await insertJob(db, { source: 'company:lever:acme', dedupe_key: key, first_seen_at: '2026-12-10T00:00:00Z' });
    await insertJob(db, { source: 'jooble', dedupe_key: key, first_seen_at: '2026-12-15T00:00:00Z' });
    const d = await rpc.call<any>('admin_dashboard', { p_now: NOW });
    expect(d.total).toBe(2);
    expect(d.ready).toBe(1);
    expect(d.excluded.duplicate).toBe(1);
    const bySrc = Object.fromEntries(d.by_source.map((s: any) => [s.source, s.ready]));
    expect(bySrc['company:lever:acme']).toBe(1);
    expect(bySrc['jooble']).toBe(0);
  });

  test('เจอพร้อมกัน (เวลาเท่ากัน) -> ตัดสินด้วยลำดับแหล่ง (Jooble ก่อน) ผลเหมือนเดิมทุกครั้ง', async () => {
    const { db, rpc } = await freshDb();
    const t = '2026-12-15T00:00:00Z';
    await insertJob(db, { source: 'company:greenhouse:z', dedupe_key: 'same', first_seen_at: t });
    await insertJob(db, { source: 'jooble', dedupe_key: 'same', first_seen_at: t });
    for (let i = 0; i < 3; i++) {
      const d = await rpc.call<any>('admin_dashboard', { p_now: NOW });
      expect(d.jooble_ready).toBe(1);
      expect(d.ready).toBe(1);
    }
  });

  test('งานที่หมดอายุไม่แย่งเครดิตจากงานที่ยังเปิดอยู่', async () => {
    const { db, rpc } = await freshDb();
    await insertJob(db, { source: 'company:lever:a', dedupe_key: 'k', first_seen_at: '2026-12-01T00:00:00Z', expires_at: '2026-12-05T00:00:00Z' });
    await insertJob(db, { source: 'jooble', dedupe_key: 'k', first_seen_at: '2026-12-10T00:00:00Z' });
    const d = await rpc.call<any>('admin_dashboard', { p_now: NOW });
    expect(d.ready).toBe(1);
    expect(d.jooble_ready).toBe(1);
    expect(d.excluded.expired).toBe(1);
    expect(d.excluded.duplicate).toBe(0);
  });

  test('งานละ 1 เหตุผลตามลำดับ และผลรวมทุกช่องเท่ากับงานทั้งหมดพอดี', async () => {
    const { db, rpc } = await freshDb();
    // ไม่ครบ + นอกกรุงเทพ + หมดอายุ พร้อมกัน -> นับเป็น "ไม่ครบ" อย่างเดียว
    await insertJob(db, { is_complete: false, is_bangkok: false, expires_at: '2026-01-01T00:00:00Z' });
    await insertJob(db, { is_bangkok: false, expires_at: '2026-01-01T00:00:00Z' }); // นอกกรุงเทพ
    await insertJob(db, { posted_at: '2026-11-01T00:00:00Z' }); // ลงประกาศนานเกิน 30 วัน = หมดอายุ
    await insertJob(db, { posted_at: '2026-12-01T00:00:00Z' }); // ยังไม่ถึง 30 วัน = พร้อม
    const d = await rpc.call<any>('admin_dashboard', { p_now: NOW });
    expect(d.excluded).toEqual({ incomplete: 1, outside: 1, expired: 1, duplicate: 0 });
    expect(d.ready).toBe(1);
    const sum = d.ready + d.excluded.incomplete + d.excluded.outside + d.excluded.expired + d.excluded.duplicate;
    expect(sum).toBe(d.total);
  });

  test('ดึงงานเดิมซ้ำจากแหล่งเดียวกัน = อัปเดตของเดิม ไม่เพิ่มแถว และไม่เปลี่ยนวันที่เจอครั้งแรก', async () => {
    const { db, rpc } = await freshDb();
    const job = prepareJob({ external_id: 'j1', title: 'Dev', company: 'A', location: 'Bangkok', apply_url: 'https://a.co/1' });
    await rpc.call('upsert_jobs', { p_source: 'jooble', p_now: '2026-12-18T00:00:00Z', p_jobs: [job] });
    await rpc.call('upsert_jobs', { p_source: 'jooble', p_now: '2026-12-20T00:00:00Z', p_jobs: [job, job] });
    const r = await db.query<any>('select count(*)::int c, min(first_seen_at) f, max(last_seen_at) l from jobs');
    expect(r.rows[0].c).toBe(1);
    expect(new Date(r.rows[0].f).toISOString()).toBe('2026-12-18T00:00:00.000Z');
    expect(new Date(r.rows[0].l).toISOString()).toBe('2026-12-20T00:00:00.000Z');
  });
});
