// งานจริงของปุ่มในหน้า /admin — แยกจาก server action เพื่อให้ทดสอบได้
// ทุกฟังก์ชันเช็กสิทธิ์ admin ก่อนเสมอ
import type { Rpc } from '../db/rpc';
import { performLiveCheck, type LiveCheckDeps } from './liveCheck';
import { parseManualSourceForm } from './manualSource';

export type ActionState = { ok: boolean; message: string } | null;
export const NOT_ALLOWED = 'ไม่พบหน้านี้';

type Base = { isAdmin: () => Promise<boolean>; rpc: Rpc; now?: () => Date };

export async function handleLiveCheck(deps: Base & Pick<LiveCheckDeps, 'jooble'>): Promise<ActionState> {
  if (!(await deps.isAdmin())) return { ok: false, message: NOT_ALLOWED };
  const out = await performLiveCheck({ rpc: deps.rpc, now: deps.now, jooble: deps.jooble });
  if (out.ok) {
    return { ok: true, message: `เช็กเสร็จแล้ว: Jooble มีงานในกรุงเทพ ${out.total.toLocaleString('en-US')} งาน (ใช้โควตา ${out.callsUsed} ครั้ง)` };
  }
  return { ok: false, message: out.message };
}

export async function handleSaveManualSource(fd: FormData, deps: Base): Promise<ActionState> {
  if (!(await deps.isAdmin())) return { ok: false, message: NOT_ALLOWED };
  const parsed = parseManualSourceForm(fd);
  if (!parsed.ok) return { ok: false, message: parsed.error };
  const now = (deps.now ?? (() => new Date()))();
  const r = await deps.rpc.call<{ ok: boolean }>('save_manual_source', {
    p_id: parsed.value.id, p_now: now.toISOString(), p_count: parsed.value.count,
    p_status: parsed.value.status, p_notes: parsed.value.notes,
  });
  if (!r.ok) return { ok: false, message: 'ไม่พบแถวที่จะบันทึก' };
  return { ok: true, message: 'บันทึกแล้ว (วันที่เช็กเปลี่ยนเป็นวันนี้)' };
}
