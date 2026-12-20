import { NextResponse } from 'next/server';
import { runIngest } from '@/lib/ingest/run';
import { supabaseRpc } from '@/lib/db/supabase';
import { isAuthorizedCron } from '@/lib/cronAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Vercel Cron เรียกทุกวันตี 3 เวลาไทย พร้อม Authorization: Bearer <CRON_SECRET>
export async function GET(req: Request) {
  if (!isAuthorizedCron(req.headers.get('authorization'), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const result = await runIngest({ rpc: supabaseRpc() });
  return NextResponse.json(result);
}
