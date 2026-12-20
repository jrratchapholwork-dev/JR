'use client';

import { useActionState } from 'react';
import { loginAction } from './actions';

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <form action={action} className="login">
      <label>
        <span>อีเมล</span>
        <input name="email" type="email" required autoComplete="username" />
      </label>
      <label>
        <span>รหัสผ่าน</span>
        <input name="password" type="password" required autoComplete="current-password" />
      </label>
      <button className="btn btn-primary" disabled={pending}>{pending ? 'กำลังตรวจ…' : 'เข้าสู่ระบบ'}</button>
      {state && <p className="muted small" role="status">{state.message}</p>}
    </form>
  );
}
