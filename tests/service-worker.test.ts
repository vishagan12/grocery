import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

test('service worker handles public pages while leaving account routes and searches to the network', async () => {
  const listeners: Record<string, (event: unknown) => void> = {};
  const fallback = new Response('Offline fallback');
  runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    self: {
      addEventListener: (name: string, listener: (event: unknown) => void) => { listeners[name] = listener; },
      location: { origin: 'https://localhost' },
    },
    URL,
    fetch: async () => { throw new Error('Offline'); },
    caches: {
      open: async () => ({ match: async () => undefined }),
      match: async () => fallback,
    },
  });

  function navigate(path: string) {
    let result: Promise<Response> | undefined;
    listeners.fetch({
      request: { method: 'GET', mode: 'navigate', url: new URL(path, 'https://localhost').href },
      respondWith: (response: Promise<Response>) => { result = response; },
    });
    return result;
  }

  for (const path of ['/checkout', '/orders', '/profile', '/admin', '/products?q=rice']) {
    assert.equal(navigate(path), undefined, path);
  }
  assert.equal(await navigate('/products'), fallback);
});
