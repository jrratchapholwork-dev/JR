// กฎความปลอดภัยของโค้ดทั้งโปรเจกต์
import { test, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');
const DIRS = ['app', 'components', 'lib', 'middleware.ts'];

function files(p: string): string[] {
  const full = path.join(ROOT, p);
  if (statSync(full).isFile()) return [full];
  return readdirSync(full).flatMap((f) => files(path.join(p, f)));
}
const code = DIRS.flatMap(files).filter((f) => /\.(ts|tsx|js|mjs)$/.test(f));

test('ไม่มีโค้ดไหนเข้าเว็บ JobThai / JobsDB / JobTopGun', () => {
  for (const f of code) {
    const s = readFileSync(f, 'utf8').toLowerCase();
    for (const host of ['jobthai.com', 'jobsdb.com', 'jobtopgun.com', 'jobsdb.co']) {
      expect(s.includes(host), `${path.relative(ROOT, f)} มี ${host}`).toBe(false);
    }
  }
});

test('ไม่มีลิงก์ไป /admin จากหน้าไหนเลย', () => {
  for (const f of code) {
    const s = readFileSync(f, 'utf8');
    expect(/href=["'{`]\s*["'`]?\/admin/.test(s), path.relative(ROOT, f)).toBe(false);
    expect(/(redirect|push)\(\s*['"`]\/admin/.test(s), path.relative(ROOT, f)).toBe(false);
  }
});

test('ไม่มีการใช้ service role key ในโค้ดฝั่ง browser', () => {
  for (const f of code) {
    const s = readFileSync(f, 'utf8');
    if (s.includes("'use client'")) {
      expect(s.includes('SERVICE_ROLE'), path.relative(ROOT, f)).toBe(false);
      expect(s.includes('db/supabase'), path.relative(ROOT, f)).toBe(false);
    }
  }
});
