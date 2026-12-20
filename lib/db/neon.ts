import 'server-only';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import type { Rpc } from './rpc';
import { buildRpcSql } from './rpcSql';

let sql: NeonQueryFunction<false, false> | null = null;

/** ต่อฐานข้อมูล Neon ด้วย DATABASE_URL (ฝั่งเซิร์ฟเวอร์เท่านั้น ห้ามส่งไป browser) */
function client(): NeonQueryFunction<false, false> {
  if (sql) return sql;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('ยังไม่ได้ตั้งค่า DATABASE_URL');
  sql = neon(url);
  return sql;
}

export function dbRpc(): Rpc {
  return {
    async call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
      const { text, values } = buildRpcSql(fn, args);
      try {
        const rows = (await client().query(text, values)) as { r: T }[];
        return rows[0]?.r as T;
      } catch (e) {
        throw new Error(`ฐานข้อมูลตอบกลับผิดพลาด (${fn}): ${e instanceof Error ? e.message : String(e)}`);
      }
    },
  };
}
