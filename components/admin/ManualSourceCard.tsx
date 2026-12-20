'use client';

import { useActionState } from 'react';
import type { ActionState } from '@/lib/admin/handlers';
import { PERMISSION_STATUSES } from '@/lib/admin/manualSource';

type Props = {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  row: { id: number; name: string; approx_count: number; permission_status: string; notes: string };
  checkedOnLabel: string;
  stale: boolean;
};

export function ManualSourceCard({ action, row, checkedOnLabel, stale }: Props) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className={stale ? 'manual-card stale' : 'manual-card'}>
      <input type="hidden" name="id" value={row.id} />
      <div className="manual-head">
        <strong>{row.name}</strong>
        <span className="muted small">
          เช็กด้วยมือเมื่อ {checkedOnLabel}
          {stale && <span className="badge badge-warn">ควรเช็กใหม่</span>}
        </span>
      </div>
      <div className="manual-fields">
        <label>
          <span>จำนวนงานในกรุงเทพ (โดยประมาณ)</span>
          <input name="count" inputMode="numeric" defaultValue={row.approx_count.toLocaleString('en-US')} required />
        </label>
        <label>
          <span>สถานะขออนุญาต</span>
          <select name="status" defaultValue={row.permission_status}>
            {PERMISSION_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="full">
          <span>หมายเหตุ</span>
          <textarea name="notes" rows={2} defaultValue={row.notes} maxLength={1000} />
        </label>
      </div>
      <div className="manual-actions">
        <button type="submit" className="btn" disabled={pending}>{pending ? 'กำลังบันทึก…' : 'บันทึก'}</button>
        {state && <span className={state.ok ? 'ok-text' : 'error-text'} role="status">{state.message}</span>}
      </div>
    </form>
  );
}
