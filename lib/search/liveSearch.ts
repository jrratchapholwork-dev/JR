// ค้นสดจาก Jooble ของผู้ใช้: หักโควตาส่วนของ user ก่อน ถ้าหมดให้บอก "ค้นสดได้อีกพรุ่งนี้"
import type { Rpc } from '../db/rpc';
import { CONSUMER_CAP, TOTAL_CAP } from '../quota';
import { joobleSearch, joobleToRaw, JoobleError, type JoobleResponse } from '../sources/jooble';
import { prepareJob } from '../jobs/rules';

export type LiveResult = { title: string; company: string; location: string; apply_url: string };
export type LiveSearchState = { ok: boolean; message: string; results: LiveResult[] } | null;

export async function liveSearch(
  q: string,
  deps: { rpc: Rpc; now?: () => Date; jooble?: (p: { keywords: string; location: string; page: number }) => Promise<JoobleResponse> },
): Promise<LiveSearchState> {
  const keywords = q.trim().slice(0, 100);
  if (!keywords) return { ok: false, message: 'พิมพ์คำค้นก่อน', results: [] };
  const now = (deps.now ?? (() => new Date()))();
  const ok = await deps.rpc.call<boolean>('try_consume_quota', {
    p_now: now.toISOString(), p_consumer: 'user', p_calls: 1,
    p_consumer_cap: CONSUMER_CAP.user, p_total_cap: TOTAL_CAP,
  });
  if (!ok) return { ok: false, message: 'ค้นสดได้อีกพรุ่งนี้ (โควตาวันนี้หมดแล้ว) ระหว่างนี้ดูงานที่เราเก็บไว้ด้านล่างได้', results: [] };
  try {
    const res = await (deps.jooble ?? ((p) => joobleSearch(p)))({ keywords, location: 'Bangkok', page: 1 });
    const results = res.jobs
      .map(joobleToRaw)
      .filter((r) => r !== null)
      .map((r) => prepareJob(r!))
      .filter((j) => j.is_complete && j.is_bangkok)
      .slice(0, 20)
      .map((j) => ({ title: j.title, company: j.company, location: j.location, apply_url: j.apply_url! }));
    return { ok: true, message: `ผลค้นสดจาก Jooble ${results.length} งาน`, results };
  } catch (e) {
    return { ok: false, message: e instanceof JoobleError ? e.thai : 'ค้นสดไม่สำเร็จ ลองใหม่อีกครั้ง', results: [] };
  }
}
