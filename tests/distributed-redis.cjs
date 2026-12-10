const assert = require('node:assert/strict');
const { fork } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const { createServer } = require('node:http');
const path = require('node:path');

if (process.argv[2] === 'worker') {
  const { RATE_LIMITS, checkRateLimit, createRateLimitResponse } = require('../src/lib/rateLimit.ts');
  process.once('message', async ({ identifier, count }) => {
    try {
      const results = await Promise.all(Array.from({ length: count }, async () => {
        const result = await checkRateLimit(RATE_LIMITS.PLACE_ORDER, identifier);
        if (result.success) return { status: 200 };
        const response = createRateLimitResponse(result);
        return { status: response.status, retryAfter: Number(response.headers.get('retry-after')) };
      }));
      process.send(results, () => process.disconnect());
    } catch (error) {
      console.error(error);
      process.exitCode = 1;
      process.disconnect();
    }
  });
} else {
  run().catch((error) => { console.error(error); process.exitCode = 1; });
}

async function run() {
  // Install the fixture driver outside the application and supply it via NODE_PATH.
  const { createClient } = require('redis');
  const address = new URL(process.env.AMMAN_REDIS_TEST_URL);
  assert.equal(address.protocol, 'redis:');
  assert.equal(address.hostname, '127.0.0.1');
  const redis = createClient({ url: address.href, socket: { reconnectStrategy: false } });
  await redis.connect();
  let outage = false;
  const scriptHashes = new Map();
  const encode = (value) => Array.isArray(value) ? value.map(encode)
    : typeof value === 'string' ? Buffer.from(value).toString('base64') : value;
  const execute = async (command, base64) => {
    try {
      const args = command.map(String);
      const name = args[0].toLowerCase();
      // Upstash's key-locking directive is unnecessary on single-threaded Redis.
      // Keep the limiter's actual Lua and run it atomically on the fixture server.
      if (name === 'eval' && args[1].startsWith('#!lua flags=allow-key-locking')) {
        const script = args[1].replace(/^#!lua flags=allow-key-locking[^\S\r\n]*\r?\n/, '');
        const hash = (value) => createHash('sha1').update(value).digest('hex');
        scriptHashes.set(hash(args[1]), hash(script));
        args[1] = script;
      } else if (name === 'evalsha') {
        args[1] = scriptHashes.get(args[1]) ?? args[1];
      }
      const result = await redis.sendCommand(args);
      return { result: base64 ? encode(result) : result };
    } catch (error) {
      if (process.env.AMMAN_REDIS_TEST_DEBUG) console.error(String(command[0]), error.message.split('\n')[0]);
      return { error: error.message };
    }
  };
  const fixture = createServer(async (req, res) => {
    res.setHeader('content-type', 'application/json');
    if (outage) {
      res.statusCode = 503;
      res.end('{"error":"Fixture outage"}');
      return;
    }
    try {
      let input = '';
      for await (const chunk of req) input += chunk;
      const command = JSON.parse(input);
      const base64 = req.headers['upstash-encoding'] === 'base64';
      const result = Array.isArray(command[0])
        ? await Promise.all(command.map((entry) => execute(entry, base64))) : await execute(command, base64);
      res.end(JSON.stringify(result));
    } catch (error) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: error.message }));
    }
  });
  try {
    await new Promise((resolve) => fixture.listen(0, '127.0.0.1', resolve));
    const env = {
      ...process.env, NODE_ENV: 'production', VERCEL_ENV: 'redis-isolated-test',
      UPSTASH_REDIS_REST_URL: `http://127.0.0.1:${fixture.address().port}`,
      UPSTASH_REDIS_REST_TOKEN: 'synthetic-local-rest-fixture',
      RATE_LIMIT_KEY_SECRET: 'synthetic-local-regression-key-long-enough',
    };
    const requestFromInstance = (identifier, count) => new Promise((resolve, reject) => {
      const worker = fork(__filename, ['worker'], { env, execArgv: ['--require', path.join(__dirname, 'register.cjs')] });
      worker.once('error', reject);
      worker.once('message', resolve);
      worker.once('exit', (code) => { if (code) reject(new Error(`Limiter process exited with ${code}`)); });
      worker.send({ identifier, count });
    });
    const identifier = randomUUID();
    const batch = (await Promise.all([requestFromInstance(identifier, 5), requestFromInstance(identifier, 5)])).flat();
    assert.equal(batch.filter((entry) => entry.status === 200).length, 5);
    assert.equal(batch.filter((entry) => entry.status === 429 && entry.retryAfter > 0).length, 5);
    outage = true;
    assert.deepEqual(await requestFromInstance(randomUUID(), 1), [{ status: 503, retryAfter: 60 }]);
    outage = false;
    assert.deepEqual(await requestFromInstance(randomUUID(), 1), [{ status: 200 }]);
    console.log('Real Redis: two Node instances shared a 5/10 limit, returned Retry-After, failed closed on outage and recovered.');
  } finally {
    fixture.closeAllConnections();
    fixture.close();
    await redis.quit();
  }
}
