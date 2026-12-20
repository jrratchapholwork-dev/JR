// แบ่งโควตา Jooble วันละ 100 ครั้ง (นับวันตามเวลาไทย)
export const QUOTA = {
  DAILY_LIMIT: 100,
  BUFFER: 10, // เผื่อไว้ เพราะ Jooble อาจตัดรอบวันคนละเวลากับเรา
  CRON: 20, // ดึงงานวันละครั้ง สูงสุด 20 หน้า
  ADMIN: 18, // เช็กสดได้วันละ 2 ครั้ง ครั้งละ 9
  USER: 52, // ค้นสดของผู้ใช้
} as const;
// ใช้ได้จริงต่อวัน = 100 - 10 = 90 = 20 + 18 + 52
export const TOTAL_CAP = QUOTA.DAILY_LIMIT - QUOTA.BUFFER;
export const LIVE_CHECK_COST = 9; // ยอดรวม 1 + สายงาน 8
export const LIVE_CHECK_COOLDOWN_MINUTES = 30;

export type Consumer = 'cron' | 'admin' | 'user';
export const CONSUMER_CAP: Record<Consumer, number> = { cron: QUOTA.CRON, admin: QUOTA.ADMIN, user: QUOTA.USER };

export type QuotaToday = { day: string; cron: number; admin: number; user: number; total: number };

export function remaining(q: QuotaToday, consumer: Consumer): number {
  return Math.max(0, Math.min(CONSUMER_CAP[consumer] - q[consumer], TOTAL_CAP - q.total));
}

export type LiveCheckAvailability =
  | { ok: true; cost: number; adminLeft: number }
  | { ok: false; reason: 'cooldown'; retryAt: Date; cost: number; adminLeft: number }
  | { ok: false; reason: 'quota'; cost: number; adminLeft: number };

/** ปุ่ม "เช็กสด" กดได้ไหม (ฝั่งหน้าจอ) — เซิร์ฟเวอร์เช็กซ้ำอีกรอบใน reserve_live_check */
export function liveCheckAvailability(
  cooldownFrom: string | Date | null | undefined,
  q: QuotaToday,
  now: Date,
): LiveCheckAvailability {
  const adminLeft = remaining(q, 'admin');
  if (cooldownFrom) {
    const retryAt = new Date(new Date(cooldownFrom).getTime() + LIVE_CHECK_COOLDOWN_MINUTES * 60_000);
    if (retryAt.getTime() > now.getTime()) {
      return { ok: false, reason: 'cooldown', retryAt, cost: LIVE_CHECK_COST, adminLeft };
    }
  }
  if (adminLeft < LIVE_CHECK_COST) return { ok: false, reason: 'quota', cost: LIVE_CHECK_COST, adminLeft };
  return { ok: true, cost: LIVE_CHECK_COST, adminLeft };
}

export const EMPTY_QUOTA = (day: string): QuotaToday => ({ day, cron: 0, admin: 0, user: 0, total: 0 });
