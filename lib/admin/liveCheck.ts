// "เช็กตัวเลขสดตอนนี้": ถาม Jooble 9 ครั้ง (ยอดรวมกรุงเทพ 1 + สายงาน 8) ใช้แค่ totalCount
import type { Rpc } from '../db/rpc';
import { LIVE_CHECK_KEYWORDS } from '../jobs/categories';
import { joobleSearch, JoobleError, type JoobleResponse } from '../sources/jooble';
import { CONSUMER_CAP, LIVE_CHECK_COOLDOWN_MINUTES, LIVE_CHECK_COST, TOTAL_CAP } from '../quota';
import { formatThaiTime } from '../time';

export type LiveCheckDeps = {
  rpc: Rpc;
  now?: () => Date;
  jooble?: (p: { keywords: string; location: string; page: number }) => Promise<JoobleResponse>;
};

export type LiveCheckOutcome =
  | { ok: true; total: number; categories: Record<string, number>; callsUsed: number }
  | { ok: false; reason: 'cooldown' | 'quota' | 'running' | 'failed'; message: string; callsUsed: number };

export async function performLiveCheck(deps: LiveCheckDeps): Promise<LiveCheckOutcome> {
  const now = deps.now ?? (() => new Date());
  const search = deps.jooble ?? ((p) => joobleSearch(p));
  const { rpc } = deps;

  const r = await rpc.call<{ ok: boolean; id?: number; reason?: string; retry_at?: string }>('reserve_live_check', {
    p_now: now().toISOString(),
    p_cost: LIVE_CHECK_COST,
    p_cooldown_minutes: LIVE_CHECK_COOLDOWN_MINUTES,
    p_admin_cap: CONSUMER_CAP.admin,
    p_total_cap: TOTAL_CAP,
  });
  if (!r.ok) {
    if (r.reason === 'cooldown') {
      return { ok: false, reason: 'cooldown', callsUsed: 0,
        message: `เพิ่งเช็กไปไม่ถึง ${LIVE_CHECK_COOLDOWN_MINUTES} นาที กดได้อีกครั้งตอน ${formatThaiTime(r.retry_at!)} น.` };
    }
    if (r.reason === 'running') {
      return { ok: false, reason: 'running', callsUsed: 0, message: 'มีการเช็กกำลังทำงานอยู่ รอสักครู่แล้วรีเฟรชหน้า' };
    }
    return { ok: false, reason: 'quota', callsUsed: 0,
      message: `โควตา Jooble วันนี้ไม่พอ (ต้องใช้ ${LIVE_CHECK_COST} ครั้ง) ลองใหม่พรุ่งนี้` };
  }

  let calls = 0;
  const categories: Record<string, number> = {};
  let total = 0;
  try {
    calls++;
    total = (await search({ keywords: '', location: 'Bangkok', page: 1 })).totalCount;
    for (const c of LIVE_CHECK_KEYWORDS) {
      calls++;
      categories[c.category] = (await search({ keywords: c.keywords, location: 'Bangkok', page: 1 })).totalCount;
    }
  } catch (e) {
    const msg = e instanceof JoobleError ? e.thai : (e as Error)?.message || 'เกิดข้อผิดพลาด';
    const message = `เช็กไม่สำเร็จ: ${msg} (ใช้โควตาไป ${calls} ครั้ง)`;
    await rpc.call('finish_live_check', {
      p_id: r.id, p_now: now().toISOString(), p_status: 'failed', p_total: null,
      p_categories: null, p_calls_used: calls, p_error: message,
    });
    return { ok: false, reason: 'failed', message, callsUsed: calls };
  }

  await rpc.call('finish_live_check', {
    p_id: r.id, p_now: now().toISOString(), p_status: 'success', p_total: total,
    p_categories: categories, p_calls_used: calls, p_error: null,
  });
  return { ok: true, total, categories, callsUsed: calls };
}
