import { requireAdmin } from '@/lib/auth/admin';

// เช็กสิทธิ์ทุกครั้ง (ไม่ cache) ไม่ใช่ admin = 404 หน้าตาเหมือนหน้าที่ไม่มีอยู่จริงทุกอย่าง
// (จึงไม่ใส่ title/metadata ที่ระดับ layout เพราะจะติดไปกับหน้า 404 แล้วบอกใบ้ว่ามีหน้านี้)
export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <>{children}</>;
}
