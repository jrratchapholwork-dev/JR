// กฎนับงาน (ใช้ตอนบันทึกงานลงฐานข้อมูล) ส่วน "หมดอายุ" และ "ซ้ำ" คำนวณใน SQL (job_status) เพราะขึ้นกับเวลา
import { categorize, type Category } from './categories';

// ช่องว่างทุกแบบ รวมช่องว่างพิเศษ (NBSP, zero-width, BOM)
const ALL_SPACES = /[\s\u00a0\u1680\u2000-\u200d\u2028\u2029\u202f\u205f\u2060\u3000\ufeff]+/g;

export function normalizeText(s: string | null | undefined): string {
  return (s ?? '').normalize('NFC').toLowerCase().replace(ALL_SPACES, '');
}

/** งานซ้ำ = บริษัทเดียวกัน + ชื่อตำแหน่งเดียวกัน (ไม่สนช่องว่างและตัวพิมพ์เล็กใหญ่) */
export function dedupeKey(company: string | null | undefined, title: string | null | undefined): string {
  return `${normalizeText(company)}|${normalizeText(title)}`;
}

/** ตัดช่องว่างหัวท้าย + รวมช่องว่างซ้อน (สำหรับเก็บ/แสดงผล) */
export function cleanText(s: string | null | undefined): string {
  return (s ?? '').normalize('NFC').replace(ALL_SPACES, ' ').trim();
}

// ชื่อเขตกรุงเทพ 50 เขต (ไทย + อังกฤษที่ใช้บ่อย)
const BKK_DISTRICTS_TH = [
  'พระนคร', 'ดุสิต', 'หนองจอก', 'บางรัก', 'บางเขน', 'บางกะปิ', 'ปทุมวัน', 'ป้อมปราบศัตรูพ่าย', 'พระโขนง',
  'มีนบุรี', 'ลาดกระบัง', 'ยานนาวา', 'สัมพันธวงศ์', 'พญาไท', 'ธนบุรี', 'บางกอกใหญ่', 'ห้วยขวาง', 'คลองสาน',
  'ตลิ่งชัน', 'บางกอกน้อย', 'บางขุนเทียน', 'ภาษีเจริญ', 'หนองแขม', 'ราษฎร์บูรณะ', 'บางพลัด', 'ดินแดง',
  'บึงกุ่ม', 'สาทร', 'บางซื่อ', 'จตุจักร', 'บางคอแหลม', 'ประเวศ', 'คลองเตย', 'สวนหลวง', 'จอมทอง',
  'ดอนเมือง', 'ราชเทวี', 'ลาดพร้าว', 'วัฒนา', 'บางแค', 'หลักสี่', 'สายไหม', 'คันนายาว', 'สะพานสูง',
  'วังทองหลาง', 'คลองสามวา', 'บางนา', 'ทวีวัฒนา', 'ทุ่งครุ', 'บางบอน',
];
const BKK_DISTRICTS_EN = [
  'phra nakhon', 'dusit', 'nong chok', 'bang rak', 'bang khen', 'bang kapi', 'pathum wan', 'pathumwan',
  'pom prap', 'phra khanong', 'min buri', 'lat krabang', 'yan nawa', 'samphanthawong', 'phaya thai',
  'thon buri', 'thonburi', 'bangkok yai', 'huai khwang', 'huai kwang', 'khlong san', 'taling chan',
  'bangkok noi', 'bang khun thian', 'phasi charoen', 'nong khaem', 'rat burana', 'bang phlat', 'din daeng',
  'bueng kum', 'sathon', 'sathorn', 'bang sue', 'chatuchak', 'bang kho laem', 'prawet', 'khlong toei',
  'khlong toey', 'suan luang', 'chom thong', 'don mueang', 'ratchathewi', 'lat phrao', 'ladprao', 'watthana',
  'bang khae', 'lak si', 'sai mai', 'khan na yao', 'saphan sung', 'wang thonglang', 'khlong sam wa',
  'bang na', 'bangna', 'thawi watthana', 'thung khru', 'bang bon', 'silom', 'sukhumvit', 'asok', 'asoke',
];

// ชื่อจังหวัดอื่นที่มีชื่อเขตกรุงเทพซ่อนอยู่ (เช่น "พระนคร" ใน "พระนครศรีอยุธยา") ตัดออกก่อนเทียบ
const NOT_BKK = ['พระนครศรีอยุธยา', 'phra nakhon si ayutthaya'];

export function isBangkok(location: string | null | undefined): boolean {
  let raw = (location ?? '').normalize('NFC').toLowerCase();
  for (const n of NOT_BKK) raw = raw.split(n).join(' ');
  if (!raw.trim()) return false;
  if (raw.includes('bangkok') || raw.includes('กรุงเทพ') || raw.includes('กทม')) return true;
  if (BKK_DISTRICTS_TH.some((d) => raw.includes(d))) return true;
  const spaced = raw.replace(/[^a-z0-9]+/g, ' ');
  return BKK_DISTRICTS_EN.some((d) => ` ${spaced} `.includes(` ${d} `));
}

/** ลิงก์สมัครใช้ได้ = http/https ที่ถูกรูปแบบ และมีชื่อโดเมน */
export function isValidApplyUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url.trim());
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.');
  } catch {
    return false;
  }
}

export type RawJob = {
  external_id: string;
  title?: string | null;
  company?: string | null;
  location?: string | null;
  apply_url?: string | null;
  posted_at?: string | null;
  expires_at?: string | null;
};

export type PreparedJob = {
  external_id: string;
  title: string;
  company: string;
  location: string;
  apply_url: string | null;
  posted_at: string | null;
  expires_at: string | null;
  dedupe_key: string;
  category: Category;
  is_bangkok: boolean;
  is_complete: boolean;
};

function safeDate(s: string | null | undefined): string | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** เตรียมงานก่อนบันทึก: ทำความสะอาด + คำนวณ dedupe_key / สายงาน / กรุงเทพไหม / ข้อมูลครบไหม */
export function prepareJob(raw: RawJob): PreparedJob {
  const title = cleanText(raw.title);
  const company = cleanText(raw.company);
  const location = cleanText(raw.location);
  const url = raw.apply_url?.trim() || null;
  const validUrl = isValidApplyUrl(url);
  return {
    external_id: String(raw.external_id),
    title,
    company,
    location,
    apply_url: validUrl ? url : null,
    posted_at: safeDate(raw.posted_at),
    expires_at: safeDate(raw.expires_at),
    dedupe_key: dedupeKey(company, title),
    category: categorize(title),
    is_bangkok: isBangkok(location),
    is_complete: title.length > 0 && company.length > 0 && validUrl,
  };
}

export const EXCLUSION_LABELS: Record<'outside' | 'expired' | 'duplicate' | 'incomplete', string> = {
  outside: 'นอกกรุงเทพ',
  expired: 'หมดอายุ',
  duplicate: 'ซ้ำ',
  incomplete: 'ข้อมูลไม่ครบ',
};
