// cron ดึงงาน: โควตา, หยุดเมื่อหมดหน้า, ไม่รันซ้ำ, แหล่งหนึ่งพังไม่กระทบแหล่งอื่น
import { describe, test, expect } from 'vitest';
import { runIngest, MAX_JOOBLE_PAGES } from '@/lib/ingest/run';
import { freshDb, fakeJooble } from './helpers/pg';

const NOW = () => new Date('2026-12-20T20:00:00Z'); // ตี 3 ไทย วันที่ 21

function page(n: number, size = 20) {
  return Array.from({ length: size }, (_, i) => ({
    id: `p${n}-${i}`, title: `Sales Executive ${n}-${i}`, company: `Co ${i}`,
    location: 'Bangkok', link: `https://jooble.org/desc/${n}-${i}`, updated: '2026-12-19T00:00:00Z',
  }));
}

describe('cron ดึงงาน', () => {
  test('ใช้โควตาไม่เกิน 20 ครั้ง แม้ Jooble มีหลายพันงาน', async () => {
    const { db, rpc } = await freshDb();
    const j = fakeJooble((p) => ({ totalCount: 9999, jobs: page(p.page) }));
    const r = await runIngest({ rpc, now: NOW, jooble: j });
    expect(r.skipped).toBe(false);
    expect(j.count()).toBe(MAX_JOOBLE_PAGES);
    const q = await db.query<any>("select calls from api_usage where consumer='cron'");
    expect(q.rows[0].calls).toBe(20);
    const c = await db.query<any>('select count(*)::int c from jobs');
    expect(c.rows[0].c).toBe(400);
  });

  test('หยุดก่อนครบ 20 หน้าเมื่อไม่มีงานแล้ว', async () => {
    const { rpc } = await freshDb();
    const j = fakeJooble((p) => ({ totalCount: 9999, jobs: p.page <= 3 ? page(p.page) : [] }));
    await runIngest({ rpc, now: NOW, jooble: j });
    expect(j.count()).toBe(4);
  });

  test('Vercel ยิงซ้ำภายใน 6 ชม. -> ข้าม ไม่เสียโควตา', async () => {
    const { rpc } = await freshDb();
    await runIngest({ rpc, now: NOW, jooble: fakeJooble(() => ({ totalCount: 0, jobs: [] })) });
    const j2 = fakeJooble(() => ({ totalCount: 0, jobs: [] }));
    const r2 = await runIngest({ rpc, now: () => new Date(NOW().getTime() + 60_000), jooble: j2 });
    expect(r2.skipped).toBe(true);
    expect(j2.count()).toBe(0);
  });

  test('Jooble พัง -> บันทึกว่าพัง แต่หน้ารับสมัครบริษัทยังดึงต่อ', async () => {
    const { db, rpc } = await freshDb();
    await db.query("insert into company_sources (name, ats, slug) values ('Acme', 'lever', 'acme')");
    const r = await runIngest({
      rpc, now: NOW,
      jooble: fakeJooble(() => new Error('boom')),
      fetchCompany: async () => [{ external_id: 'a1', title: 'HR Officer', company: 'Acme', location: 'Bangkok', apply_url: 'https://jobs.lever.co/acme/a1' }],
    });
    expect(r.skipped).toBe(false);
    if (!r.skipped) {
      expect(r.status).toBe('partial');
      expect(r.sources.find((s) => s.source === 'jooble')?.status).toBe('failed');
      expect(r.sources.find((s) => s.source === 'company:lever:acme')?.status).toBe('success');
    }
    const d = await rpc.call<any>('admin_dashboard', { p_now: NOW().toISOString() });
    expect(d.ready).toBe(1);
    const jooble = d.by_source.find((s: any) => s.source === 'jooble');
    expect(jooble.last_status).toBe('failed');
    expect(jooble.last_error).toBe('boom');
  });

  test('เวลาใกล้หมด -> หยุดแล้วบันทึกว่า "สำเร็จบางส่วน"', async () => {
    const { rpc } = await freshDb();
    let t = 0;
    const j = fakeJooble((p) => {
      t += 8_000; // แต่ละหน้าใช้ 8 วินาที
      return { totalCount: 9999, jobs: page(p.page, 2) };
    });
    const r = await runIngest({ rpc, now: NOW, jooble: j, clock: () => t });
    expect(j.count()).toBeLessThan(MAX_JOOBLE_PAGES);
    if (!r.skipped) expect(r.sources[0].status).toBe('partial');
  });

  test('ลบงานที่ไม่เห็นมาเกิน 90 วัน', async () => {
    const { db, rpc } = await freshDb();
    await db.query(`insert into jobs (source, external_id, dedupe_key, category, is_bangkok, is_complete, first_seen_at, last_seen_at)
      values ('jooble','old','k','อื่นๆ',true,true,'2026-08-01','2026-08-01')`);
    await runIngest({ rpc, now: NOW, jooble: fakeJooble(() => ({ totalCount: 0, jobs: [] })) });
    const c = await db.query<any>('select count(*)::int c from jobs');
    expect(c.rows[0].c).toBe(0);
  });
});
