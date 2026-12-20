import { supabaseRpc } from '@/lib/db/supabase';
import { LiveSearch } from '@/components/search/LiveSearch';
import { liveSearchAction } from './actions';

export const dynamic = 'force-dynamic';

type Job = { id: number; title: string; company: string; location: string; apply_url: string; category: string };

export default async function Home({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  let jobs: Job[] = [];
  let error = false;
  try {
    jobs = await supabaseRpc().call<Job[]>('search_jobs', { p_q: q, p_now: new Date().toISOString(), p_limit: 50 });
  } catch {
    error = true;
  }
  return (
    <main className="home">
      <header className="home-header">
        <h1>หางาน<span className="accent">กรุงเทพ</span></h1>
        <form className="search" action="/">
          <input name="q" defaultValue={q} placeholder="ตำแหน่ง หรือชื่อบริษัท" aria-label="คำค้น" />
          <button className="btn btn-primary" type="submit">ค้นหา</button>
        </form>
      </header>
      <LiveSearch q={q} action={liveSearchAction} />
      <h2 className="section-title">งานที่เราเก็บไว้</h2>
      {error ? (
        <p className="notice">โหลดงานไม่สำเร็จ ลองใหม่อีกครั้ง</p>
      ) : jobs.length === 0 ? (
        <p className="empty">ยังไม่มีงานในระบบ</p>
      ) : (
        <ul className="job-list">
          {jobs.map((j) => (
            <li key={j.id} className="job">
              <a href={j.apply_url} target="_blank" rel="noopener noreferrer nofollow">{j.title}</a>
              <span className="muted small">{j.company} · {j.location} · {j.category}</span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
