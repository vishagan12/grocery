import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { test } from 'node:test';
import { NextRequest, NextResponse } from 'next/server';
import { GET as trackOrder } from '../src/app/api/orders/route';
import { POST as authenticate } from '../src/app/api/auth/route';
import { readBrowserPreferences } from '../src/lib/browserPreferences';
import { proxy } from '../src/proxy';
import { MAX_REQUEST_BYTES, readRequestJson } from '../src/lib/requestBody';
import { checkRateLimit, getClientIp, pseudonymizeRateLimitKey, RATE_LIMITS } from '../src/lib/rateLimit';
import * as auth from '../src/lib/serverAuth';
import { POST as verifyPayment } from '../src/app/api/webhooks/payment/route';

const origin = 'https://store.example.invalid';

test('mutation origin checks fail closed for browser cookies and permit trusted callers', async () => {
  const request = (headers: HeadersInit, path = '/api/auth') => new NextRequest(origin + path, { method: 'POST', headers });
  assert.equal((await proxy(request({ cookie: 'session=fixture' }))).status, 403);
  assert.equal((await proxy(request({ origin: 'http://store.example.invalid', cookie: 'session=fixture' }))).status, 403);
  assert.equal((await proxy(request({ origin, 'sec-fetch-site': 'cross-site' }))).status, 403);
  assert.equal((await proxy(request({ origin, cookie: 'session=fixture' }))).status, 200);
  assert.equal((await proxy(request({}))).status, 200);
  assert.equal((await proxy(request({ 'sec-fetch-site': 'cross-site' }, '/api/webhooks/payment'))).status, 200);
  assert.equal((await proxy(request({ 'sec-fetch-site': 'cross-site' }, '/api/webhooks/other'))).status, 403);

  const localhost = new NextRequest('http://127.0.0.1:3000/api/auth', {
    method: 'POST',
    headers: { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000', cookie: 'session=fixture' },
  });
  assert.equal((await proxy(localhost)).status, 200);
});

test('JSON reader applies its byte budget to streaming bodies and validates the media type', async () => {
  const create = (body: BodyInit, headers: HeadersInit) => new Request(origin, {
    method: 'POST', body, headers, duplex: 'half',
  } as RequestInit);
  const headers = { 'Content-Type': 'application/json; charset=utf-8' };
  const exact = JSON.stringify('a'.repeat(MAX_REQUEST_BYTES - 2));
  assert.equal(await readRequestJson(create(exact, headers)), 'a'.repeat(MAX_REQUEST_BYTES - 2));

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(MAX_REQUEST_BYTES));
      controller.enqueue(new Uint8Array(1));
      controller.close();
    },
  });
  const oversized = await readRequestJson(create(stream, headers));
  assert.ok(oversized instanceof NextResponse);
  assert.equal(oversized.status, 413);
  const malformed = await readRequestJson(create(new Uint8Array([0xff]), headers));
  assert.ok(malformed instanceof NextResponse);
  assert.equal(malformed.status, 400);
  const missingType = await readRequestJson(create('{}', {}));
  assert.ok(missingType instanceof NextResponse);
  assert.equal(missingType.status, 415);
});

test('production sensitive limits use opaque keys and reject missing Redis and timeout', async (t) => {
  t.mock.method(console, 'error', () => {});
  const env: NodeJS.Dict<string> = process.env;
  const names = ['NODE_ENV', 'VERCEL', 'RATE_LIMIT_KEY_SECRET', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'] as const;
  const original = names.map((name) => process.env[name]);
  t.after(() => names.forEach((name, i) => {
    if (original[i] === undefined) delete env[name];
    else env[name] = original[i];
  }));
  Object.assign(process.env, { NODE_ENV: 'production' });
  delete process.env.VERCEL;
  delete process.env.RATE_LIMIT_KEY_SECRET;
  const request = new NextRequest(origin, { headers: { 'x-forwarded-for': '203.0.113.42' } });
  assert.equal(getClientIp(request), 'unknown');
  assert.equal((await checkRateLimit(RATE_LIMITS.PLACE_ORDER, 'unknown')).success, false);
  assert.equal((await checkRateLimit(RATE_LIMITS.SEARCH_CATALOG, 'unknown')).success, true);

  process.env.RATE_LIMIT_KEY_SECRET = 'fixture-key-never-used-in-a-deployment';
  process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.invalid';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'synthetic-redis-token';
  const requests: string[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    requests.push(String(init.body));
    return new Promise<Response>(() => {});
  });
  const identifier = 'synthetic-user@example.invalid';
  const key = await pseudonymizeRateLimitKey(process.env.RATE_LIMIT_KEY_SECRET, RATE_LIMITS.LOGIN.name, identifier);
  const phoneKey = await pseudonymizeRateLimitKey(process.env.RATE_LIMIT_KEY_SECRET, RATE_LIMITS.OTP_SEND_PHONE.name, identifier);
  assert.match(key, /^[a-f0-9]{64}$/);
  assert.notEqual(key, phoneKey);
  const limits = await Promise.all([
    checkRateLimit(RATE_LIMITS.LOGIN, identifier),
    checkRateLimit(RATE_LIMITS.LOGIN, identifier),
    checkRateLimit(RATE_LIMITS.OTP_SEND_PHONE, identifier),
  ]);
  assert.ok(limits.every((limit) => !limit.success));
  assert.equal(requests.filter((body) => body.includes(key)).length, 2);
  assert.equal(requests.filter((body) => body.includes(phoneKey)).length, 1);
  assert.ok(requests.every((body) => !body.includes(identifier)));
});

test('verified role guards reject other roles, missing sessions and inactive riders', async () => {
  const request = new NextRequest(origin);
  const client = (role: string, isActive: boolean, id?: string) => ({
    auth: { getUser: async () => ({ data: { user: id ? { id } : null }, error: null }) },
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({
        data: table === 'user_roles' ? { role } : { user_id: id, is_active: isActive },
      }) }) }),
    }),
  }) as unknown as Parameters<typeof auth.requireAdmin>[1];
  assert.equal((await auth.requireAdmin(request, client('admin', true)) as NextResponse).status, 401);
  assert.equal((await auth.requireAdmin(request, client('customer', true, 'customer-a')) as NextResponse).status, 403);
  assert.equal((await auth.requireRider(request, client('rider', false, 'rider-a')) as NextResponse).status, 403);
  const allowed = await auth.requireRider(request, client('rider', true, 'rider-a'));
  assert.ok(!(allowed instanceof NextResponse));
  assert.equal(allowed.riderProfile.user_id, 'rider-a');
});

test('the staff portal redirects anonymous sessions to its login on the same origin', async (t) => {
  t.mock.method(auth, 'createServerSupabaseClient', () => ({
    auth: { getUser: async () => ({ data: { user: null }, error: null }) },
  }));
  const response = await proxy(new NextRequest(origin + '/admin', { headers: { host: 'store.example.invalid' } }));
  assert.equal(response.status, 307);
  assert.equal(response.headers.get('location'), origin + '/admin/login');
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
});

test('webhook verifies exact bytes before persistence and only acknowledges a stored receipt', async (t) => {
  const previous = process.env.PAYMENT_WEBHOOK_SECRET;
  const secret = 'local-webhook-regression-fixture';
  process.env.PAYMENT_WEBHOOK_SECRET = secret;
  t.after(() => {
    if (previous === undefined) delete process.env.PAYMENT_WEBHOOK_SECRET;
    else process.env.PAYMENT_WEBHOOK_SECRET = previous;
  });
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'warn', () => {});
  let attempts = 0;
  let stored = false;
  let available = true;
  t.mock.method(auth, 'createServerAdminClient', () => ({ rpc: async (name: string, values: Record<string, unknown>) => {
    assert.equal(name, 'record_payment_webhook');
    assert.equal(values.p_event_id, 'evt_local_fixture');
    assert.deepEqual(values.p_payload, { digest: createHash('sha256').update(body).digest('hex'), order_id: 'order_fixture', payment_id: 'pay_fixture' });
    attempts++;
    if (!available) return { error: { code: 'unavailable' } };
    const inserted = !stored;
    stored = true;
    return { data: inserted };
  } }));
  const body = ' {"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_fixture","order_id":"order_fixture"}}}}\n';
  const signature = createHmac('sha256', secret).update(body).digest('hex');
  const request = (payload: string, signed: string) => new NextRequest(origin + '/api/webhooks/payment', {
    method: 'POST', body: payload, headers: { 'x-razorpay-signature': signed, 'x-razorpay-event-id': 'evt_local_fixture' },
  });
  assert.equal((await verifyPayment(request(body, 'invalid'))).status, 401);
  assert.equal((await verifyPayment(request(body.repeat(Math.ceil(MAX_REQUEST_BYTES / body.length) + 1), signature))).status, 413);
  assert.equal(attempts, 0);
  assert.equal((await verifyPayment(request(body, signature))).status, 200);
  assert.equal((await (await verifyPayment(request(body, signature))).json()).status, 'already_processed');
  available = false;
  assert.equal((await verifyPayment(request(body, signature))).status, 503);
});

test('browser preferences discard legacy identity, orders, location and nested private fields', () => {
  const preferences = readBrowserPreferences(JSON.stringify({
    cart: [{ productId: 'rice', variantIndex: 0, quantity: 1, phone: 'synthetic-private-phone' }],
    wishlist: ['milk'],
    lang: 'ta',
    orders: [{ orderSecret: 'synthetic-receipt', address: 'synthetic-address' }],
    isLoggedIn: true,
    name: 'synthetic-customer',
    location: { lat: 10, lng: 78 },
  }));
  assert.deepEqual(preferences, {
    cart: [{ productId: 'rice', variantIndex: 0, quantity: 1 }],
    wishlist: ['milk'],
    lang: 'ta',
  });
});

test('auth rejects an oversized body before calling its session dependency', async (t) => {
  const createClient = t.mock.method(auth, 'createServerSupabaseClient', () => {
    assert.fail('Auth dependency ran before request validation');
  });
  const request = new NextRequest(origin + '/api/auth', {
    method: 'POST',
    body: JSON.stringify({ action: 'logout', unexpected: 'a'.repeat(MAX_REQUEST_BYTES) }),
    headers: { 'Content-Type': 'application/json' },
  });
  assert.equal((await authenticate(request)).status, 413);
  assert.equal(createClient.mock.callCount(), 0);
});

test('tracking isolates verified customer orders and retains the guest receipt path', async (t) => {
  const guestSecret = '2ee97ca5-4a09-475f-a319-40394bdc784a';
  const rows = [
    { id: 'owned-fixture', user_id: 'customer-a', order_secret: guestSecret, status: 2 },
    { id: 'guest-fixture', user_id: null, order_secret: guestSecret, status: 1 },
  ];
  let identity: string | null = 'customer-a';
  t.mock.method(auth, 'createServerSupabaseClient', () => ({
    auth: { getUser: async () => ({ data: { user: identity ? { id: identity } : null } }) },
  }));
  t.mock.method(auth, 'createServerAdminClient', () => ({
    from: () => {
      let matches = rows;
      const filter = (key: keyof typeof rows[number], value: string | null) => {
        matches = matches.filter((row) => row[key] === value);
        return query;
      };
      const query = {
        select: () => query,
        eq: filter,
        is: filter,
        maybeSingle: async () => ({ data: matches[0] ? { id: matches[0].id, status: matches[0].status } : null }),
      };
      return query;
    },
  }));
  const request = (orderId: string, secret?: string) => new NextRequest(
    origin + '/api/orders?orderId=' + orderId,
    { headers: secret ? { 'x-order-secret': secret } : {} },
  );

  assert.deepEqual(await (await trackOrder(request('owned-fixture'))).json(), {
    orders: [{ id: 'owned-fixture', status: 2 }],
  });
  identity = 'customer-b';
  assert.equal((await trackOrder(request('owned-fixture'))).status, 401);
  assert.deepEqual(await (await trackOrder(request('owned-fixture', guestSecret))).json(), { orders: [] });
  identity = null;
  const guest = await trackOrder(request('guest-fixture', guestSecret));
  assert.equal(guest.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await guest.json(), { orders: [{ id: 'guest-fixture', status: 1 }] });
});
