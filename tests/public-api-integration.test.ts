import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { NextRequest } from 'next/server';

test('public handlers observe a dependency outage after successful reads', async () => {
  let available = true;
  let failedReads = 0;
  const fixture = createServer((request, response) => {
    response.setHeader('Content-Type', 'application/json');
    response.setHeader('Cache-Control', 'public, max-age=600');
    if (available) {
      response.end(request.url?.includes('feature_flags') ? '[{"enabled":false}]' : '[]');
      return;
    }
    failedReads++;
    response.statusCode = 503;
    response.end('{"message":"Fixture unavailable"}');
  });

  await new Promise<void>((resolve, reject) => {
    fixture.once('error', reject);
    fixture.listen(0, '127.0.0.1', resolve);
  });
  const address = fixture.address();
  assert.ok(address && typeof address !== 'string');

  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${address.port}`;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'loopback-fixture';

  try {
    const { GET: catalog } = require('../src/app/api/catalog/route') as typeof import('../src/app/api/catalog/route');
    const { GET: health } = require('../src/app/api/health/route') as typeof import('../src/app/api/health/route');
    const catalogRequest = new NextRequest('http://localhost/api/catalog');
    const healthRequest = new NextRequest('http://localhost/api/health');

    const listing = await catalog(catalogRequest);
    assert.equal(listing.status, 200);
    assert.deepEqual(await listing.json(), { catalog: [], categories: [], acceptingOrders: false });
    assert.equal((await health(healthRequest)).status, 200);

    available = false;
    const [unavailableCatalog, unavailableHealth] = await Promise.all([
      catalog(catalogRequest), health(healthRequest),
    ]);
    assert.equal(unavailableCatalog.status, 503);
    assert.equal(unavailableHealth.status, 503);
    assert.ok(failedReads >= 2);
  } finally {
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = previousKey;
    fixture.closeAllConnections();
    await new Promise<void>((resolve) => fixture.close(() => resolve()));
  }
});
