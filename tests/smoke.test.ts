import { test, expect } from 'vitest';
import { freshDb } from './helpers/pg';

test('migration รันได้ และมีข้อมูลเริ่มต้นกล่อง C', async () => {
  const { rpc } = await freshDb();
  const d = await rpc.call<any>('admin_dashboard', { p_now: '2026-12-20T05:00:00Z' });
  expect(d.total).toBe(0);
  expect(d.manual_sources.map((m: any) => m.name)).toEqual(['JobThai', 'JobsDB', 'JobTopGun']);
});
