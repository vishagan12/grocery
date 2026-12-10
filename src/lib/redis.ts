import { Redis } from '@upstash/redis/cloudflare';

export function createRedisClient(timeoutMs: number) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return new Redis({ url, token, retry: false, signal: () => AbortSignal.timeout(timeoutMs), enableTelemetry: false });
}
