'use client';

import { useActionState } from 'react';
import type { LiveSearchState } from '@/lib/search/liveSearch';

export function LiveSearch({ q, action }: { q: string; action: (p: LiveSearchState, fd: FormData) => Promise<LiveSearchState> }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <div className="live-search">
      <form action={formAction}>
        <input type="hidden" name="q" value={q} />
        <button className="btn" type="submit" disabled={pending || !q.trim()}>
          {pending ? 'กำลังค้น…' : 'ค้นสดจาก Jooble'}
        </button>
      </form>
      {state && <p className={state.ok ? 'muted small' : 'notice'}>{state.message}</p>}
      {state?.results.length ? (
        <ul className="job-list">
          {state.results.map((j, i) => (
            <li key={i} className="job">
              <a href={j.apply_url} target="_blank" rel="noopener noreferrer nofollow">{j.title}</a>
              <span className="muted small">{j.company} · {j.location}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
