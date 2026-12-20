// เวลาทั้งหมดเก็บเป็น UTC แล้วแปลงเป็นเวลาไทยตอนแสดงผลที่นี่ที่เดียว
export const TZ = 'Asia/Bangkok';

const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

type Parts = { year: number; month: number; day: number; hour: number; minute: number };

function bangkokParts(input: Date | string): Parts {
  const d = typeof input === 'string' ? new Date(input) : input;
  // ไทยไม่มีเวลาออมแสง = UTC+7 ตลอดปี แต่ใช้ Intl เพื่อความถูกต้อง
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
  });
  const p: Record<string, number> = {};
  for (const part of fmt.formatToParts(d)) {
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  }
  return { year: p.year, month: p.month, day: p.day, hour: p.hour, minute: p.minute };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "21 ธ.ค. 2569 01:30" (ปี พ.ศ., เวลาไทย) */
export function formatThai(input: Date | string | null | undefined): string {
  if (!input) return '—';
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return '—';
  const p = bangkokParts(d);
  return `${p.day} ${THAI_MONTHS[p.month - 1]} ${p.year + 543} ${pad(p.hour)}:${pad(p.minute)}`;
}

/** แสดงเฉพาะวันที่ เช่น "20 ธ.ค. 2569" รับได้ทั้งเวลา หรือข้อความ 'YYYY-MM-DD' (วันไทย) */
export function formatThaiDate(input: Date | string | null | undefined): string {
  if (!input) return '—';
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const [y, m, d] = input.split('-').map(Number);
    return `${d} ${THAI_MONTHS[m - 1]} ${y + 543}`;
  }
  const p = bangkokParts(input);
  return `${p.day} ${THAI_MONTHS[p.month - 1]} ${p.year + 543}`;
}

/** วันตามเวลาไทยในรูป 'YYYY-MM-DD' (ใช้ตัดรอบโควตา) */
export function thaiDayKey(input: Date | string): string {
  const p = bangkokParts(input);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** นับว่าห่างกันกี่ "วัน" ตามปฏิทินไทย (dayKey 'YYYY-MM-DD' -> now) */
export function thaiDaysSince(dayKey: string, now: Date): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  const [ny, nm, nd] = thaiDayKey(now).split('-').map(Number);
  return Math.round((Date.UTC(ny, nm - 1, nd) - Date.UTC(y, m - 1, d)) / 86_400_000);
}

/** "เมื่อสักครู่" / "15 นาทีที่แล้ว" / "2 ชม. ที่แล้ว" / "3 วันที่แล้ว" */
export function timeAgoThai(input: Date | string | null | undefined, now: Date): string {
  if (!input) return '';
  const d = typeof input === 'string' ? new Date(input) : input;
  const mins = Math.floor((now.getTime() - d.getTime()) / 60_000);
  if (mins < 1) return 'เมื่อสักครู่';
  if (mins < 60) return `${mins} นาทีที่แล้ว`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} ชม. ที่แล้ว`;
  return `${Math.floor(hrs / 24)} วันที่แล้ว`;
}

/** เฉพาะเวลา "14:35" (เวลาไทย) */
export function formatThaiTime(input: Date | string): string {
  const p = bangkokParts(input);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}
