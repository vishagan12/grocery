import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { NextRequest } from 'next/server';
import { GET as health } from '../src/app/api/health/route';
import { GET as resolveShop } from '../src/app/api/resolve-shop/route';
import { DEFAULT_SHOP_COORDS } from '../src/lib/geofence';
import { publicServerData as supabase } from '../src/lib/publicServerData';

test('public server reads disable the framework fetch cache', async () => {
  let calls = 0;
  const fetch = mock.method(globalThis, 'fetch', async (_input: unknown, init?: RequestInit) => {
    assert.equal(init?.cache, 'no-store');
    calls++;
    return Response.json([]);
  });
  try {
    await supabase.from('products').select('id').limit(1).throwOnError();
    assert.equal(calls, 1);
  } finally {
    fetch.mock.restore();
  }
});

test('shop location uses the same origin as order validation without a provider request', async () => {
  const fetch = mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected provider call'); });
  try {
    const { lat, lng } = await resolveShop().json();
    assert.deepEqual({ lat, lng }, DEFAULT_SHOP_COORDS);
    assert.equal(fetch.mock.callCount(), 0);
  } finally {
    fetch.mock.restore();
  }
});

test('readiness returns only the status and does not cache failed checks', async () => {
  const request = new NextRequest('http://localhost/api/health', { headers: { 'x-request-id': 'test-probe' } });
  for (const healthy of [true, false]) {
    const from = mock.method(supabase, 'from', () => ({
      select: () => ({
        limit: () => ({
          abortSignal: (signal: AbortSignal) => {
            assert.equal(signal.aborted, false);
            return Promise.resolve({ error: healthy ? null : { message: 'Dependency unavailable' } });
          },
        }),
      }),
    }));
    try {
      const result = await health(request);
      assert.equal(result.status, healthy ? 200 : 503);
      assert.deepEqual(await result.json(), { status: healthy ? 'ok' : 'degraded' });
      assert.equal(result.headers.get('cache-control'), 'no-store');
      assert.equal(result.headers.get('x-request-id'), 'test-probe');
    } finally {
      from.mock.restore();
    }
  }
});
