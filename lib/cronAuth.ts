import { timingSafeEqual } from 'node:crypto';

/** cron ต้องส่ง Authorization: Bearer <CRON_SECRET> มาตรงเป๊ะ ถ้าไม่ได้ตั้ง secret = ปฏิเสธทุกคำขอ */
export function isAuthorizedCron(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}
