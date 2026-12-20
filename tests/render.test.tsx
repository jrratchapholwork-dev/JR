// เทสต์ 9: ฐานข้อมูลว่าง หน้า /admin ไม่พัง + ตรวจว่าแสดงผลถูก
import { describe, test, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Dashboard } from '@/components/admin/Dashboard';
import { performLiveCheck } from '@/lib/admin/liveCheck';
import { JoobleError } from '@/lib/sources/jooble';
import { freshDb, insertJob, fakeJooble } from './helpers/pg';

const noop = async () => null;

async function render(rpc: any, now: Date) {
  const data = await rpc.call('admin_dashboard', { p_now: now.toISOString() });
  return renderToStaticMarkup(<Dashboard data={data} now={now} liveCheckAction={noop} saveManualAction={noop} />);
}

describe('หน้า /admin', () => {
  test('ฐานข้อมูลว่าง: แสดง "ยังไม่มีงานในระบบ" / "ยังไม่เคยเช็กสด" ไม่พัง', async () => {
    const { rpc } = await freshDb();
    const html = await render(rpc, new Date('2026-12-20T05:00:00Z'));
    expect(html).toContain('ยังไม่มีงานในระบบ');
    expect(html).toContain('ยังไม่เคยเช็กสด');
    expect(html).toContain('เช็กตัวเลขสดตอนนี้');
    expect(html).toContain('จะใช้โควตา 9 ครั้ง');
    expect(html).toContain('JobThai');
    expect(html).toContain('33,214'); // 17,600 + 11,655 + 3,959
    expect(html).not.toContain('NaN');
  });

  test('มีข้อมูล: แสดงตัวเลข, % ที่เก็บได้, เวลาไทย, และผลเดิมเมื่อเช็กล่าสุดพัง', async () => {
    const { db, rpc } = await freshDb();
    await insertJob(db, { title: 'Barista', category: 'อื่นๆ' });
    await insertJob(db, { title: 'Sales', category: 'ขาย' });
    const t0 = new Date('2026-12-20T07:00:00Z');
    await performLiveCheck({ rpc, now: () => t0, jooble: fakeJooble(() => ({ totalCount: 200, jobs: [] })) });
    const t1 = new Date('2026-12-20T08:00:00Z');
    await performLiveCheck({ rpc, now: () => t1, jooble: fakeJooble(() => new JoobleError('Jooble ไม่ยอมรับ API key')) });
    const html = await render(rpc, new Date('2026-12-20T08:05:00Z'));
    expect(html).toContain('1%'); // 2 / 200
    expect(html).toContain('20 ธ.ค. 2569 14:00'); // เวลาไทยของเช็กที่สำเร็จ
    expect(html).toContain('ไม่สำเร็จ');
    expect(html).toContain('Jooble ไม่ยอมรับ API key');
    expect(html).toContain('ผลครั้งล่าสุดที่สำเร็จ');
    expect(html).toContain('Barista'); // แถว "อื่นๆ" กางดูชื่อได้
    expect(html).toContain('กดได้อีกครั้งตอน 15:30'); // พังแต่ใช้โควตาไปแล้ว = พัก 30 นาที
  });

  test('แหล่งในกล่อง C เก่าเกิน 14 วัน ขึ้นป้าย "ควรเช็กใหม่"', async () => {
    const { rpc } = await freshDb();
    const fresh = await render(rpc, new Date('2027-01-03T05:00:00Z'));
    expect(fresh).not.toContain('ควรเช็กใหม่');
    const old = await render(rpc, new Date('2027-01-04T05:00:00Z'));
    expect(old).toContain('ควรเช็กใหม่');
  });
});
