// เช็กสิทธิ์ admin ฝั่งเซิร์ฟเวอร์ (ไม่ได้แค่ซ่อนปุ่ม)
import 'server-only';
import { notFound } from 'next/navigation';
import { getCurrentUserEmail } from './session';
import { isAdminEmail } from './isAdminEmail';

export { isAdminEmail };

/** ใช้ในหน้า /admin: ไม่ใช่ admin = หน้า 404 (ไม่บอกว่าหน้านี้มีอยู่) */
export async function requireAdmin(): Promise<string> {
  const email = await getCurrentUserEmail();
  if (!isAdminEmail(email, process.env.ADMIN_EMAIL)) notFound();
  return email!;
}

/** ใช้ในปุ่มที่ทำงานจริง (server action): ไม่ใช่ admin = ปฏิเสธ */
export async function assertAdminAction(): Promise<boolean> {
  const email = await getCurrentUserEmail();
  return isAdminEmail(email, process.env.ADMIN_EMAIL);
}
