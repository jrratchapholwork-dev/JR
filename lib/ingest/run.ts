// รอบดึงงานประจำวัน: Jooble (สูงสุด 20 หน้า = 20 ครั้ง) + หน้ารับสมัครบริษัท (ไม่เสียโควตา)
// แต่ละแหล่งแยกกัน ถ้าแหล่งหนึ่งพัง แหล่งอื่นยังทำต่อ
import type { Rpc } from '../db/rpc';
import { prepareJob, type RawJob } from '../jobs/rules';
import { joobleSearch, joobleToRaw, JoobleError, type JoobleResponse } from '../sources/jooble';
import { fetchCompanyJobs, companySourceKey, type CompanySource } from '../sources/company';
import { CONSUMER_CAP, TOTAL_CAP } from '../quota';

export const MAX_JOOBLE_PAGES = 20;
export const SKIP_IF_RUN_WITHIN_HOURS = 6;
export const TIME_BUDGET_MS = 45_000; // Vercel ตัดที่ 60 วินาที เผื่อไว้ 15 วินาทีสำหรับบันทึกผล

export type IngestDeps = {
  rpc: Rpc;
  now?: () => Date;
  jooble?: (p: { keywords: string; location: string; page: number }) => Promise<JoobleResponse>;
  fetchCompany?: (src: CompanySource) => Promise<RawJob[]>;
  clock?: () => number; // ms สำหรับจับเวลา (เทสต์ปลอมได้)
};

export type SourceResult = { source: string; status: 'success' | 'partial' | 'failed'; jobs: number; calls: number; error?: string };
export type IngestResult = { skipped: true; reason: string } | { skipped: false; status: string; sources: SourceResult[]; pruned: number };

export async function runIngest(deps: IngestDeps): Promise<IngestResult> {
  const now = deps.now ?? (() => new Date());
  const clock = deps.clock ?? Date.now;
  const startedMs = clock();
  const timeLeft = () => TIME_BUDGET_MS - (clock() - startedMs);
  const { rpc } = deps;

  const begin = await rpc.call<{ ok: boolean; id?: number; reason?: string }>('cron_begin', {
    p_now: now().toISOString(), p_skip_hours: SKIP_IF_RUN_WITHIN_HOURS,
  });
  if (!begin.ok) return { skipped: true, reason: begin.reason ?? 'recent_run' };

  const results: SourceResult[] = [];

  // ---- Jooble ----
  results.push(await runSource(rpc, now, 'jooble', async (track) => {
    const search = deps.jooble ?? ((p) => joobleSearch(p));
    let total = 0;
    for (let page = 1; page <= MAX_JOOBLE_PAGES; page++) {
      if (timeLeft() < 10_000) return { partial: 'เวลาใกล้หมด หยุดก่อนครบทุกหน้า' };
      const ok = await rpc.call<boolean>('try_consume_quota', {
        p_now: now().toISOString(), p_consumer: 'cron', p_calls: 1,
        p_consumer_cap: CONSUMER_CAP.cron, p_total_cap: TOTAL_CAP,
      });
      if (!ok) return page === 1 ? { error: 'โควตา Jooble ของวันนี้หมดแล้ว' } : { partial: 'โควตา Jooble ของวันนี้หมดก่อนครบทุกหน้า' };
      track.calls++;
      let res: JoobleResponse;
      try {
        res = await search({ keywords: '', location: 'Bangkok', page });
      } catch (e) {
        const msg = e instanceof JoobleError ? e.thai : (e as Error).message;
        return track.jobs > 0 ? { partial: msg } : { error: msg };
      }
      const raws = res.jobs.map(joobleToRaw).filter((j): j is RawJob => j !== null);
      if (raws.length === 0) break; // ไม่มีงานแล้ว หยุดก่อนครบ 20 หน้า
      track.jobs += await saveJobs(rpc, now, 'jooble', raws);
      total += raws.length;
      if (total >= res.totalCount) break;
    }
    return {};
  }));

  // ---- หน้ารับสมัครบริษัท ----
  const companies = await rpc.call<CompanySource[]>('list_company_sources', {});
  for (const src of companies ?? []) {
    if (timeLeft() < 5_000) {
      results.push({ source: companySourceKey(src), status: 'failed', jobs: 0, calls: 0, error: 'เวลาหมดก่อนถึงคิว' });
      continue;
    }
    const fetchOne = deps.fetchCompany ?? ((s) => fetchCompanyJobs(s));
    results.push(await runSource(rpc, now, companySourceKey(src), async (track) => {
      const raws = await fetchOne(src);
      track.jobs += await saveJobs(rpc, now, companySourceKey(src), raws);
      return {};
    }));
  }

  const pruned = await rpc.call<number>('prune_old_jobs', { p_now: now().toISOString() });
  const status = results.every((r) => r.status === 'success') ? 'success'
    : results.some((r) => r.status !== 'failed') ? 'partial' : 'failed';
  await rpc.call('cron_finish', { p_id: begin.id, p_now: now().toISOString(), p_status: status });
  return { skipped: false, status, sources: results, pruned };
}

type Track = { jobs: number; calls: number };

async function runSource(
  rpc: Rpc, now: () => Date, source: string,
  body: (t: Track) => Promise<{ error?: string; partial?: string }>,
): Promise<SourceResult> {
  const id = await rpc.call<number>('start_ingest_run', { p_source: source, p_now: now().toISOString() });
  const track: Track = { jobs: 0, calls: 0 };
  let status: SourceResult['status'] = 'success';
  let error: string | undefined;
  try {
    const r = await body(track);
    if (r.error) { status = 'failed'; error = r.error; }
    else if (r.partial) { status = 'partial'; error = r.partial; }
  } catch (e) {
    status = track.jobs > 0 ? 'partial' : 'failed';
    error = (e as Error)?.message ?? 'เกิดข้อผิดพลาด';
  }
  await rpc.call('finish_ingest_run', {
    p_id: id, p_now: now().toISOString(), p_status: status,
    p_jobs_count: track.jobs, p_calls_used: track.calls, p_error: error ?? null,
  });
  return { source, status, jobs: track.jobs, calls: track.calls, error };
}

async function saveJobs(rpc: Rpc, now: () => Date, source: string, raws: RawJob[]): Promise<number> {
  if (raws.length === 0) return 0;
  const prepared = raws.map(prepareJob);
  return rpc.call<number>('upsert_jobs', { p_source: source, p_now: now().toISOString(), p_jobs: prepared });
}
