// ทุกการคุยกับฐานข้อมูลผ่าน "ฟังก์ชันใน SQL" (rpc) เท่านั้น
// ทำให้เทสต์ใช้ Postgres ในหน่วยความจำ (PGlite) รันฟังก์ชันเดียวกันได้
export interface Rpc {
  call<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T>;
}
