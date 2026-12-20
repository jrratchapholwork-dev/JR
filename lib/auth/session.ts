import 'server-only';
import { cookies } from 'next/headers';
import { SESSION_COOKIE, authConfig, verifySessionToken } from './token';

/** อีเมลของ admin ถ้ามีบัตรผ่านที่ถูกต้อง (ตรวจลายเซ็นทุกครั้ง) ไม่มี = null */
export async function getCurrentUserEmail(): Promise<string | null> {
  const cfg = authConfig(process.env);
  if (!cfg) return null;
  try {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    return (await verifySessionToken(token, cfg, new Date())) ? cfg.email : null;
  } catch {
    return null;
  }
}
