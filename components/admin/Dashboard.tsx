// หน้าภาพรวม /admin (แสดงผลอย่างเดียว ข้อมูลส่งเข้ามาทาง props)
import type { DashboardData } from '@/lib/admin/dashboard';
import { capturePercent, sharePercent, sourceLabel } from '@/lib/admin/dashboard';
import type { ActionState } from '@/lib/admin/handlers';
import { isStale } from '@/lib/admin/manualSource';
import { EXCLUSION_LABELS } from '@/lib/jobs/rules';
import { LIVE_CHECK_KEYWORDS } from '@/lib/jobs/categories';
import { liveCheckAvailability, TOTAL_CAP } from '@/lib/quota';
import { formatThai, formatThaiDate, formatThaiTime, timeAgoThai } from '@/lib/time';
import { LiveCheckPanel } from './LiveCheckPanel';
import { ManualSourceCard } from './ManualSourceCard';

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;
type Props = { data: DashboardData; now: Date; liveCheckAction: Action; saveManualAction: Action; logoutAction?: () => Promise<void> };

const n = (x: number | null | undefined) => (x === null || x === undefined ? '—' : x.toLocaleString('en-US'));

const RUN_STATUS: Record<string, { label: string; cls: string }> = {
  success: { label: 'สำเร็จ', cls: 'badge-ok' },
  partial: { label: 'สำเร็จบางส่วน', cls: 'badge-warn' },
  failed: { label: 'พัง', cls: 'badge-error' },
  running: { label: 'กำลังดึง', cls: 'badge' },
};

function Updated({ at, now, empty }: { at: string | null | undefined; now: Date; empty: string }) {
  if (!at) return <p className="muted small">{empty}</p>;
  return (
    <p className="muted small">
      อัปเดตล่าสุด: {formatThai(at)} ({timeAgoThai(at, now)})
    </p>
  );
}

export function Dashboard({ data, now, liveCheckAction, saveManualAction, logoutAction }: Props) {
  const success = data.latest_success_check;
  const latest = data.latest_check;
  const latestFailed = latest && latest.status === 'failed' && (!success || latest.started_at > success.started_at);
  const manualTotal = data.manual_sources.reduce((s, m) => s + m.approx_count, 0);
  const manualUpdated = data.manual_sources.reduce<string | null>(
    (max, m) => (!max || m.updated_at > max ? m.updated_at : max), null);
  const avail = liveCheckAvailability(data.cooldown_from, data.quota, now);
  const totalLeft = Math.max(0, TOTAL_CAP - data.quota.total);
  const pct = capturePercent(data.jooble_ready, success?.total_count);
  const empty = data.total === 0;

  let disabledReason: string | null = null;
  if (!avail.ok && avail.reason === 'cooldown') {
    disabledReason = `เพิ่งเช็กไป กดได้อีกครั้งตอน ${formatThaiTime(avail.retryAt)} น. (เว้น 30 นาทีเพื่อประหยัดโควตา)`;
  } else if (!avail.ok && avail.reason === 'quota') {
    disabledReason = `โควตาไม่พอ: ต้องใช้ ${avail.cost} ครั้ง แต่ส่วนของ admin วันนี้เหลือ ${avail.adminLeft} ครั้ง (รีเซ็ตเที่ยงคืนเวลาไทย)`;
  }

  return (
    <main className="admin">
      <header className="admin-header">
        <h1>ภาพรวมงาน</h1>
        <p className="muted small">เวลาทั้งหมดเป็นเวลาไทย · ตอนนี้ {formatThai(now)}</p>
        {logoutAction && (
          <form action={logoutAction} className="logout">
            <button className="btn btn-ghost">ออกจากระบบ</button>
          </form>
        )}
      </header>

      {/* ---------- แถบบน 3 ตัวเลข ---------- */}
      <section className="stats" aria-label="ตัวเลขหลัก">
        <div className="stat">
          <span className="stat-label">งานในระบบเรา (พร้อมแสดง)</span>
          <span className="stat-value">{n(data.ready)}</span>
          <Updated at={data.jobs_updated_at} now={now} empty="ยังไม่เคยดึงงาน" />
        </div>
        <div className="stat">
          <span className="stat-label">Jooble มีจริง (กรุงเทพ)</span>
          <span className="stat-value">{n(success?.total_count)}</span>
          <Updated at={success?.finished_at} now={now} empty="ยังไม่เคยเช็กสด" />
        </div>
        <div className="stat">
          <span className="stat-label">แหล่งที่ยังดึงไม่ได้ (กรอกเอง)</span>
          <span className="stat-value">{n(manualTotal)}</span>
          <Updated at={manualUpdated} now={now} empty="ยังไม่มีข้อมูล" />
        </div>
      </section>

      {/* ---------- กล่อง A ---------- */}
      <section className="box">
        <h2>A · งานในระบบเรา</h2>
        <p className="muted small">นับจากฐานข้อมูลของเรา ไม่เสียโควตา</p>

        {empty ? (
          <p className="empty">ยังไม่มีงานในระบบ (ระบบจะดึงงานอัตโนมัติทุกวันตี 3)</p>
        ) : (
          <>
            <div className="summary">
              <div>
                <span className="big">{n(data.ready)}</span> <span>งานพร้อมแสดง</span>
              </div>
              <div className="muted">จากทั้งหมด {n(data.total)} งาน</div>
            </div>
            <ul className="excluded">
              {(Object.keys(EXCLUSION_LABELS) as (keyof typeof EXCLUSION_LABELS)[]).map((k) => (
                <li key={k}>
                  <span>{EXCLUSION_LABELS[k]}</span>
                  <span>{n(data.excluded[k])}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {data.by_source.length > 0 && (
          <>
            <h3>แยกตามแหล่ง</h3>
            <div className="table-wrap">
              <table className="src-table">
                <thead>
                  <tr><th>แหล่ง</th><th className="num">พร้อมแสดง</th><th className="num">%</th><th>ดึงล่าสุด</th><th>รอบล่าสุด</th></tr>
                </thead>
                <tbody>
                  {data.by_source.map((s) => {
                    const st = s.last_status ? RUN_STATUS[s.last_status] : null;
                    return (
                      <tr key={s.source}>
                        <td className="src-name">{sourceLabel(s.source)}</td>
                        <td className="num">{n(s.ready)}</td>
                        <td className="num">{sharePercent(s.ready, data.ready)}%</td>
                        <td className="nowrap">{formatThai(s.last_finished_at ?? s.last_run_at)}</td>
                        <td>
                          {st ? <span className={`badge ${st.cls}`} title={s.last_error ?? ''}>{st.label}</span> : '—'}
                          {s.last_error && <div className="error-text small">{s.last_error}</div>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {!empty && (
          <>
            <h3>แยกตามสายงาน</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>สายงาน</th><th className="num">พร้อมแสดง</th><th className="num">%</th></tr></thead>
                <tbody>
                  {data.by_category.map((c) => (
                    <tr key={c.category}>
                      <td>
                        {c.category === 'อื่นๆ' && data.other_titles.length > 0 ? (
                          <details>
                            <summary>อื่นๆ (กดดูชื่อตำแหน่ง)</summary>
                            <ul className="titles">
                              {data.other_titles.map((t) => <li key={t}>{t}</li>)}
                            </ul>
                          </details>
                        ) : c.category}
                      </td>
                      <td className="num">{n(c.ready)}</td>
                      <td className="num">{sharePercent(c.ready, data.ready)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* ---------- กล่อง B ---------- */}
      <section className="box">
        <h2>B · ตัวเลขที่ต้องถามแหล่งสดๆ</h2>
        <p className="muted small">ถาม Jooble ว่าตอนนี้มีงานในกรุงเทพกี่งาน (ใช้แค่ยอดรวม ไม่ดึงรายละเอียดงาน)</p>

        <LiveCheckPanel
          action={liveCheckAction}
          canRun={avail.ok}
          cost={avail.cost}
          adminLeft={avail.adminLeft}
          totalLeft={totalLeft}
          disabledReason={disabledReason}
          retryAtIso={!avail.ok && avail.reason === 'cooldown' ? avail.retryAt.toISOString() : null}
        />

        {latestFailed && (
          <p className="notice notice-error">
            เช็กครั้งล่าสุด ({formatThai(latest!.started_at)}) ไม่สำเร็จ: {latest!.error ?? 'ไม่ทราบสาเหตุ'}
            {success ? ' — ด้านล่างคือผลครั้งล่าสุดที่สำเร็จ' : ''}
          </p>
        )}

        {!success ? (
          <p className="empty">ยังไม่เคยเช็กสด</p>
        ) : (
          <>
            <p>
              เช็กล่าสุดเมื่อ: <strong>{formatThai(success.finished_at ?? success.started_at)}</strong>{' '}
              <span className="muted">({timeAgoThai(success.finished_at ?? success.started_at, now)})</span>
            </p>
            <div className="compare">
              <div><span className="muted small">Jooble มีจริง</span><strong>{n(success.total_count)}</strong></div>
              <div><span className="muted small">ในระบบเรา (จาก Jooble)</span><strong>{n(data.jooble_ready)}</strong></div>
              <div>
                <span className="muted small">เราเก็บได้</span>
                <strong>{pct === null ? '—' : pct === 0 && data.jooble_ready > 0 ? '<0.1%' : `${pct}%`}</strong>
              </div>
            </div>
            {pct !== null && pct > 100 && (
              <p className="muted small">
                เกิน 100% ได้ เพราะเราเก็บงานสะสมไว้หลายวัน ส่วน Jooble นับเฉพาะงานที่เปิดอยู่ตอนนี้
              </p>
            )}
            {success.category_counts && (
              <>
                <h3>Jooble แยกตามสายงาน (โดยประมาณ)</h3>
                <p className="muted small">งานหนึ่งอาจถูกนับในหลายคำค้น ผลรวมจึงไม่เท่ายอดรวม</p>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>สายงาน</th><th className="num">Jooble มี (โดยประมาณ)</th></tr></thead>
                    <tbody>
                      {LIVE_CHECK_KEYWORDS
                        .map((k) => ({ c: k.category, v: success.category_counts?.[k.category] ?? null }))
                        .sort((a, b) => (b.v ?? -1) - (a.v ?? -1))
                        .map((r) => (
                          <tr key={r.c}><td>{r.c}</td><td className="num">{n(r.v)}</td></tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}
      </section>

      {/* ---------- กล่อง C ---------- */}
      <section className="box">
        <h2>C · แหล่งที่ยังดึงไม่ได้ (ต้องขออนุญาต)</h2>
        <p className="notice">
          ระบบไม่ดึงและไม่เข้าเว็บเหล่านี้อัตโนมัติ ตัวเลขทั้งหมดมาจากที่คุณเช็กและกรอกเองเท่านั้น
        </p>
        {data.manual_sources.length === 0 ? (
          <p className="empty">ยังไม่มีแหล่งในรายการ</p>
        ) : (
          <div className="manual-list">
            {data.manual_sources.map((m) => (
              <ManualSourceCard
                key={m.id}
                action={saveManualAction}
                row={m}
                checkedOnLabel={formatThaiDate(m.checked_on)}
                stale={isStale(m.checked_on, now)}
              />
            ))}
          </div>
        )}
        <p className="muted small">รวมโดยประมาณ {n(manualTotal)} งาน</p>
      </section>
    </main>
  );
}
