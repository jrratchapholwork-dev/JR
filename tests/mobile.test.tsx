// เทสต์ 10: เปิดบนจอมือถือ (Playwright) ต้องไม่ล้นจอแนวนอน + บันทึกภาพหน้าจอไว้ดู
import { test, expect } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { Dashboard } from '@/components/admin/Dashboard';
import { performLiveCheck } from '@/lib/admin/liveCheck';
import { prepareJob } from '@/lib/jobs/rules';
import { freshDb, fakeJooble } from './helpers/pg';

const require = createRequire(import.meta.url);
let playwright: any = null;
try {
  playwright = require('playwright');
} catch {
  playwright = null;
}

const CSS = readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf8');
const OUT = path.resolve(__dirname, '../test-results');

async function sampleHtml(empty: boolean) {
  const { rpc } = await freshDb();
  const now = new Date('2026-12-20T09:00:00Z');
  if (!empty) {
    const titles = ['Digital Marketing Executive', 'เจ้าหน้าที่ธุรการ', 'Sales Executive', 'พนักงานบัญชี', 'HR Officer',
      'Senior Software Engineer (Backend, Go/Kubernetes)', 'Customer Service', 'Warehouse Staff', 'บาริสต้า', 'Chef de Partie'];
    const jobs = titles.map((t, i) => prepareJob({
      external_id: String(i), title: t, company: `บริษัทตัวอย่าง ${i % 4} จำกัด (มหาชน)`, location: i === 9 ? 'Phuket' : 'Bangkok',
      apply_url: `https://example.com/${i}`, posted_at: '2026-12-18T00:00:00Z',
    }));
    await rpc.call('upsert_jobs', { p_source: 'jooble', p_now: '2026-12-19T20:00:00Z', p_jobs: jobs });
    const runId = await rpc.call<number>('start_ingest_run', { p_source: 'jooble', p_now: '2026-12-19T20:00:00Z' });
    await rpc.call('finish_ingest_run', { p_id: runId, p_now: '2026-12-19T20:00:20Z', p_status: 'success', p_jobs_count: 10, p_calls_used: 1, p_error: null });
    const r2 = await rpc.call<number>('start_ingest_run', { p_source: 'company:greenhouse:a-very-long-company-slug-name', p_now: '2026-12-19T20:00:30Z' });
    await rpc.call('finish_ingest_run', { p_id: r2, p_now: '2026-12-19T20:00:35Z', p_status: 'failed', p_jobs_count: 0, p_calls_used: 0, p_error: 'หน้ารับสมัครตอบกลับผิดปกติ (HTTP 404)' });
    await performLiveCheck({ rpc, now: () => new Date('2026-12-20T08:45:00Z'), jooble: fakeJooble(() => ({ totalCount: 48213, jobs: [] })) });
  }
  const data = await rpc.call<any>('admin_dashboard', { p_now: now.toISOString() });
  const body = renderToStaticMarkup(
    <Dashboard data={data} now={now} liveCheckAction={async () => null} saveManualAction={async () => null} />,
  );
  return `<!doctype html><html lang="th"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${CSS}</style></head><body>${body}</body></html>`;
}

test.skipIf(!playwright)('มือถือ 375px: ไม่ล้นจอ ทั้งตอนมีข้อมูลและตอนว่าง', async () => {
  mkdirSync(OUT, { recursive: true });
  const browser = await playwright.chromium.launch();
  try {
    for (const empty of [false, true]) {
      const page = await browser.newPage({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
      await page.setContent(await sampleHtml(empty));
      // กาง "อื่นๆ" ด้วย เพื่อดูว่ารายชื่อยาวๆ ไม่ดันจอ
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => d.setAttribute('open', '')));
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, empty ? 'ตอนว่าง' : 'ตอนมีข้อมูล').toBeLessThanOrEqual(0);
      await page.screenshot({ path: path.join(OUT, empty ? 'admin-mobile-empty.png' : 'admin-mobile.png'), fullPage: true });
      await page.close();
    }
  } finally {
    await browser.close();
  }
}, 60_000);
