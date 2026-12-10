import { NextRequest, NextResponse } from 'next/server';
import { Ratelimit } from '@upstash/ratelimit';
import { createRedisClient } from '@/lib/redis';

/**
 * RATE LIMITING CONFIGURATION
 * Sliding-window limits:
 * - Login (admin, rider): 5 attempts per 15 min per IP + username, then 15 min lockout
 * - Customer OTP send: 3 per 10 min per phone AND 10 per hour per IP
 * - Customer OTP verify: 5 per 10 min per phone
 * - Place order: 5 per minute per user
 * - Search and catalog: 60 per minute per IP
 * - Admin and rider APIs: 120 per minute per user
 * - Payment webhook: no per-IP limit (verified by signature and replay nonces)
 */
export const RATE_LIMITS = {
  LOGIN: {
    name: 'login',
    requests: 5,
    window: '15 m' as const,
    windowMs: 15 * 60 * 1000,
    failMode: 'closed' as const, // Fail closed if Redis unreachable in production
  },
  OTP_SEND_PHONE: {
    name: 'otp-send-phone',
    requests: 3,
    window: '10 m' as const,
    windowMs: 10 * 60 * 1000,
    failMode: 'closed' as const,
  },
  OTP_SEND_IP: {
    name: 'otp-send-ip',
    requests: 10,
    window: '1 h' as const,
    windowMs: 60 * 60 * 1000,
    failMode: 'closed' as const,
  },
  OTP_VERIFY_PHONE: {
    name: 'otp-verify-phone',
    requests: 5,
    window: '10 m' as const,
    windowMs: 10 * 60 * 1000,
    failMode: 'closed' as const,
  },
  PLACE_ORDER: {
    name: 'place-order',
    requests: 5,
    window: '1 m' as const,
    windowMs: 60 * 1000,
    failMode: 'closed' as const,
  },
  SEARCH_CATALOG: {
    name: 'search-catalog',
    requests: 60,
    window: '1 m' as const,
    windowMs: 60 * 1000,
    failMode: 'open' as const, // Fail open if Redis unreachable in production
  },
  ADMIN_RIDER_API: {
    name: 'admin-rider-api',
    requests: 120,
    window: '1 m' as const,
    windowMs: 60 * 1000,
    failMode: 'open' as const,
  },
} as const;

export type RateLimitConfig = (typeof RATE_LIMITS)[keyof typeof RATE_LIMITS];

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
  retryAfterSeconds?: number;
  unavailable?: boolean;
}

// In-memory sliding-window fallback for local development or when Redis env vars are absent
interface MemoryRecord {
  timestamps: number[];
}
const MAX_MEMORY_KEYS = 10_000;
const memoryStorage = new Map<string, MemoryRecord>();

// Cleanup stale memory records periodically (every 5 minutes)
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    memoryStorage.forEach((record, key) => {
      record.timestamps = record.timestamps.filter((t) => now - t < 3600 * 1000);
      if (record.timestamps.length === 0) {
        memoryStorage.delete(key);
      }
    });
  }, 5 * 60 * 1000).unref?.();
}

export function checkInMemory(identifier: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const windowStart = now - windowMs;

  let record = memoryStorage.get(identifier);
  if (!record) {
    if (memoryStorage.size >= MAX_MEMORY_KEYS) {
      return unavailable({ requests: limit, failMode: 'closed' });
    }
    record = { timestamps: [] };
    memoryStorage.set(identifier, record);
  }

  // Filter timestamps within current sliding window
  record.timestamps = record.timestamps.filter((t) => t > windowStart);

  if (record.timestamps.length >= limit) {
    const oldestInWindow = record.timestamps[0];
    const resetTime = oldestInWindow + windowMs;
    const retryAfter = Math.max(1, Math.ceil((resetTime - now) / 1000));
    return {
      success: false,
      limit,
      remaining: 0,
      reset: resetTime,
      retryAfterSeconds: retryAfter,
    };
  }

  record.timestamps.push(now);
  const remaining = Math.max(0, limit - record.timestamps.length);
  return {
    success: true,
    limit,
    remaining,
    reset: now + windowMs,
  };
}

export function resetInMemoryLimiter(): void {
  memoryStorage.clear();
}

// Lazy Redis / Upstash client initialization
let redisClient: ReturnType<typeof createRedisClient> = null;
const failureLoggedUntil = new Map<string, number>();
const ratelimitInstances = new Map<string, Ratelimit>();

function getUpstashRatelimit(config: RateLimitConfig): Ratelimit | null {
  redisClient ??= createRedisClient(1200);
  if (!redisClient) return null;

  if (!ratelimitInstances.has(config.name)) {
    const limiter = new Ratelimit({
      redis: redisClient,
      limiter: Ratelimit.slidingWindow(config.requests, config.window),
      prefix: `@sri-amman/rl:${process.env.VERCEL_ENV || 'local'}:${config.name}`,
      timeout: 1500,
      ephemeralCache: false,
      analytics: false,
    });
    ratelimitInstances.set(config.name, limiter);
  }

  return ratelimitInstances.get(config.name) || null;
}

export function getClientIp(req: NextRequest): string {
  if (process.env.VERCEL === '1') {
    const ip = req.headers.get('x-vercel-forwarded-for')?.trim();
    if (ip && /^[0-9a-f:.]{2,45}$/i.test(ip)) return ip;
  }
  return 'unknown';
}

export async function pseudonymizeRateLimitKey(secret: string, scope: string, identifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(JSON.stringify([scope, identifier])));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function unavailable(config: { requests: number; failMode: 'open' | 'closed' }): RateLimitResult {
  const success = config.failMode === 'open';
  return { success, limit: config.requests, remaining: 0, reset: Date.now() + 60_000, retryAfterSeconds: success ? undefined : 60 };
}

export async function checkRateLimit(config: RateLimitConfig, identifier: string): Promise<RateLimitResult> {
  const secret = process.env.RATE_LIMIT_KEY_SECRET;
  const production = process.env.NODE_ENV === 'production';
  const local = () => checkInMemory(`${config.name}:${identifier}`, config.requests, config.windowMs);
  const degraded = () => {
    if (!production) return local();
    const now = Date.now();
    if (now >= (failureLoggedUntil.get(config.name) ?? 0)) {
      failureLoggedUntil.set(config.name, now + 60_000);
      console.warn(JSON.stringify({ event: 'RATE_LIMIT_BACKEND_UNAVAILABLE', policy: config.name, mode: config.failMode }));
    }
    return config.failMode === 'open' ? local() : { ...unavailable(config), unavailable: true };
  };
  try {
    const limiter = secret && secret.length >= 32 ? getUpstashRatelimit(config) : null;
    if (!limiter || !secret) return degraded();
    const key = await pseudonymizeRateLimitKey(secret, config.name, identifier);
    const res = await limiter.limit(key);
    if (res.reason === 'timeout') return degraded();
    const now = Date.now();
    const retryAfter = res.success ? undefined : Math.max(1, Math.ceil((res.reset - now) / 1000));

    return {
      success: res.success,
      limit: res.limit,
      remaining: res.remaining,
      reset: res.reset,
      retryAfterSeconds: retryAfter,
    };
  } catch {
    return degraded();
  }
}

export function createRateLimitResponse(
  result: RateLimitResult,
  message: string = 'Too many requests. Please try again later.'
): NextResponse {
  const retryAfterSeconds = result.retryAfterSeconds ?? 60;
  return NextResponse.json(
    {
      error: result.unavailable ? 'This service is temporarily unavailable. Please retry shortly.' : message,
      retryAfter: retryAfterSeconds,
    },
    {
      status: result.unavailable ? 503 : 429,
      headers: {
        'Retry-After': String(retryAfterSeconds),
        'X-RateLimit-Reset': String(Math.floor(Date.now() / 1000) + retryAfterSeconds),
      },
    }
  );
}

/**
 * Basic bot protection:
 * - Honeypot field (must be empty; if populated, indicates a bot)
 * - Minimum time check: form submissions under 400ms are automated bots
 */
export function verifyBotProtection(options: {
  honeypot?: string | null;
  formStartTime?: number | string | null;
  minTimeMs?: number;
}): { isBot: boolean; reason?: string } {
  const { honeypot, formStartTime, minTimeMs = 400 } = options;

  // 1. Honeypot check
  if (honeypot && honeypot.trim().length > 0) {
    return { isBot: true, reason: 'Honeypot field triggered' };
  }

  // 2. Minimum form fill time check
  if (formStartTime) {
    const start = typeof formStartTime === 'number' ? formStartTime : parseInt(String(formStartTime), 10);
    if (!isNaN(start)) {
      const elapsed = Date.now() - start;
      if (elapsed > 0 && elapsed < minTimeMs) {
        return { isBot: true, reason: `Submission too rapid (${elapsed}ms < ${minTimeMs}ms)` };
      }
    }
  }

  return { isBot: false };
}
