// บัตรผ่าน (cookie) ของ admin: ลงลายเซ็นด้วย SESSION_SECRET ปลอมหรือแก้ไม่ได้
// ใช้ Web Crypto ล้วน จึงทำงานได้ทั้งใน middleware (Edge) และฝั่งเซิร์ฟเวอร์ (Node)
// ลายเซ็นผูกกับอีเมล + รหัสผ่านปัจจุบัน: เปลี่ยนอย่างใดอย่างหนึ่ง = บัตรเก่าทุกใบใช้ไม่ได้ทันที

export const SESSION_COOKIE = 'bkk_admin';
export const SESSION_DAYS = 30;
export const MIN_SECRET_LENGTH = 32;
export const MIN_PASSWORD_LENGTH = 12;

export type AuthEnv = { ADMIN_EMAIL?: string; ADMIN_PASSWORD?: string; SESSION_SECRET?: string; [k: string]: string | undefined };
export type AuthConfig = { email: string; password: string; secret: string };

/** ค่าลับครบและยาวพอไหม ถ้าไม่ครบ = ปิดไว้ก่อน (ล็อกอินไม่ได้ และ /admin เป็น 404) */
export function authConfig(env: AuthEnv): AuthConfig | null {
  const email = (env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  const password = env.ADMIN_PASSWORD ?? '';
  const secret = env.SESSION_SECRET ?? '';
  if (!email || password.length < MIN_PASSWORD_LENGTH || secret.length < MIN_SECRET_LENGTH) return null;
  return { email, password, secret };
}

const enc = new TextEncoder();

async function hmac(secret: string, message: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

function toHex(b: Uint8Array): string {
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** เทียบข้อความ 2 ชุดโดยใช้เวลาเท่ากันเสมอ (กันการจับเวลาเพื่อเดารหัส) */
export async function safeEqual(a: string, b: string, secret: string): Promise<boolean> {
  const [x, y] = await Promise.all([hmac(secret, 'cmp|' + a), hmac(secret, 'cmp|' + b)]);
  return sameBytes(x, y);
}

function signingInput(cfg: AuthConfig, exp: number): string {
  // ใส่อีเมล + รหัสผ่านไว้ในสิ่งที่ลงลายเซ็น (ไม่ได้ใส่ลงใน cookie)
  return `admin-session|v1|${exp}|${cfg.email}|${cfg.password}`;
}

export async function createSessionToken(cfg: AuthConfig, now: Date): Promise<string> {
  const exp = Math.floor(now.getTime() / 1000) + SESSION_DAYS * 24 * 60 * 60;
  return `v1.${exp}.${toHex(await hmac(cfg.secret, signingInput(cfg, exp)))}`;
}

/** true เฉพาะบัตรที่ลายเซ็นถูกและยังไม่หมดอายุ */
export async function verifySessionToken(token: string | undefined | null, cfg: AuthConfig | null, now: Date): Promise<boolean> {
  if (!cfg || !token) return false;
  const m = /^v1\.(\d{1,12})\.([0-9a-f]{64})$/.exec(token);
  if (!m) return false;
  const exp = Number(m[1]);
  if (exp * 1000 <= now.getTime()) return false;
  const want = toHex(await hmac(cfg.secret, signingInput(cfg, exp)));
  return sameBytes(enc.encode(want), enc.encode(m[2]));
}
