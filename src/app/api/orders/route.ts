import { readRequestJson } from '@/lib/requestBody';
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';

const OrderReceiptSchema = z.object({
  order_id: z.string(),
  order_secret: z.string(),
  items: z.array(z.object({
    productId: z.string(), variantLabel: z.string(), unitPrice: z.coerce.number(), quantity: z.number(),
  })).optional(),
  subtotal: z.coerce.number(),
  discount: z.coerce.number(),
  delivery_fee: z.coerce.number(),
  total: z.coerce.number(),
  status: z.number().nullable().transform((value) => value ?? 0),
});
import { createServerAdminClient, createServerSupabaseClient } from '@/lib/serverAuth';
import { calculateDistanceKm, DEFAULT_SHOP_COORDS, isWithinDeliveryRadius } from '@/lib/geofence';
import { sanitizeInput } from '@/lib/resilience';
import { logger } from '@/lib/logger';
import {
  RATE_LIMITS,
  checkRateLimit,
  createRateLimitResponse,
  getClientIp,
} from '@/lib/rateLimit';

const OrderItemSchema = z.object({
  productId: z.string().min(1, 'Product ID is required'),
  variantLabel: z.string().min(1).max(150),
  variantId: z.uuid().optional(),
  quantity: z.number().int().min(1, 'Quantity must be at least 1').max(20, 'Quantity cannot exceed 20'),
});

const PlaceOrderSchema = z.object({
  expectedUserId: z.uuid().optional(),
  idempotencyKey: z.string().min(10, 'Idempotency key too short').max(100, 'Idempotency key too long'),
  customerName: z.string().max(100).optional(),
  phone: z.string().min(10, 'Phone number must be at least 10 digits'),
  address: z.string().min(5, 'Delivery address must be at least 5 characters').max(300),
  lat: z.number().refine((val) => !isNaN(val), 'Invalid latitude'),
  lng: z.number().refine((val) => !isNaN(val), 'Invalid longitude'),
  items: z.array(OrderItemSchema).min(1, 'Order must contain at least one item').max(100),
  paymentMethod: z.enum(['cod', 'upi']).optional().default('cod'),
  deliverySlot: z.string().max(50).optional().default('express'),
  appliedCoupon: z.string().max(30).nullable().optional(),
  isForSomeoneElse: z.boolean().optional().default(false),
  recipientName: z.string().max(100).optional(),
  recipientPhone: z.string().max(20).optional(),
});

type PlaceOrderRequestBody = z.infer<typeof PlaceOrderSchema>;

// Indian 10-digit mobile number format
const INDIAN_PHONE_REGEX = /^[6-9]\d{9}$/;

// Madurai geographical bounds for sanity verification
const MADURAI_LAT_MIN = 9.7;
const MADURAI_LAT_MAX = 10.2;
const MADURAI_LNG_MIN = 77.9;
const MADURAI_LNG_MAX = 78.4;

export async function POST(req: NextRequest) {
  const requestId = req.headers.get('x-request-id') || crypto.randomUUID();

  // Rate Limiting: 5 per minute per user/IP
  const ip = getClientIp(req);
  const rlOrder = await checkRateLimit(RATE_LIMITS.PLACE_ORDER, ip);
  if (!rlOrder.success) {
    return createRateLimitResponse(rlOrder, 'Too many order requests. Please wait before retrying.');
  }

  let body: PlaceOrderRequestBody;
  try {
    const rawBody = await readRequestJson(req);
    if (rawBody instanceof NextResponse) return rawBody;
    const parsed = PlaceOrderSchema.safeParse(rawBody);
    if (!parsed.success) {
      const issueMsg = parsed.error.issues[0]?.message || 'Invalid order payload format';
      return NextResponse.json(
        { error: issueMsg, issues: parsed.error.format() },
        { status: 400, headers: { 'x-request-id': requestId } }
      );
    }
    body = parsed.data;
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { 'x-request-id': requestId } }
    );
  }

  const {
    expectedUserId,
    idempotencyKey,
    customerName,
    phone: rawPhone,
    address: rawAddress,
    lat,
    lng,
    items,
    paymentMethod = 'cod',
    deliverySlot = 'express',
    appliedCoupon,
    isForSomeoneElse = false,
    recipientName: rawRecipientName,
    recipientPhone: rawRecipientPhone,
  } = body;

  // 1. Validate Idempotency Key
  if (!idempotencyKey || typeof idempotencyKey !== 'string' || idempotencyKey.length < 10 || idempotencyKey.length > 100) {
    return NextResponse.json(
      { error: 'Invalid or missing idempotencyKey (must be 10-100 characters)' },
      { status: 400, headers: { 'x-request-id': requestId } }
    );
  }

  // 2. Validate Indian Mobile Phone Number
  const cleanPhone = (rawPhone || '').replace(/\D/g, '').slice(-10);
  if (!INDIAN_PHONE_REGEX.test(cleanPhone)) {
    return NextResponse.json(
      { error: 'Invalid phone number. Must be a valid 10-digit Indian mobile number.' },
      { status: 400, headers: { 'x-request-id': requestId } }
    );
  }
  const formattedPhone = `+91-${cleanPhone}`;

  // 2b. Validate Recipient Details (if ordering for someone else)
  let sanitizedRecipientName: string | null = null;
  let formattedRecipientPhone: string | null = null;
  if (isForSomeoneElse) {
    sanitizedRecipientName = sanitizeInput(rawRecipientName || '', 100);
    if (!sanitizedRecipientName || sanitizedRecipientName.length < 2) {
      return NextResponse.json(
        { error: 'Recipient name is required when ordering for someone else.' },
        { status: 400, headers: { 'x-request-id': requestId } }
      );
    }
    const cleanRecipientPhone = (rawRecipientPhone || '').replace(/\D/g, '').slice(-10);
    if (!INDIAN_PHONE_REGEX.test(cleanRecipientPhone)) {
      return NextResponse.json(
        { error: 'Invalid recipient phone number. Must be a valid 10-digit Indian mobile number.' },
        { status: 400, headers: { 'x-request-id': requestId } }
      );
    }
    formattedRecipientPhone = cleanRecipientPhone;
  }

  // 3. Sanitize Address
  const sanitizedAddress = sanitizeInput(rawAddress || '', 300);
  if (!sanitizedAddress || sanitizedAddress.length < 5) {
    return NextResponse.json(
      { error: 'Invalid or empty delivery address provided.' },
      { status: 400, headers: { 'x-request-id': requestId } }
    );
  }

  // 4. Validate Coordinates & Madurai Boundaries
  if (typeof lat !== 'number' || typeof lng !== 'number' || isNaN(lat) || isNaN(lng)) {
    return NextResponse.json(
      { error: 'Valid numerical latitude and longitude are required.' },
      { status: 400, headers: { 'x-request-id': requestId } }
    );
  }

  if (lat < MADURAI_LAT_MIN || lat > MADURAI_LAT_MAX || lng < MADURAI_LNG_MIN || lng > MADURAI_LNG_MAX) {
    return NextResponse.json(
      { error: 'Coordinates are outside the Madurai serviceable operating zone.' },
      { status: 400, headers: { 'x-request-id': requestId } }
    );
  }

  // 5. Authoritative Server-Side Geofence Enforcement (calculate distance from store)
  const shopLat = DEFAULT_SHOP_COORDS.lat;
  const shopLng = DEFAULT_SHOP_COORDS.lng;
  const serverDistanceKm = calculateDistanceKm(shopLat, shopLng, lat, lng);

  if (!isWithinDeliveryRadius(serverDistanceKm)) {
    logger.security('ORDER_REJECTED_OUT_OF_GEOFENCE', 'Delivery distance exceeded 3.0 km limit', {
      serverDistanceKm,
      lat,
      lng,
      cleanPhone,
    }, requestId);

    return NextResponse.json(
      {
        error: 'Out of 3 km delivery zone',
        message: `Your address is ${serverDistanceKm} km away. We deliver strictly within 3.0 km for fresh express delivery.`,
        distanceKm: serverDistanceKm,
      },
      { status: 400, headers: { 'x-request-id': requestId } }
    );
  }

  try {
    const { data: { user }, error: sessionError } = await createServerSupabaseClient(req).auth.getUser();
    if (sessionError && sessionError.name !== 'AuthSessionMissingError') {
      return NextResponse.json({ error: 'Could not verify your session. Please try again.' }, { status: 503 });
    }

    if (expectedUserId && user?.id !== expectedUserId) {
      return NextResponse.json({ error: 'Your account changed. Sign in again before ordering.' }, { status: 401 });
    }

    const { data, error } = await createServerAdminClient().rpc('place_order_atomic', {
      p_idempotency_key: idempotencyKey,
      p_user_id: user?.id,
      p_customer_name: customerName ? sanitizeInput(customerName, 100) : '',
      p_phone: formattedPhone,
      p_address: sanitizedAddress,
      p_lat: lat,
      p_lng: lng,
      p_distance_km: serverDistanceKm,
      p_payment_method: paymentMethod,
      p_delivery_slot: deliverySlot,
      p_coupon_code: appliedCoupon || '',
      p_items: items.map(({ productId, variantLabel, variantId, quantity }) => ({
        product_id: productId,
        variant_label: variantLabel,
        variant_id: variantId,
        quantity,
      })),
      p_is_for_someone_else: isForSomeoneElse,
      p_recipient_name: sanitizedRecipientName ?? undefined,
      p_recipient_phone: formattedRecipientPhone ?? undefined,
    }).abortSignal(AbortSignal.timeout(8000));

    const receipt = OrderReceiptSchema.safeParse(data);
    if (error || !receipt.success) {
      logger.error('ORDER_PLACEMENT_FAILED', 'Atomic order placement failed', { code: error?.code }, requestId);
      if (error?.code === '55000' || error?.code === 'P0002') {
        return NextResponse.json({ error: 'Stock or store availability changed. Please check your cart.', code: 'CART_UNAVAILABLE' }, { status: 409 });
      }
      if (error?.code === '22023') {
        return NextResponse.json({ error: 'Check your cart and delivery details.', code: 'ORDER_VALIDATION' }, { status: 400 });
      }
      if (error?.code === '23505') {
        return NextResponse.json({ error: 'This checkout attempt was already used. Check your orders before submitting again.' }, { status: 409 });
      }
      return NextResponse.json({ error: 'Order could not be confirmed. Please retry.' }, { status: 503 });
    }

    const order = receipt.data;
    return NextResponse.json({
      orderId: order.order_id,
      orderSecret: order.order_secret,
      items: order.items,
      subtotal: Number(order.subtotal),
      discount: Number(order.discount),
      deliveryFee: Number(order.delivery_fee),
      total: Number(order.total),
      status: order.status,
    }, { status: 201, headers: { 'x-request-id': requestId } });
  } catch {
    logger.error('ORDER_PLACEMENT_EXCEPTION', 'Order confirmation unavailable', {}, requestId);
    return NextResponse.json({ error: 'Order could not be confirmed. Please retry.' }, { status: 503 });
  }
}

export async function GET(req: NextRequest) {
  const orderId = req.nextUrl.searchParams.get('orderId');
  const secret = req.headers.get('x-order-secret');
  const headers = { 'Cache-Control': 'private, no-store' };
  const attempt = req.nextUrl.searchParams.get('attempt');
  if (attempt !== null) {
    if (!z.uuid().safeParse(attempt).success) return NextResponse.json({ error: 'Invalid attempt' }, { status: 400, headers });
    try {
      const { data: { user } } = await createServerSupabaseClient(req).auth.getUser();
      if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401, headers });
      const { data, error } = await createServerAdminClient().from('orders')
        .select('id').eq('idempotency_key', attempt).eq('user_id', user.id).maybeSingle();
      if (error) throw error;
      return NextResponse.json({ orderId: data?.id ?? null }, { headers });
    } catch {
      return NextResponse.json({ error: 'Order confirmation unavailable' }, { status: 503, headers });
    }
  }
  if (!orderId || orderId.length > 100) {
    return NextResponse.json({ error: 'Order ID required' }, { status: 401, headers });
  }

  try {
    const { data: { user } } = await createServerSupabaseClient(req).auth.getUser();
    if (user) {
      const { data, error } = await createServerAdminClient().from('orders')
        .select('id, status').eq('id', orderId).eq('user_id', user.id).maybeSingle();
      if (error) throw error;
      if (data) return NextResponse.json({ orders: [data] }, { headers });
    }

    const receiptSecret = z.uuid().safeParse(secret);
    if (!receiptSecret.success) {
      return NextResponse.json({ error: 'Order access required' }, { status: 401, headers });
    }
    const { data, error } = await createServerAdminClient().from('orders')
      .select('id, status').eq('id', orderId).eq('order_secret', receiptSecret.data).is('user_id', null).maybeSingle();
    if (error) throw error;
    return NextResponse.json({ orders: data ? [data] : [] }, { headers });
  } catch {
    return NextResponse.json({ error: 'Order tracking is temporarily unavailable' }, { status: 503, headers });
  }
}
