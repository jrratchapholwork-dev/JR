import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth/admin';
import { dbRpc } from '@/lib/db/neon';
import { loadDashboard } from '@/lib/admin/dashboard';
import { Dashboard } from '@/components/admin/Dashboard';
import { runLiveCheckAction, saveManualSourceAction } from './actions';
import { logoutAction } from '../login/actions';

export const dynamic = 'force-dynamic';

// metadata ใส่เฉพาะเมื่อเป็น admin แล้ว (ไม่ใช่ admin -> 404 ธรรมดา)
export async function generateMetadata(): Promise<Metadata> {
  await requireAdmin();
  return { title: 'ภาพรวมงาน', robots: { index: false, follow: false } };
}

export default async function AdminPage() {
  // layout กับ page ทำงานพร้อมกันได้ จึงเช็กสิทธิ์ซ้ำที่นี่ก่อนอ่านข้อมูลใดๆ
  await requireAdmin();
  const now = new Date();
  const data = await loadDashboard(dbRpc(), now);
  return <Dashboard data={data} now={now} liveCheckAction={runLiveCheckAction} saveManualAction={saveManualSourceAction} logoutAction={logoutAction} />;
}
