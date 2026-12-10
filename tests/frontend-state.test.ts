import assert from 'node:assert/strict';
import { test } from 'node:test';
import { presentOrderStatuses } from '../src/lib/orderPresentation';
import { searchCatalogFast } from '../src/lib/searchProducts';
import { GET as productUnavailable } from '../src/app/product-unavailable/route';

test('pending orders roll back independently and yield to a newer server state', () => {
  const before = [{ id: 'a', status: 0 }, { id: 'b', status: 1 }];
  const pending = { a: { expected: 0, next: 1 }, b: { expected: 1, next: 2 } };
  assert.deepEqual(presentOrderStatuses(before, pending), [{ id: 'a', status: 1 }, { id: 'b', status: 2 }]);
  assert.deepEqual(presentOrderStatuses(before, { b: pending.b }), [{ id: 'a', status: 0 }, { id: 'b', status: 2 }]);
  assert.deepEqual(presentOrderStatuses([{ id: 'a', status: 4 }], pending), [{ id: 'a', status: 4 }]);
});

test('catalog search shares a request and caches valid empty results without caching failures', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.includes('offline')) return Response.json({}, { status: 503 });
    return Response.json({ catalog: [] });
  });
  const [first, second] = await Promise.all([searchCatalogFast('fixture'), searchCatalogFast('fixture')]);
  assert.deepEqual(first, []);
  assert.strictEqual(first, second);
  assert.deepEqual(await searchCatalogFast('fixture'), []);
  assert.equal(fetch.mock.callCount(), 1);
  await assert.rejects(searchCatalogFast('offline'));
  await assert.rejects(searchCatalogFast('offline'));
  assert.equal(fetch.mock.callCount(), 3);
});

test('unavailable products have a retryable and uncacheable recovery response', async () => {
  const response = productUnavailable();
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('retry-after'), '30');
  assert.match(await response.text(), /href="\/products"/);
});
