import type { Rpc } from '../db/rpc';
import type { QuotaToday } from '../quota';
import type { PermissionStatus } from './manualSource';

export type SourceRow = {
  source: string; ready: number; total: number;
  last_run_at: string | null; last_finished_at: string | null;
  last_status: 'running' | 'success' | 'partial' | 'failed' | null; last_error: string | null;
};
export type LiveCheckRow = {
  id: number; started_at: string; finished_at: string | null;
  status: 'running' | 'success' | 'failed';
  total_count: number | null; category_counts: Record<string, number> | null;
  calls_used: number; calls_reserved: number; error: string | null;
};
export type ManualSourceRow = {
  id: number; name: string; approx_count: number; checked_on: string;
  permission_status: PermissionStatus; notes: string; updated_at: string;
};
export type DashboardData = {
  now: string;
  total: number; ready: number; jooble_ready: number;
  excluded: { incomplete: number; outside: number; expired: number; duplicate: number };
  by_source: SourceRow[];
  by_category: { category: string; ready: number }[];
  other_titles: string[];
  jobs_updated_at: string | null;
  latest_success_check: LiveCheckRow | null;
  latest_check: LiveCheckRow | null;
  cooldown_from: string | null;
  quota: QuotaToday;
  manual_sources: ManualSourceRow[];
};

export async function loadDashboard(rpc: Rpc, now: Date): Promise<DashboardData> {
  return rpc.call<DashboardData>('admin_dashboard', { p_now: now.toISOString() });
}

export function sourceLabel(source: string): string {
  if (source === 'jooble') return 'Jooble';
  const m = /^company:([^:]+):(.+)$/.exec(source);
  return m ? `หน้ารับสมัคร ${m[2]} (${m[1]})` : source;
}

/** % ที่เราเก็บได้ เทียบกับที่ Jooble มีจริง — ยังไม่เคยเช็ก/หารศูนย์ = null */
export function capturePercent(ours: number, real: number | null | undefined): number | null {
  if (real === null || real === undefined || real <= 0) return null;
  return Math.round((ours / real) * 1000) / 10;
}

export function sharePercent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
}
