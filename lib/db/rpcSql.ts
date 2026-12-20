// สร้างคำสั่ง SQL สำหรับเรียกฟังก์ชันในฐานข้อมูล ใช้ร่วมกันทั้งของจริง (Neon) และเทสต์ (PGlite)
// ห่อผลด้วย to_jsonb() เพื่อให้ตัวเลขใหญ่ (bigint) กลับมาเป็นตัวเลข ไม่ใช่ข้อความ
const NAME = /^[a-z_][a-z0-9_]*$/;

export function buildRpcSql(fn: string, args: Record<string, unknown>): { text: string; values: unknown[] } {
  if (!NAME.test(fn)) throw new Error(`ชื่อฟังก์ชันไม่ถูกต้อง: ${fn}`);
  const keys = Object.keys(args);
  for (const k of keys) if (!NAME.test(k)) throw new Error(`ชื่อพารามิเตอร์ไม่ถูกต้อง: ${k}`);
  const params = keys.map((k, i) => `${k} => $${i + 1}`).join(', ');
  const values = keys.map((k) => {
    const v = args[k];
    return v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
  });
  return { text: `select to_jsonb(public.${fn}(${params})) as r`, values };
}
