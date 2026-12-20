'use client';

import { useActionState, useEffect } from 'react';
import type { ActionState } from '@/lib/admin/handlers';

type Props = {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  canRun: boolean;
  cost: number;
  adminLeft: number;
  totalLeft: number;
  disabledReason: string | null;
  retryAtIso: string | null;
};

export function LiveCheckPanel(p: Props) {
  const [state, formAction, pending] = useActionState(p.action, null);

  // พอครบ 30 นาทีแล้ว โหลดหน้าใหม่ให้ปุ่มกดได้เอง
  useEffect(() => {
    if (!p.retryAtIso) return;
    const ms = new Date(p.retryAtIso).getTime() - Date.now() + 1500;
    if (ms <= 0 || ms > 60 * 60_000) return;
    const t = setTimeout(() => window.location.reload(), ms);
    return () => clearTimeout(t);
  }, [p.retryAtIso]);

  return (
    <form action={formAction} className="live-check">
      <button type="submit" className="btn btn-primary" disabled={!p.canRun || pending}>
        {pending ? 'กำลังเช็ก…' : 'เช็กตัวเลขสดตอนนี้'}
      </button>
      <p className="muted small">
        จะใช้โควตา {p.cost} ครั้ง · ส่วนของ admin วันนี้เหลือ {p.adminLeft} ครั้ง · ทั้งระบบเหลือ {p.totalLeft} ครั้ง
      </p>
      {p.disabledReason && <p className="notice">{p.disabledReason}</p>}
      {state && (
        <p className={state.ok ? 'notice notice-ok' : 'notice notice-error'} role="status">
          {state.message}
        </p>
      )}
    </form>
  );
}
