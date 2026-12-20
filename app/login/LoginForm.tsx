'use client';

import { useActionState } from 'react';
import { sendMagicLink } from './actions';

export function LoginForm() {
  const [state, action, pending] = useActionState(sendMagicLink, null);
  return (
    <form action={action} className="login">
      <label>
        <span>อีเมล</span>
        <input name="email" type="email" required autoComplete="email" />
      </label>
      <button className="btn btn-primary" disabled={pending}>{pending ? 'กำลังส่ง…' : 'ส่งลิงก์ล็อกอิน'}</button>
      {state && <p className="muted small">{state.message}</p>}
    </form>
  );
}
