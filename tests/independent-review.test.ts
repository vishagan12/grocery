import assert from 'node:assert/strict';
import test from 'node:test';
import { checkoutFingerprint, readCheckoutAttempt } from '../src/lib/checkoutAttempt';
import { legacyGuestReceipts, readBrowserPreferences } from '../src/lib/browserPreferences';
import { resolveVariant, sameVariant, variantSelection } from '../src/lib/cartVariant';
import { encodeCsv } from '../src/lib/csv';
import { receiptCoupon } from '../src/lib/orderPresentation';
import { shopDate, shopPeriod } from '../src/lib/shopDate';
import { parseRiderSession, signOutStaff } from '../src/lib/staffSession';

test('rider session handles both login shapes and missing optional fields', () => {
  const legacy = parseRiderSession({ id: 'rider-fixture', name: 'Rider', phone: '6000000000' });
  assert.equal(legacy?.vehicle, 'Two Wheeler');
  assert.equal(legacy?.shiftStatus, 'active');
  assert.equal(parseRiderSession({ ...legacy, vehicle: 'Bike - Fixture' })?.vehicle, 'Bike - Fixture');
  assert.equal(parseRiderSession({ name: 'Unknown' }), null);
});

test('staff sign-out requires an acknowledged successful response', async () => {
  assert.equal(await signOutStaff(async () => new Response('{"success":true}', { status: 503 })), false);
  assert.equal(await signOutStaff(async () => { throw new TypeError('offline'); }), false);
  assert.equal(await signOutStaff(async () => new Response('{"error":"Failed"}')), false);
  assert.equal(await signOutStaff(async () => new Response('{"success":true}')), true);
});

test('packs are resolved by identity across reordered search and catalog results', () => {
  const small = { id: 'pack-a', label: '1 kg', price: 75, mrp: 80 };
  const large = { id: 'pack-b', label: '5 kg', price: 350, mrp: 400 };
  const selection = variantSelection(0, large);
  assert.equal(resolveVariant([small, large], selection), large);
  assert.equal(sameVariant(selection, variantSelection(1, large)), true);
  assert.equal(resolveVariant([small], selection), undefined);
  assert.equal(resolveVariant([small, large], { variantIndex: 0 }), undefined);
  const restored = readBrowserPreferences(JSON.stringify({ cart: [{ productId: 'rice', quantity: 2, ...selection }] }));
  assert.deepEqual(restored.cart[0], { productId: 'rice', quantity: 2, ...selection });
});

test('checkout journal restores an opaque attempt after remount and detects changes', async () => {
  const payload = { address: 'Fixture address', quantity: 1 };
  const fingerprint = await checkoutFingerprint(payload);
  const key = '6fa81427-5dc3-4559-bc72-b7dd8edf6047';
  const stored = JSON.stringify({ key, fingerprint });
  assert.ok(!stored.includes(payload.address));
  assert.deepEqual(readCheckoutAttempt(stored), { key, fingerprint: await checkoutFingerprint({ ...payload }) });
  assert.notEqual(await checkoutFingerprint({ ...payload, quantity: 2 }), fingerprint);
  assert.equal(readCheckoutAttempt('broken'), null);
});

test('legacy guest migration extracts the capability without the receipt address or phone', () => {
  const guest = { id: '#SAS-1008', orderSecret: '2412b9d6-6cb2-4ecd-ae10-bbeaf7214539' };
  const old = JSON.stringify({ orders: [{ ...guest, address: 'Fixture address', phone: '6000000000' }, { id: '#SAS-2008' }] });
  assert.deepEqual(legacyGuestReceipts(old), [guest]);
  assert.deepEqual(readBrowserPreferences(old).cart, []);
});

test('receipt coupon reconciles totals independently of catalog savings', () => {
  assert.equal(receiptCoupon(150, 25, 175), 0);
  assert.equal(receiptCoupon(150, 25, 160), 15);
});

test('daybook CSV retains order references, Tamil, quotes and embedded line breaks', () => {
  assert.equal(encodeCsv([['Order ID', 'Customer', 'Total'], ['#SAS-1234', 'தமிழ், "A"\nB', 125]]),
    'Order ID,Customer,Total\r\n#SAS-1234,"தமிழ், ""A""\nB",125');
});

test('report periods start at the Madurai calendar boundary', () => {
  const now = new Date('2026-12-04T19:00:00.000Z');
  assert.equal(shopDate(now), '2026-12-05');
  assert.deepEqual(shopPeriod('today', now), { from: '2026-12-04T18:30:00.000Z', to: '2026-12-05T18:30:00.000Z' });
  assert.equal(shopPeriod('7days', now).from, '2026-11-28T18:30:00.000Z');
});

test('admin dashboard fails explicitly on a dependency error and preserves a genuine empty catalog', async (t) => {
  const { NextRequest } = await import('next/server');
  const auth = await import('../src/lib/serverAuth');
  const { GET } = await import('../src/app/api/admin/route');
  let failed: string | undefined = 'categories';
  const supabase = {
    from(table: string) {
      const query = {
        select: () => query,
        order: () => query,
        range: () => query,
        in: () => query,
        then: (resolve: (response: unknown) => void) => resolve({
          data: failed === table ? null : [], error: failed === table ? { code: 'fixture-unavailable' } : null, count: 0,
        }),
      };
      return query;
    },
  };
  t.mock.method(auth, 'requireAdmin', async () => ({ supabase }));
  const request = new NextRequest('http://localhost/api/admin');
  const unavailable = await GET(request);
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.headers.get('Cache-Control'), 'no-store');
  failed = undefined;
  const empty = await GET(request);
  assert.equal(empty.status, 200);
  assert.deepEqual(await empty.json(), {
    orders: [], catalog: [], categories: [], riders: [], acceptingOrders: false, hasMoreHistory: false,
  });
});

test('creating a product returns the canonical identifier and reports a rejected save', async (t) => {
  const { NextRequest } = await import('next/server');
  const auth = await import('../src/lib/serverAuth');
  const { PATCH } = await import('../src/app/api/admin/route');
  let reject = false;
  let productId;
  t.mock.method(auth, 'requireAdmin', async () => ({
    supabase: { rpc: async (name: string, args: Record<string, unknown>) => {
      assert.equal(name, 'admin_save_product');
      assert.equal(args.p_create, true);
      assert.equal(args.p_id, 'fixture-rice');
      productId = args.p_id;
      return reject
        ? { error: { code: '23505' } }
        : { data: { id: productId, nameEn: 'Fixture Rice', variants: args.p_variants } };
    } },
  }));
  const request = () => new NextRequest('http://localhost/api/admin', {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'CREATE_PRODUCT', product: { id: '', nameEn: 'Fixture Rice', categoryId: 'rice-grains' } }),
  });
  const created = await PATCH(request());
  assert.equal(created.status, 200);
  assert.equal((await created.json()).product.id, 'fixture-rice');
  reject = true;
  assert.equal((await PATCH(request())).status, 409);
});

test('a checkout draft tied to an earlier account is rejected before storage', async (t) => {
  const { NextRequest } = await import('next/server');
  const auth = await import('../src/lib/serverAuth');
  const { POST } = await import('../src/app/api/orders/route');
  const { DEFAULT_SHOP_COORDS } = await import('../src/lib/geofence');
  const earlierAccount = '00000000-0000-4000-8000-000000000901';
  const currentAccount = '00000000-0000-4000-8000-000000000902';
  t.mock.method(auth, 'createServerSupabaseClient', () => ({
    auth: { getUser: async () => ({ data: { user: { id: currentAccount } } }) },
  }));
  const write = t.mock.method(auth, 'createServerAdminClient', () => {
    assert.fail('An account switch must stop placement before the write client');
  });
  const response = await POST(new NextRequest('http://localhost/api/orders', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...DEFAULT_SHOP_COORDS, expectedUserId: earlierAccount, idempotencyKey: 'draft-account-fixture',
      address: 'Fixture delivery address', phone: '6000000000', items: [{ productId: 'rice', variantLabel: '1 kg', quantity: 1 }],
    }),
  }));
  assert.equal(response.status, 401);
  assert.equal(write.mock.callCount(), 0);
});

test('rider detail uses the exact currently assigned order and returns stored bag lines', async (t) => {
  const { NextRequest } = await import('next/server');
  const auth = await import('../src/lib/serverAuth');
  const { GET } = await import('../src/app/api/rider/route');
  const identity = 'rider-fixture';
  let assigned = true;
  const order = { id: '#SAS-4040', order_items: [{ id: 'line', product_id: 'rice', variant_label: '5 kg', quantity: 1, price: 345 }] };
  t.mock.method(auth, 'requireRider', async () => ({
    riderProfile: { id: identity, full_name: 'Fixture Rider', phone: '6000000000' },
    supabase: { from(table: string) {
      if (table === 'products') return { select: () => ({ in: async () => ({ data: [{ id: 'rice', name_en: 'Fixture rice' }] }) }) };
      assert.equal(table, 'orders');
      const filters = new Map();
      const query = {
        select: () => query,
        eq: (key: string, value: string) => {
          filters.set(key, value);
          return query;
        },
        limit: async () => {
          assert.deepEqual(Object.fromEntries(filters), { assigned_rider_id: identity, id: order.id });
          return { data: assigned ? [order] : [] };
        },
      };
      return query;
    } },
  }));
  const request = new NextRequest('http://localhost/api/rider?id=' + encodeURIComponent(order.id));
  const response = await GET(request);
  assert.equal(response.status, 200);
  const lines = (await response.json()).order.items;
  assert.equal(lines.length, 1);
  assert.equal(lines[0].variantLabel, '5 kg');
  assert.equal(lines[0].price, 345);
  assigned = false;
  assert.equal((await GET(request)).status, 404);
});
