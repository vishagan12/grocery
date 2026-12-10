import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { publicServerData as supabase } from '@/lib/publicServerData';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = req.headers.get('x-request-id') || randomUUID();
  const started = Date.now();
  let healthy = false;

  try {
    const { error } = await supabase.from('products')
      .select('id')
      .limit(1)
      .abortSignal(AbortSignal.timeout(1500));
    healthy = !error;
  } catch {
    // The public response reports availability only.
  }

  if (!healthy) {
    logger.warn('HEALTH_CHECK_DB_DEGRADED', 'Database readiness probe failed', {
      latencyMs: Date.now() - started,
    }, requestId);
  }

  return NextResponse.json({ status: healthy ? 'ok' : 'degraded' }, {
    status: healthy ? 200 : 503,
    headers: { 'Cache-Control': 'no-store', 'x-request-id': requestId },
  });
}
