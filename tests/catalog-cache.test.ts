import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { NextRequest } from 'next/server';

test('catalog uses a bounded shared snapshot and keeps store availability live', async (t) => {
  const saved = { ...process.env };
  const names = ['CATALOG_REDIS_CACHE', 'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'];
  t.after(() => {
    for (const name of names) {
      if (saved[name] === undefined) delete process.env[name];
      else process.env[name] = saved[name];
    }
  });
  t.mock.method(console, 'warn', () => {});
  let cache: string | null = null;
  let redisFailure: 'get' | 'set' | null = null;
  let databaseAvailable = true;
  let revision = randomUUID();
  let accepting = true;
  let stock = 4;
  let snapshots = 0;
  let reads = 0;
  let lastSet: unknown[] = [];
  const categories = [{ id: 'rice', name_en: 'Rice', name_ta: '', image: '' }];
  const products = () => [{ id: 'test-rice', category_id: 'rice', name_en: 'Test Rice', name_ta: '', image: '',
    in_stock: true, product_variants: [{ id: 'pack', label: '1 kg', price: 75, mrp: 80, stock_qty: stock }] }];
  let blockSnapshot: Promise<void> | undefined;
  const server = createServer(async (req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url?.startsWith('/redis')) {
      let body = '';
      for await (const chunk of req) body += chunk;
      const command: unknown[] = JSON.parse(body);
      const execute = (args: unknown[]) => {
        const operation = String(args[0]).toLowerCase();
        if (operation === redisFailure) return { error: 'Unavailable' };
        if (operation === 'set') {
          lastSet = args;
          cache = String(args[2]);
        }
        const result = operation === 'get' ? cache : 'OK';
        return { result: result && req.headers['upstash-encoding'] === 'base64'
          ? Buffer.from(result).toString('base64') : result };
      };
      res.end(JSON.stringify(Array.isArray(command[0]) ? (command as unknown[][]).map(execute) : execute(command)));
      return;
    }
    reads++;
    if (!databaseAvailable) {
      res.statusCode = 503;
      res.end('{"message":"Unavailable"}');
      return;
    }
    if (req.url?.includes('storefront_catalog_state')) {
      res.end(JSON.stringify({ revision, accepting_orders: accepting }));
    } else if (req.url?.includes('storefront_catalog_snapshot')) {
      snapshots++;
      const body = JSON.stringify({ revision, products: products(), categories });
      const hold = blockSnapshot;
      blockSnapshot = undefined;
      await hold;
      res.end(body);
    } else if (req.url?.includes('feature_flags')) {
      res.end(JSON.stringify([{ enabled: accepting }]));
    } else {
      res.end(JSON.stringify(req.url?.includes('categories') ? categories : products()));
    }
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}`;
  process.env.NEXT_PUBLIC_SUPABASE_URL = base;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-catalog-fixture';
  process.env.UPSTASH_REDIS_REST_URL = base + '/redis';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'local-redis-fixture';
  process.env.CATALOG_REDIS_CACHE = '0';
  const { GET } = require('../src/app/api/catalog/route') as typeof import('../src/app/api/catalog/route');
  const browse = () => GET(new NextRequest('http://localhost/api/catalog'));

  assert.equal((await browse()).status, 200);
  assert.equal(reads, 3, 'the uncached listing performs three PostgREST reads');
  process.env.CATALOG_REDIS_CACHE = '1';
  const miss = await browse();
  assert.match(miss.headers.get('server-timing') ?? '', /"miss"/);
  assert.equal(miss.headers.get('cache-control'), 'no-store');
  assert.equal(reads, 5);
  assert.ok(lastSet.map(String).includes('45'), 'a cache write expires after 45 seconds');
  assert.doesNotMatch(cache ?? '', /acceptingOrders/);

  accepting = false;
  const hit = await browse();
  assert.match(hit.headers.get('server-timing') ?? '', /"hit"/);
  assert.equal((await hit.json()).acceptingOrders, false);
  assert.equal(reads, 6, 'warm listing reads only the database revision and flag');

  revision = randomUUID();
  stock = 3;
  redisFailure = 'get';
  const bypass = await browse();
  assert.match(bypass.headers.get('server-timing') ?? '', /"bypass"/);
  assert.equal((await bypass.json()).catalog[0].variants[0].stock_qty, 3);
  redisFailure = 'set';
  assert.equal((await browse()).status, 200, 'cache write errors leave the authoritative result available');
  redisFailure = null;

  let release!: () => void;
  accepting = true;
  blockSnapshot = new Promise<void>((resolve) => { release = resolve; });
  const previous = snapshots;
  const leading = browse();
  for (let tick = 0; snapshots === previous && tick < 100; tick++) await delay(5);
  assert.equal(snapshots, previous + 1);
  accepting = false;
  const pending = Array.from({ length: 15 }, browse);
  await delay(80);
  release();
  assert.equal((await (await leading).json()).acceptingOrders, true);
  const burst = await Promise.all(pending);
  assert.ok(burst.every((response) => response.status === 200));
  assert.ok((await Promise.all(burst.map((response) => response.json()))).every((entry) => !entry.acceptingOrders));
  assert.equal(snapshots, previous + 1, 'concurrent listing requests share one snapshot read');

  databaseAvailable = false;
  const offline = await browse();
  assert.equal(offline.status, 503, 'a cache hit is forbidden when the database revision is unavailable');
  assert.equal((await offline.json()).acceptingOrders, false);
});
