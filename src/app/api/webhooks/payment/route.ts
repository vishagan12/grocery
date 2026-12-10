import { decodeRequestText, readRequestBytes } from '@/lib/requestBody';
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createServerAdminClient } from '@/lib/serverAuth';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = req.headers.get('x-request-id') || crypto.randomUUID();

  // Rule 6: Webhook Fail Closed
  // If PAYMENT_WEBHOOK_SECRET is missing or empty, reject every request immediately.
  const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!webhookSecret || webhookSecret.trim() === '') {
    logger.security(
      'PAYMENT_WEBHOOK_SECRET_MISSING',
      'Payment webhook secret is unconfigured. Failing closed.',
      {},
      requestId
    );
    return new NextResponse(
      JSON.stringify({ error: 'Webhook temporarily unavailable' }),
      { status: 503, headers: { 'Content-Type': 'application/json', 'x-request-id': requestId } }
    );
  }

  // 1. Signature Verification via HMAC-SHA256 & constant-time comparison
  const signature =
    req.headers.get('x-webhook-signature') ||
    req.headers.get('x-razorpay-signature') ||
    '';

  if (!signature) {
    logger.security('PAYMENT_WEBHOOK_MISSING_SIGNATURE', 'Missing webhook signature header', {}, requestId);
    return new NextResponse(
      JSON.stringify({ error: 'Unauthorized: Missing webhook signature' }),
      { status: 401, headers: { 'Content-Type': 'application/json', 'x-request-id': requestId } }
    );
  }

  const rawBody = await readRequestBytes(req);
  if (rawBody instanceof NextResponse) return rawBody;

  const expectedSignature = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  const signatureBuffer = Buffer.from(signature, 'utf8');
  const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

  if (
    signatureBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
  ) {
    logger.security(
      'PAYMENT_WEBHOOK_SIGNATURE_MISMATCH',
      'Invalid HMAC signature on payment webhook',
      { providedLength: signature.length },
      requestId
    );

    return new NextResponse(
      JSON.stringify({ error: 'Unauthorized: Invalid webhook signature' }),
      { status: 401, headers: { 'Content-Type': 'application/json', 'x-request-id': requestId } }
    );
  }

  let payload: Record<string, unknown>;
  try {
    const input: unknown = JSON.parse(decodeRequestText(rawBody));
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new Error('Invalid webhook shape');
    }
    payload = input as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const digest = crypto.createHash('sha256').update(rawBody).digest('hex');
  const bounded = (input: unknown, max = 128) =>
    typeof input === 'string' && input.trim().length > 0 && input.length <= max ? input : null;
  const record = (input: unknown): Record<string, unknown> | undefined =>
    input && typeof input === 'object' && !Array.isArray(input)
      ? input as Record<string, unknown>
      : undefined;
  const entities = record(payload.payload);
  const payment = record(record(entities?.payment)?.entity);
  const order = record(record(entities?.order)?.entity);
  const eventId = bounded(req.headers.get('x-razorpay-event-id')) ?? bounded(payload.event_id) ?? digest;
  const status = bounded(payload.event, 100) ?? bounded(payload.status, 100) ?? 'unknown';

  try {
    // Persist a minimal receipt. Settlement requires its own verified order contract.
    const { data: inserted, error } = await createServerAdminClient().rpc('record_payment_webhook', {
      p_event_id: eventId,
      p_provider: 'razorpay',
      p_event_type: status,
      p_payload: {
        digest,
        order_id: bounded(payment?.order_id) ?? bounded(order?.id) ?? bounded(payload.order_id),
        payment_id: bounded(payment?.id) ?? bounded(payload.payment_id),
      },
    });
    if (error || typeof inserted !== 'boolean') throw new Error('Webhook receipt write failed');

    return NextResponse.json(
      inserted ? { received: true, eventId, status } : { status: 'already_processed', eventId },
      { headers: { 'x-request-id': requestId } },
    );
  } catch {
    logger.warn('WEBHOOK_PERSISTENCE_FAILED', 'Could not persist verified webhook receipt', {}, requestId);
    return NextResponse.json({ error: 'Webhook storage temporarily unavailable' }, {
      status: 503, headers: { 'x-request-id': requestId },
    });
  }
}
