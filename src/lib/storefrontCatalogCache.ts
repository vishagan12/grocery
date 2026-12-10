import { createHash } from 'node:crypto';
import { after } from 'next/server';
import { z } from 'zod';
import { createRedisClient } from '@/lib/redis';
import { logger } from '@/lib/logger';

const CatalogEntry = z.object({
  revision: z.uuid(),
  catalog: z.array(z.object({
    id: z.string(), nameEn: z.string(), nameTa: z.string(), category: z.string(), image: z.string(),
    inStock: z.boolean(), badge: z.string().optional(), badgeTa: z.string().optional(),
    variants: z.array(z.object({ id: z.string(), label: z.string(), price: z.number(), mrp: z.number(), stock_qty: z.number() })),
  })),
  categories: z.array(z.object({ id: z.string(), nameEn: z.string(), nameTa: z.string(), image: z.string() })),
});

type CatalogEntry = z.infer<typeof CatalogEntry>;

const CACHE_TTL_SECONDS = 45;
const MAX_CACHE_BYTES = 256 * 1024;
let client: ReturnType<typeof createRedisClient>;
let nextWarningAt = 0;
const inFlight = new Map<string, Promise<CatalogEntry>>();

function logCacheFailure(operation: 'read' | 'write') {
  if (Date.now() < nextWarningAt) return;
  nextWarningAt = Date.now() + 60_000;
  logger.warn('CATALOG_CACHE_UNAVAILABLE', 'Shared catalog cache unavailable', { operation });
}

export async function readSharedCatalog(
  revision: string,
  acceptingOrders: boolean,
  load: () => Promise<CatalogEntry>,
) {
  let redis: ReturnType<typeof createRedisClient>;
  try {
    redis = client ??= createRedisClient(750);
  } catch {
    logCacheFailure('read');
    redis = null;
  }
  const namespace = createHash('sha256').update(process.env.NEXT_PUBLIC_SUPABASE_URL || '').digest('hex').slice(0, 24);
  const cacheKey = `sri-amman:catalog:v1:${process.env.VERCEL_ENV || 'local'}:${namespace}`;
  let outcome: 'miss' | 'bypass' = redis ? 'miss' : 'bypass';
  if (redis) {
    try {
      const cached = CatalogEntry.safeParse(await redis.get(cacheKey));
      if (cached.success && cached.data.revision === revision) {
        return { entry: cached.data, acceptingOrders, cache: 'hit' };
      }
    } catch {
      logCacheFailure('read');
      outcome = 'bypass';
    }
  }

  const workKey = `${cacheKey}:${revision}`;
  const existing = inFlight.get(workKey);
  if (existing) {
    return { entry: await existing, acceptingOrders, cache: 'coalesced' };
  }

  const pending = load();
  if (inFlight.size < 8) inFlight.set(workKey, pending);
  try {
    const entry = await pending;
    if (redis && outcome === 'miss' && Buffer.byteLength(JSON.stringify(entry)) <= MAX_CACHE_BYTES) {
      const cache = redis;
      const fill = async () => {
        try {
          await cache.set(cacheKey, entry, { ex: CACHE_TTL_SECONDS });
        } catch {
          logCacheFailure('write');
        }
      };
      try {
        after(fill);
      } catch {
        // Direct handler tests and other hosts can run without a request lifecycle.
        await fill();
      }
    }
    return { entry, acceptingOrders, cache: outcome };
  } finally {
    if (inFlight.get(workKey) === pending) inFlight.delete(workKey);
  }
}
