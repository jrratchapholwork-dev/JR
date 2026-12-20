// กล่อง C: ตรวจข้อมูลที่กรอก (ฝั่งเซิร์ฟเวอร์) — ไม่มีการเข้าเว็บ JobThai / JobsDB / JobTopGun ใดๆ
import { thaiDaysSince } from '../time';

export const PERMISSION_STATUSES = ['ยังไม่ขอ', 'ส่งอีเมลแล้ว', 'รอตอบ', 'อนุญาต', 'ปฏิเสธ'] as const;
export type PermissionStatus = (typeof PERMISSION_STATUSES)[number];
export const STALE_AFTER_DAYS = 14;

export type ManualSourceInput = { id: number; count: number; status: PermissionStatus; notes: string };

export function parseManualSourceForm(fd: { get(name: string): unknown }):
  { ok: true; value: ManualSourceInput } | { ok: false; error: string } {
  const id = Number(String(fd.get('id') ?? ''));
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: 'ไม่พบแถวที่จะบันทึก' };

  const rawCount = String(fd.get('count') ?? '').replace(/[,\s]/g, '');
  if (!/^\d+$/.test(rawCount)) return { ok: false, error: 'จำนวนงานต้องเป็นตัวเลขจำนวนเต็มตั้งแต่ 0 ขึ้นไป' };
  const count = Number(rawCount);
  if (!Number.isSafeInteger(count) || count > 2_000_000_000) return { ok: false, error: 'จำนวนงานมากเกินไป' };

  const status = String(fd.get('status') ?? '');
  if (!(PERMISSION_STATUSES as readonly string[]).includes(status)) return { ok: false, error: 'สถานะขออนุญาตไม่ถูกต้อง' };

  const notes = String(fd.get('notes') ?? '').trim();
  if (notes.length > 1000) return { ok: false, error: 'หมายเหตุยาวเกิน 1,000 ตัวอักษร' };

  return { ok: true, value: { id, count, status: status as PermissionStatus, notes } };
}

/** ครบ 14 วันพอดียังไม่เตือน ตั้งแต่ 15 วันขึ้นไปเตือน (นับวันตามเวลาไทย) */
export function isStale(checkedOn: string, now: Date): boolean {
  return thaiDaysSince(checkedOn, now) > STALE_AFTER_DAYS;
}
