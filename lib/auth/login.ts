// ล็อกอิน admin ด้วยอีเมล + รหัสผ่าน (แยกจาก server action เพื่อให้ทดสอบได้)
import type { Rpc } from '../db/rpc';
import { formatThaiTime } from '../time';
import { authConfig, createSessionToken, safeEqual, type AuthEnv } from './token';

export const LOGIN_FAILED = 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';

export type LoginResult =
  | { ok: true; token: string; message: string }
  | { ok: false; message: string };

type Status = { locked: boolean; retry_at?: string };

export async function handleLogin(
  fd: FormData,
  deps: { rpc: Rpc; env: AuthEnv; now?: () => Date },
): Promise<LoginResult> {
  const now = (deps.now ?? (() => new Date()))();
  const email = String(fd.get('email') ?? '').trim().toLowerCase();
  const password = String(fd.get('password') ?? '');
  const cfg = authConfig(deps.env);
  // ตั้งค่าลับไม่ครบ = ปิดไว้ก่อน ตอบข้อความเดียวกับรหัสผิด (ไม่บอกใบ้อะไร)
  if (!cfg) return { ok: false, message: LOGIN_FAILED };

  const lockedMsg = (s: Status) =>
    `ใส่ผิดหลายครั้งเกินไป ระบบล็อกไว้ชั่วคราว ลองใหม่ได้หลัง ${s.retry_at ? formatThaiTime(new Date(s.retry_at)) : '15 นาที'}`;

  // ถูกล็อกอยู่ -> ปฏิเสธก่อนตรวจรหัส (แม้รหัสถูกก็เข้าไม่ได้จนกว่าจะครบเวลา)
  const status = await deps.rpc.call<Status>('login_status', { p_now: now.toISOString() });
  if (status.locked) return { ok: false, message: lockedMsg(status) };

  // ตรวจทั้งคู่ทุกครั้ง (ไม่หยุดตั้งแต่อีเมลผิด) เพื่อให้ใช้เวลาเท่ากัน
  const [emailOk, passOk] = await Promise.all([
    safeEqual(email, cfg.email, cfg.secret),
    safeEqual(password, cfg.password, cfg.secret),
  ]);
  if (!emailOk || !passOk) {
    const after = await deps.rpc.call<Status>('record_login_failure', { p_now: now.toISOString() });
    return { ok: false, message: after.locked ? lockedMsg(after) : LOGIN_FAILED };
  }

  await deps.rpc.call('clear_login_failures', {});
  return { ok: true, token: await createSessionToken(cfg, now), message: 'เข้าสู่ระบบแล้ว' };
}
