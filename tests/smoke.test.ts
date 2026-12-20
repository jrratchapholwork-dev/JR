import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { freshDb, insertJob } from './helpers/pg';

test('migration รันได้ และมีข้อมูลเริ่มต้นกล่อง C', async () => {
  const { rpc } = await freshDb();
  const d = await rpc.call<any>('admin_dashboard', { p_now: '2026-12-20T05:00:00Z' });
  expect(d.total).toBe(0);
  expect(d.manual_sources.map((m: any) => m.name)).toEqual(['JobThai', 'JobsDB', 'JobTopGun']);
});

test('รันไฟล์ SQL ซ้ำได้ ข้อมูลเดิมไม่หาย กล่อง C ไม่ซ้ำ', async () => {
  const { db, rpc } = await freshDb();
  await insertJob(db, {});
  await db.query("update manual_sources set approx_count = 123 where name = 'JobThai'");
  await db.exec(readFileSync(path.resolve(__dirname, '../db/schema.sql'), 'utf8'));
  const d = await rpc.call<any>('admin_dashboard', { p_now: '2026-12-20T05:00:00Z' });
  expect(d.total).toBe(1);
  expect(d.manual_sources).toHaveLength(3);
  expect(d.manual_sources.find((m: any) => m.name === 'JobThai').approx_count).toBe(123);
});
