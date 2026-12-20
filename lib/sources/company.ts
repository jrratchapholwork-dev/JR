// หน้ารับสมัครของบริษัท: ดึงเฉพาะผ่าน API สาธารณะ "อย่างเป็นทางการ" ของระบบรับสมัคร (ATS) 3 เจ้านี้เท่านั้น
// ไม่เสียโควตา Jooble / ไม่เข้าเว็บหางานอื่นใดทั้งสิ้น (โดยเฉพาะ JobThai, JobsDB, JobTopGun — ห้ามเด็ดขาด)
import type { RawJob } from '../jobs/rules';

export type Ats = 'greenhouse' | 'lever' | 'workable';
export type CompanySource = { id: number; name: string; ats: Ats; slug: string };

const ALLOWED_HOSTS = new Set(['boards-api.greenhouse.io', 'api.lever.co', 'apply.workable.com']);

export function companyApiUrl(src: CompanySource): string {
  if (!/^[A-Za-z0-9_-]+$/.test(src.slug)) throw new Error('slug ไม่ถูกต้อง');
  const slug = encodeURIComponent(src.slug);
  switch (src.ats) {
    case 'greenhouse': return `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`;
    case 'lever': return `https://api.lever.co/v0/postings/${slug}?mode=json`;
    case 'workable': return `https://apply.workable.com/api/v1/widget/accounts/${slug}`;
    default: throw new Error('ระบบรับสมัครนี้ยังไม่รองรับ');
  }
}

export function companySourceKey(src: CompanySource): string {
  return `company:${src.ats}:${src.slug}`;
}

type Obj = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : undefined);

export function parseCompanyJobs(src: CompanySource, body: unknown): RawJob[] {
  const out: RawJob[] = [];
  if (src.ats === 'greenhouse') {
    const jobs = (body as Obj)?.jobs;
    if (!Array.isArray(jobs)) throw new Error('ข้อมูลจาก Greenhouse ผิดรูปแบบ');
    for (const j of jobs as Obj[]) {
      out.push({
        external_id: str(j.id) ?? '',
        title: str(j.title),
        company: src.name,
        location: str((j.location as Obj)?.name),
        apply_url: str(j.absolute_url),
        posted_at: str(j.updated_at),
      });
    }
  } else if (src.ats === 'lever') {
    if (!Array.isArray(body)) throw new Error('ข้อมูลจาก Lever ผิดรูปแบบ');
    for (const j of body as Obj[]) {
      const created = typeof j.createdAt === 'number' ? new Date(j.createdAt).toISOString() : undefined;
      out.push({
        external_id: str(j.id) ?? '',
        title: str(j.text),
        company: src.name,
        location: str((j.categories as Obj)?.location),
        apply_url: str(j.hostedUrl),
        posted_at: created,
      });
    }
  } else {
    const jobs = (body as Obj)?.jobs;
    if (!Array.isArray(jobs)) throw new Error('ข้อมูลจาก Workable ผิดรูปแบบ');
    for (const j of jobs as Obj[]) {
      out.push({
        external_id: str(j.shortcode) ?? str(j.url) ?? '',
        title: str(j.title),
        company: src.name,
        location: [str(j.city), str(j.state), str(j.country)].filter(Boolean).join(', '),
        apply_url: str(j.url),
        posted_at: str(j.published_on) ?? str(j.created_at),
      });
    }
  }
  return out.filter((j) => j.external_id);
}

export async function fetchCompanyJobs(
  src: CompanySource,
  deps: { fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<RawJob[]> {
  const url = companyApiUrl(src);
  if (!ALLOWED_HOSTS.has(new URL(url).hostname)) throw new Error('ไม่อนุญาตให้ดึงจากเว็บนี้');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? 8000);
  try {
    const res = await (deps.fetchImpl ?? fetch)(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`หน้ารับสมัครตอบกลับผิดปกติ (HTTP ${res.status})`);
    return parseCompanyJobs(src, await res.json());
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw new Error('หน้ารับสมัครไม่ตอบภายใน 8 วินาที');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
