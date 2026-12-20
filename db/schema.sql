-- =====================================================================
-- แอปหางานกรุงเทพ: ตาราง + ฟังก์ชัน + สิทธิ์ (สำหรับ Neon / Postgres)
-- วิธีใช้: วางทั้งไฟล์ใน Neon > SQL Editor แล้วกด Run (รันซ้ำได้ ไม่ทำข้อมูลเดิมพัง)
-- เวลาเก็บเป็น timestamptz (UTC) ทั้งหมด "วัน" ของโควตา/การเช็กใช้เวลาไทย (Asia/Bangkok)
-- ทุกฟังก์ชันรับ p_now เพื่อให้ทดสอบได้ และถูกเรียกจากเซิร์ฟเวอร์ของเว็บเท่านั้น (ผ่าน DATABASE_URL)
-- =====================================================================

-- ---------- ตาราง ----------

create table if not exists public.jobs (
  id            bigint generated always as identity primary key,
  source        text not null,                -- 'jooble' หรือ 'company:<ats>:<slug>'
  external_id   text not null,
  title         text not null default '',
  company       text not null default '',
  location      text not null default '',
  apply_url     text,
  posted_at     timestamptz,
  expires_at    timestamptz,
  dedupe_key    text not null,
  category      text not null,
  is_bangkok    boolean not null,
  is_complete   boolean not null,
  first_seen_at timestamptz not null,
  last_seen_at  timestamptz not null,
  unique (source, external_id),
  constraint jobs_category_chk check (category in (
    'การตลาด','แอดมิน/ธุรการ','ขาย','บัญชี/การเงิน','HR','IT/เทค','บริการลูกค้า','โลจิสติกส์','อื่นๆ'))
);
create index if not exists jobs_dedupe_idx on public.jobs (dedupe_key);
create index if not exists jobs_last_seen_idx on public.jobs (last_seen_at);

create table if not exists public.cron_runs (
  id          bigint generated always as identity primary key,
  started_at  timestamptz not null,
  finished_at timestamptz,
  status      text not null default 'running' check (status in ('running','success','partial','failed'))
);

create table if not exists public.ingest_runs (
  id          bigint generated always as identity primary key,
  source      text not null,
  started_at  timestamptz not null,
  finished_at timestamptz,
  status      text not null default 'running' check (status in ('running','success','partial','failed')),
  error       text,
  jobs_count  integer not null default 0,
  calls_used  integer not null default 0
);
create index if not exists ingest_runs_source_idx on public.ingest_runs (source, started_at desc);

create table if not exists public.api_usage (
  day      date not null,                                  -- วันตามเวลาไทย
  consumer text not null check (consumer in ('cron','admin','user')),
  calls    integer not null default 0 check (calls >= 0),
  primary key (day, consumer)
);

create table if not exists public.live_checks (
  id              bigint generated always as identity primary key,
  started_at      timestamptz not null,
  finished_at     timestamptz,
  status          text not null default 'running' check (status in ('running','success','failed')),
  total_count     integer,
  category_counts jsonb,
  calls_reserved  integer not null default 0,
  calls_used      integer not null default 0,
  error           text
);
create index if not exists live_checks_started_idx on public.live_checks (started_at desc);

create table if not exists public.manual_sources (
  id                bigint generated always as identity primary key,
  name              text not null unique,
  approx_count      integer not null default 0 check (approx_count >= 0),
  checked_on        date not null,
  permission_status text not null default 'ยังไม่ขอ'
                    check (permission_status in ('ยังไม่ขอ','ส่งอีเมลแล้ว','รอตอบ','อนุญาต','ปฏิเสธ')),
  notes             text not null default '',
  updated_at        timestamptz not null default now()
);

create table if not exists public.company_sources (
  id      bigint generated always as identity primary key,
  name    text not null,
  ats     text not null check (ats in ('greenhouse','lever','workable')),
  slug    text not null check (slug ~ '^[A-Za-z0-9_-]+$'),
  enabled boolean not null default true,
  unique (ats, slug)
);

-- ---------- ข้อมูลเริ่มต้น (เช็กด้วยมือ 20 ธ.ค. 2026) ----------
insert into public.manual_sources (name, approx_count, checked_on, permission_status, notes) values
  ('JobThai',   17600, date '2026-12-20', 'ยังไม่ขอ', ''),
  ('JobsDB',    11655, date '2026-12-20', 'ยังไม่ขอ', ''),
  ('JobTopGun',  3959, date '2026-12-20', 'ยังไม่ขอ', '')
on conflict (name) do nothing;

-- ล็อกอิน admin ผิด (ไว้กันการสุ่มเดารหัสผ่าน)
create table if not exists public.login_failures (
  id bigint generated always as identity primary key,
  at timestamptz not null
);
create index if not exists login_failures_at_idx on public.login_failures (at);

-- ---------- สิทธิ์ (RLS) ----------
alter table public.jobs            enable row level security;
alter table public.cron_runs       enable row level security;
alter table public.ingest_runs     enable row level security;
alter table public.api_usage       enable row level security;
alter table public.live_checks     enable row level security;
alter table public.manual_sources  enable row level security;
alter table public.company_sources enable row level security;
-- ไม่มี policy เลย = บัญชีอื่นนอกจากเจ้าของฐานข้อมูลอ่าน/เขียนไม่ได้ (เว็บใช้บัญชีเจ้าของผ่าน DATABASE_URL)
drop policy if exists jobs_public_read on public.jobs;
alter table public.login_failures  enable row level security;

-- ---------- ฟังก์ชันช่วย ----------

create or replace function public.thai_day(p_now timestamptz)
returns date language sql immutable as $$
  select (p_now at time zone 'Asia/Bangkok')::date
$$;

-- สถานะของแต่ละงาน: exclusion = null แปลว่า "พร้อมแสดง"
-- ลำดับเหตุผล: ข้อมูลไม่ครบ -> นอกกรุงเทพ -> หมดอายุ -> ซ้ำ (งานละ 1 เหตุผล)
-- งานซ้ำ: dedupe_key เดียวกัน คนที่ได้เครดิต = เจอก่อน แล้วตามด้วย jooble ก่อน แล้วชื่อแหล่ง แล้ว id
create or replace function public.job_status(p_now timestamptz)
returns table (id bigint, source text, category text, title text, exclusion text)
language sql stable as $$
  with base as (
    select j.id, j.source, j.category, j.title, j.dedupe_key, j.first_seen_at,
      case
        when not j.is_complete then 'incomplete'
        when not j.is_bangkok then 'outside'
        when (j.expires_at is not null and j.expires_at < p_now)
          or (j.expires_at is null and coalesce(j.posted_at, j.first_seen_at) < p_now - interval '30 days')
          then 'expired'
      end as pre
    from public.jobs j
  ), ranked as (
    select b.*,
      case when b.pre is null then
        row_number() over (
          partition by b.dedupe_key, (b.pre is null)
          order by b.first_seen_at, (case when b.source = 'jooble' then 0 else 1 end), b.source, b.id)
      end as rn
    from base b
  )
  select r.id, r.source, r.category, r.title,
         coalesce(r.pre, case when r.rn > 1 then 'duplicate' end)
  from ranked r
$$;

-- ---------- โควตา Jooble ----------

-- ใช้โควตาแบบ "เช็ก + หัก" ในขั้นเดียว (ล็อกกันชนกัน) คืน true ถ้าหักได้
create or replace function public.try_consume_quota(
  p_now timestamptz, p_consumer text, p_calls integer, p_consumer_cap integer, p_total_cap integer)
returns boolean language plpgsql as $$
declare
  v_day date := public.thai_day(p_now);
  v_mine integer; v_total integer;
begin
  if p_calls <= 0 then return true; end if;
  perform pg_advisory_xact_lock(hashtext('jooble_quota'));
  select coalesce(sum(calls) filter (where consumer = p_consumer), 0), coalesce(sum(calls), 0)
    into v_mine, v_total from public.api_usage where day = v_day;
  if v_mine + p_calls > p_consumer_cap or v_total + p_calls > p_total_cap then
    return false;
  end if;
  insert into public.api_usage (day, consumer, calls) values (v_day, p_consumer, p_calls)
  on conflict (day, consumer) do update set calls = public.api_usage.calls + excluded.calls;
  return true;
end $$;

create or replace function public.quota_today(p_now timestamptz)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'day', public.thai_day(p_now)::text,
    'cron',  coalesce(sum(calls) filter (where consumer = 'cron'), 0),
    'admin', coalesce(sum(calls) filter (where consumer = 'admin'), 0),
    'user',  coalesce(sum(calls) filter (where consumer = 'user'), 0),
    'total', coalesce(sum(calls), 0))
  from public.api_usage where day = public.thai_day(p_now)
$$;

-- ---------- เช็กสด (กล่อง B) ----------

-- เช็กครั้งไหน "นับเวลาพัก 30 นาที": สำเร็จ / พังแต่ใช้โควตาไปแล้ว / กำลังรัน (ไม่เกิน 5 นาที)
create or replace function public.live_check_cooldown_from(p_now timestamptz)
returns timestamptz language sql stable as $$
  select max(started_at) from public.live_checks
  where status = 'success'
     or (status = 'failed' and calls_used > 0)
     or (status = 'running' and started_at > p_now - interval '5 minutes')
$$;

-- "เช็ก + จอง" ในขั้นเดียว: ผ่านเงื่อนไขแล้วจองโควตาเต็มจำนวนไว้ก่อน (ใช้ไม่หมดจะคืนตอนจบ)
create or replace function public.reserve_live_check(
  p_now timestamptz, p_cost integer, p_cooldown_minutes integer, p_admin_cap integer, p_total_cap integer)
returns jsonb language plpgsql as $$
declare
  v_from timestamptz; v_id bigint; v_q jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('live_check'));
  -- เคลียร์รอบที่ค้าง (เกิน 5 นาที) ให้เป็น "พัง"
  update public.live_checks
     set status = 'failed', finished_at = p_now,
         error = coalesce(error, 'การเช็กค้างนานเกินไป (ระบบหยุดกลางทาง)'),
         calls_used = calls_reserved
   where status = 'running' and started_at <= p_now - interval '5 minutes';

  if exists (select 1 from public.live_checks where status = 'running') then
    return jsonb_build_object('ok', false, 'reason', 'running');
  end if;

  v_from := public.live_check_cooldown_from(p_now);
  if v_from is not null and v_from > p_now - make_interval(mins => p_cooldown_minutes) then
    return jsonb_build_object('ok', false, 'reason', 'cooldown',
      'retry_at', v_from + make_interval(mins => p_cooldown_minutes));
  end if;

  if not public.try_consume_quota(p_now, 'admin', p_cost, p_admin_cap, p_total_cap) then
    v_q := public.quota_today(p_now);
    return jsonb_build_object('ok', false, 'reason', 'quota', 'quota', v_q);
  end if;

  insert into public.live_checks (started_at, status, calls_reserved)
  values (p_now, 'running', p_cost) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- จบการเช็ก: บันทึกผล + คืนโควตาส่วนที่ไม่ได้ใช้ (คืนให้วันที่จอง)
create or replace function public.finish_live_check(
  p_id bigint, p_now timestamptz, p_status text, p_total integer,
  p_categories jsonb, p_calls_used integer, p_error text)
returns jsonb language plpgsql as $$
declare
  v_row public.live_checks;
  v_used integer;
  v_refund integer;
begin
  select * into v_row from public.live_checks where id = p_id for update;
  if not found or v_row.status <> 'running' then
    return jsonb_build_object('ok', false);
  end if;
  v_used := least(greatest(p_calls_used, 0), v_row.calls_reserved);
  v_refund := v_row.calls_reserved - v_used;
  update public.live_checks set
    finished_at = p_now,
    status = p_status,
    total_count = case when p_status = 'success' then p_total end,
    category_counts = case when p_status = 'success' then p_categories end,
    calls_used = v_used,
    error = p_error
  where id = p_id;
  if v_refund > 0 then
    update public.api_usage set calls = greatest(calls - v_refund, 0)
     where day = public.thai_day(v_row.started_at) and consumer = 'admin';
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- กล่อง C ----------
create or replace function public.save_manual_source(
  p_id bigint, p_now timestamptz, p_count integer, p_status text, p_notes text)
returns jsonb language plpgsql as $$
declare v_row public.manual_sources;
begin
  update public.manual_sources set
    approx_count = p_count,
    permission_status = p_status,
    notes = coalesce(p_notes, ''),
    checked_on = public.thai_day(p_now),
    updated_at = p_now
  where id = p_id
  returning * into v_row;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  return jsonb_build_object('ok', true, 'row', to_jsonb(v_row));
end $$;

-- ---------- ดึงงาน (cron) ----------

-- เริ่มรอบ cron: ถ้ามีรอบที่เริ่มภายใน p_skip_hours แล้ว ให้ข้าม (กัน Vercel ยิงซ้ำ)
create or replace function public.cron_begin(p_now timestamptz, p_skip_hours integer)
returns jsonb language plpgsql as $$
declare v_id bigint;
begin
  perform pg_advisory_xact_lock(hashtext('cron_ingest'));
  if exists (select 1 from public.cron_runs
             where started_at > p_now - make_interval(hours => p_skip_hours)) then
    return jsonb_build_object('ok', false, 'reason', 'recent_run');
  end if;
  insert into public.cron_runs (started_at) values (p_now) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.cron_finish(p_id bigint, p_now timestamptz, p_status text)
returns jsonb language sql as $$
  update public.cron_runs set finished_at = p_now, status = p_status where id = p_id;
  select jsonb_build_object('ok', true);
$$;

create or replace function public.start_ingest_run(p_source text, p_now timestamptz)
returns bigint language sql as $$
  insert into public.ingest_runs (source, started_at) values (p_source, p_now) returning id;
$$;

create or replace function public.finish_ingest_run(
  p_id bigint, p_now timestamptz, p_status text, p_jobs_count integer, p_calls_used integer, p_error text)
returns jsonb language sql as $$
  update public.ingest_runs set finished_at = p_now, status = p_status,
    jobs_count = p_jobs_count, calls_used = p_calls_used, error = p_error
  where id = p_id;
  select jsonb_build_object('ok', true);
$$;

-- บันทึกงาน: ถ้าเจองานเดิมในแหล่งเดียวกัน อัปเดตของเดิม (ไม่สร้างใหม่ และไม่เปลี่ยน first_seen_at)
create or replace function public.upsert_jobs(p_source text, p_now timestamptz, p_jobs jsonb)
returns integer language plpgsql as $$
declare v_count integer;
begin
  insert into public.jobs (source, external_id, title, company, location, apply_url, posted_at,
                           expires_at, dedupe_key, category, is_bangkok, is_complete,
                           first_seen_at, last_seen_at)
  select distinct on (x.external_id)
         p_source, x.external_id, coalesce(x.title, ''), coalesce(x.company, ''), coalesce(x.location, ''),
         x.apply_url, x.posted_at, x.expires_at, x.dedupe_key, x.category, x.is_bangkok, x.is_complete,
         p_now, p_now
  from jsonb_to_recordset(p_jobs) as x(
    external_id text, title text, company text, location text, apply_url text,
    posted_at timestamptz, expires_at timestamptz, dedupe_key text, category text,
    is_bangkok boolean, is_complete boolean)
  where x.external_id is not null and x.external_id <> ''
  on conflict (source, external_id) do update set
    title = excluded.title, company = excluded.company, location = excluded.location,
    apply_url = excluded.apply_url, posted_at = excluded.posted_at, expires_at = excluded.expires_at,
    dedupe_key = excluded.dedupe_key, category = excluded.category,
    is_bangkok = excluded.is_bangkok, is_complete = excluded.is_complete,
    last_seen_at = excluded.last_seen_at;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ลบงานที่ไม่เห็นมาเกิน 90 วัน (ไม่ให้เกินพื้นที่ฟรี)
create or replace function public.prune_old_jobs(p_now timestamptz)
returns integer language plpgsql as $$
declare v_count integer;
begin
  delete from public.jobs where last_seen_at < p_now - interval '90 days';
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create or replace function public.list_company_sources()
returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'ats', ats, 'slug', slug) order by id), '[]'::jsonb)
  from public.company_sources where enabled
$$;

-- ---------- หน้าค้นของ user ----------
create or replace function public.search_jobs(p_q text, p_now timestamptz, p_limit integer)
returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.first_seen_at desc, t.id desc), '[]'::jsonb)
  from (
    select j.id, j.title, j.company, j.location, j.apply_url, j.category, j.first_seen_at
    from public.job_status(p_now) s join public.jobs j on j.id = s.id
    where s.exclusion is null
      and (coalesce(trim(p_q), '') = ''
           or j.title ilike '%' || trim(p_q) || '%'
           or j.company ilike '%' || trim(p_q) || '%')
    order by j.first_seen_at desc, j.id desc
    limit greatest(least(p_limit, 100), 1)
  ) t
$$;

-- ---------- ข้อมูลทั้งหมดของหน้า /admin (เรียกครั้งเดียว) ----------
create or replace function public.admin_dashboard(p_now timestamptz)
returns jsonb language sql stable as $$
  with s as (select * from public.job_status(p_now)),
  cats(name, ord) as (values
    ('การตลาด',1),('แอดมิน/ธุรการ',2),('ขาย',3),('บัญชี/การเงิน',4),('HR',5),
    ('IT/เทค',6),('บริการลูกค้า',7),('โลจิสติกส์',8),('อื่นๆ',9)),
  last_runs as (
    select distinct on (source) source, started_at, finished_at, status, error
    from public.ingest_runs order by source, started_at desc),
  srcs as (
    select source from s union select source from last_runs),
  by_source as (
    select x.source,
           (select count(*) from s where s.source = x.source and s.exclusion is null) as ready,
           (select count(*) from s where s.source = x.source) as total,
           lr.started_at as last_run_at, lr.finished_at as last_finished_at,
           lr.status as last_status, lr.error as last_error
    from srcs x left join last_runs lr on lr.source = x.source)
  select jsonb_build_object(
    'now', p_now,
    'total',      (select count(*) from s),
    'ready',      (select count(*) from s where exclusion is null),
    'jooble_ready', (select count(*) from s where exclusion is null and source = 'jooble'),
    'excluded', jsonb_build_object(
      'incomplete', (select count(*) from s where exclusion = 'incomplete'),
      'outside',    (select count(*) from s where exclusion = 'outside'),
      'expired',    (select count(*) from s where exclusion = 'expired'),
      'duplicate',  (select count(*) from s where exclusion = 'duplicate')),
    'by_source', coalesce((select jsonb_agg(to_jsonb(b) order by b.ready desc, b.source) from by_source b), '[]'::jsonb),
    'by_category', (select jsonb_agg(jsonb_build_object('category', c.name,
          'ready', (select count(*) from s where s.exclusion is null and s.category = c.name))
          order by (select count(*) from s where s.exclusion is null and s.category = c.name) desc, c.ord)
        from cats c),
    'other_titles', coalesce((select jsonb_agg(t.title order by t.title)
        from (select distinct title from s where exclusion is null and category = 'อื่นๆ' order by title limit 300) t),
        '[]'::jsonb),
    'jobs_updated_at', (select max(finished_at) from public.ingest_runs where status in ('success','partial')),
    'latest_success_check', (select to_jsonb(l) from public.live_checks l
        where status = 'success' order by started_at desc limit 1),
    'latest_check', (select to_jsonb(l) from public.live_checks l order by started_at desc limit 1),
    'cooldown_from', public.live_check_cooldown_from(p_now),
    'quota', public.quota_today(p_now),
    'manual_sources', coalesce((select jsonb_agg(to_jsonb(m) order by m.approx_count desc, m.id)
        from public.manual_sources m), '[]'::jsonb)
  )
$$;

-- ---------- ล็อกอิน admin: ผิด 5 ครั้งใน 15 นาที = ล็อก 15 นาที ----------
create or replace function public.login_status(p_now timestamptz)
returns jsonb language sql stable as $$
  with recent as (
    select count(*) as n, max(at) as last_at from public.login_failures
    where at > p_now - interval '15 minutes'
  )
  select case when n >= 5
    then jsonb_build_object('locked', true, 'retry_at', last_at + interval '15 minutes')
    else jsonb_build_object('locked', false) end
  from recent
$$;

create or replace function public.record_login_failure(p_now timestamptz)
returns jsonb language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtext('login_failures'));
  insert into public.login_failures (at) values (p_now);
  delete from public.login_failures where at < p_now - interval '1 day';
  return public.login_status(p_now);
end $$;

create or replace function public.clear_login_failures()
returns boolean language sql as $$
  delete from public.login_failures;
  select true
$$;

-- ---------- สิทธิ์เรียกฟังก์ชัน: เฉพาะเจ้าของฐานข้อมูล (คือบัญชีที่เว็บใช้) ----------
revoke execute on all functions in schema public from public;
