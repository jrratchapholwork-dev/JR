// คุยกับ Jooble API อย่างเป็นทางการ (https://jooble.org/api/<key>)
// ไฟล์นี้ "ไม่ได้นับโควตา" เอง — ผู้เรียกต้องหักโควตา (try_consume_quota) ก่อนเรียกทุกครั้ง
import type { RawJob } from '../jobs/rules';

export const JOOBLE_TIMEOUT_MS = 8000;

export type JoobleJob = {
  id?: string | number;
  title?: string;
  company?: string;
  location?: string;
  link?: string;
  updated?: string;
  snippet?: string;
  salary?: string;
};
export type JoobleResponse = { totalCount: number; jobs: JoobleJob[] };

export class JoobleError extends Error {
  constructor(public readonly thai: string, detail?: string) {
    super(detail ? `${thai} (${detail})` : thai);
    this.name = 'JoobleError';
  }
}

export type JoobleDeps = {
  apiKey?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

export async function joobleSearch(
  params: { keywords: string; location: string; page?: number },
  deps: JoobleDeps = {},
): Promise<JoobleResponse> {
  const apiKey = deps.apiKey ?? process.env.JOOBLE_API_KEY;
  if (!apiKey) throw new JoobleError('ยังไม่ได้ตั้งค่า JOOBLE_API_KEY');
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? JOOBLE_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchImpl(`https://jooble.org/api/${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keywords: params.keywords, location: params.location, page: String(params.page ?? 1) }),
      signal: controller.signal,
      cache: 'no-store',
    });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') {
      throw new JoobleError(`Jooble ไม่ตอบภายใน ${Math.round(timeoutMs / 1000)} วินาที`);
    }
    throw new JoobleError('ติดต่อ Jooble ไม่ได้ (เน็ตหรือเซิร์ฟเวอร์มีปัญหา)', (e as Error)?.message);
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 401 || res.status === 403) throw new JoobleError('Jooble ไม่ยอมรับ API key (key ผิดหรือหมดสิทธิ์)', `HTTP ${res.status}`);
  if (res.status === 429) throw new JoobleError('Jooble แจ้งว่าใช้โควตาเกินแล้ว', 'HTTP 429');
  if (res.status >= 500) throw new JoobleError('เซิร์ฟเวอร์ Jooble มีปัญหาชั่วคราว', `HTTP ${res.status}`);
  if (!res.ok) throw new JoobleError('Jooble ตอบกลับผิดปกติ', `HTTP ${res.status}`);

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new JoobleError('Jooble ส่งข้อมูลกลับมาในรูปแบบที่อ่านไม่ได้');
  }
  return parseJoobleBody(body);
}

export function parseJoobleBody(body: unknown): JoobleResponse {
  if (!body || typeof body !== 'object') throw new JoobleError('Jooble ส่งข้อมูลกลับมาในรูปแบบที่อ่านไม่ได้');
  const b = body as { totalCount?: unknown; jobs?: unknown };
  const total = typeof b.totalCount === 'string' ? Number(b.totalCount) : b.totalCount;
  if (typeof total !== 'number' || !Number.isFinite(total) || total < 0) {
    throw new JoobleError('Jooble ไม่ได้ส่งยอดรวมงานมา (รูปแบบข้อมูลเปลี่ยน)');
  }
  const jobs = Array.isArray(b.jobs) ? (b.jobs.filter((j) => j && typeof j === 'object') as JoobleJob[]) : [];
  return { totalCount: Math.floor(total), jobs };
}

// Jooble บางครั้งใส่ HTML/สัญลักษณ์ (&amp; &nbsp;) มาในชื่อ
export function stripHtml(s: string | undefined): string | undefined {
  if (s === undefined) return undefined;
  return s
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function joobleToRaw(j: JoobleJob): RawJob | null {
  const id = j.id ?? j.link;
  if (id === undefined || id === null || String(id) === '') return null;
  return {
    external_id: String(id),
    title: stripHtml(j.title),
    company: stripHtml(j.company),
    location: stripHtml(j.location),
    apply_url: j.link,
    posted_at: j.updated,
    expires_at: null,
  };
}
