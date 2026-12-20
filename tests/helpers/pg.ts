// Postgres จริงในหน่วยความจำ (PGlite) + รันไฟล์ migration ตัวเดียวกับที่ใช้บน Supabase
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Rpc } from '@/lib/db/rpc';

const MIGRATION = readFileSync(path.resolve(__dirname, '../../supabase/migrations/001_init.sql'), 'utf8');

export type TestRpc = Rpc & { calls: string[] };

export async function freshDb() {
  const db = new PGlite();
  // บทบาทที่ Supabase มีให้อยู่แล้ว
  await db.exec('create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;');
  await db.exec(MIGRATION);
  // Supabase ให้สิทธิ์ตารางกับ anon/authenticated โดยค่าเริ่มต้น (RLS คือสิ่งที่กันไว้)
  await db.exec(
    'grant usage on schema public to anon, authenticated, service_role; ' +
      'grant all on all tables in schema public to anon, authenticated, service_role;',
  );
  const calls: string[] = [];
  const rpc: TestRpc = {
    calls,
    async call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
      calls.push(fn);
      const keys = Object.keys(args);
      const params = keys.map((k, i) => k + ' => $' + (i + 1)).join(', ');
      const values = keys.map((k) => {
        const v = args[k];
        return v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
      });
      const res = await db.query<{ r: T }>('select public.' + fn + '(' + params + ') as r', values);
      return res.rows[0]?.r as T;
    },
  };
  return { db, rpc };
}

export type JobRow = {
  source: string; external_id: string; title: string; company: string; location: string;
  apply_url: string | null; posted_at: string | null; expires_at: string | null;
  dedupe_key: string; category: string; is_bangkok: boolean; is_complete: boolean;
  first_seen_at: string; last_seen_at: string;
};

let seq = 0;
export async function insertJob(db: PGlite, j: Partial<JobRow>) {
  seq++;
  const row: JobRow = {
    source: 'jooble', external_id: 'ext-' + seq, title: 'Job ' + seq, company: 'Co', location: 'Bangkok',
    apply_url: 'https://x.co/' + seq, posted_at: null, expires_at: null, dedupe_key: 'key-' + seq,
    category: 'อื่นๆ', is_bangkok: true, is_complete: true,
    first_seen_at: '2026-12-19T00:00:00Z', last_seen_at: '2026-12-19T00:00:00Z', ...j,
  };
  const keys = Object.keys(row);
  const placeholders = keys.map((_, i) => '$' + (i + 1)).join(',');
  await db.query('insert into public.jobs (' + keys.join(',') + ') values (' + placeholders + ')', Object.values(row));
}

/** Jooble ปลอม: นับว่าถูกเรียกกี่ครั้ง (ไม่ยิงของจริง ไม่เสียโควตาจริง) */
export function fakeJooble(handler: (p: { keywords: string; location: string; page: number }, n: number) => unknown) {
  let n = 0;
  const fn = async (p: { keywords: string; location: string; page: number }) => {
    n++;
    const r = handler(p, n);
    if (r instanceof Error) throw r;
    return r as { totalCount: number; jobs: never[] };
  };
  return Object.assign(fn, { count: () => n });
}
