import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { NextRequest } from 'next/server';
import { GET } from '../src/app/api/catalog/route';
import { publicServerData as supabase } from '../src/lib/publicServerData';

type Result = { data: unknown; error: { message: string } | null };

function query(result: Result) {
  const response = Object.assign(Promise.resolve(result), {
    select: () => response,
    eq: () => response,
    order: () => response,
    abortSignal: () => response,
    maybeSingle: () => response,
  });
  return response;
}

test('catalog preserves live empty results and store closure', async () => {
  const from = mock.method(supabase, 'from', (table: string) =>
    query({ data: table === 'feature_flags' ? { enabled: false } : [], error: null }));
  const rpc = mock.method(supabase, 'rpc', () => query({ data: [], error: null }));
  try {
    const listing = await GET(new NextRequest('http://localhost/api/catalog'));
    assert.equal(listing.status, 200);
    assert.deepEqual(await listing.json(), { catalog: [], categories: [], acceptingOrders: false });
    const search = await GET(new NextRequest('http://localhost/api/catalog?q=rice'));
    assert.equal(search.status, 200);
    assert.deepEqual(await search.json(), { catalog: [], query: 'rice', count: 0, acceptingOrders: false });
  } finally {
    from.mock.restore();
    rpc.mock.restore();
  }
});

test('catalog returns no-store 503 when the availability read fails', async () => {
  const from = mock.method(supabase, 'from', (table: string) =>
    query({ data: [], error: table === 'feature_flags' ? { message: 'Unavailable' } : null }));
  try {
    const response = await GET(new NextRequest('http://localhost/api/catalog'));
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { error: 'Catalog temporarily unavailable', acceptingOrders: false });
  } finally {
    from.mock.restore();
  }
});
