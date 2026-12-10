import { NextRequest, NextResponse } from 'next/server';
import type { CookieOptions } from '@supabase/ssr';
import { createServerSupabaseClient, requireAdmin, requireRider } from '@/lib/serverAuth';
import { publicServerData } from '@/lib/publicServerData';
import { products } from '@/data/products';
import {
  RATE_LIMITS,
  checkRateLimit,
  createRateLimitResponse,
  getClientIp,
} from '@/lib/rateLimit';

const MUTATION_METHODS = new Set(['POST', 'PUT', 'DELETE', 'PATCH']);

function requestOrigin(req: NextRequest): string | null {
  const host = req.headers.get('host');
  if (!host) return req.nextUrl.origin;
  if (!/^[a-z0-9.[\]:-]+$/i.test(host)) return null;

  const forwarded = process.env.VERCEL === '1' ? req.headers.get('x-forwarded-proto') : null;
  const protocol = forwarded === 'https' || forwarded === 'http' ? `${forwarded}:` : req.nextUrl.protocol;
  try {
    return new URL(`${protocol}//${host}`).origin;
  } catch {
    return null;
  }
}

function hasTrustedOrigin(req: NextRequest): boolean {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return false;
  const expected = requestOrigin(req);
  if (!expected) return false;

  const origin = req.headers.get('origin');
  if (origin !== null) return origin === expected;

  const referer = req.headers.get('referer');
  if (referer !== null) {
    try {
      return new URL(referer).origin === expected;
    } catch {
      return false;
    }
  }
  return !req.headers.has('cookie');
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const requestId = crypto.randomUUID();

  const product = /^\/products\/([^/]+)\/?$/.exec(pathname);
  if (product) {
    let id: string;
    try {
      id = decodeURIComponent(product[1]);
    } catch {
      return NextResponse.rewrite(new URL('/__missing-product', req.url), { status: 404 });
    }
    const { data, error } = await publicServerData.from('products').select('id').eq('id', id)
      .abortSignal(AbortSignal.timeout(2500)).maybeSingle();
    if (!error && !data) {
      return NextResponse.rewrite(new URL('/__missing-product', req.url), { status: 404 });
    }
    if (error && !products.some((entry) => entry.id === id)) {
      return NextResponse.rewrite(new URL('/product-unavailable', req.url), {
        status: 503, headers: { 'Cache-Control': 'no-store' },
      });
    }
    return NextResponse.next();
  }

  if (pathname.startsWith('/api/')) {
    const isPaymentWebhook = pathname === '/api/webhooks/payment' || pathname === '/api/webhooks/payment/';
    if (!isPaymentWebhook && MUTATION_METHODS.has(req.method) && !hasTrustedOrigin(req)) {
      return NextResponse.json({ error: 'Cross-site request validation failed' }, {
        status: 403,
        headers: { 'x-request-id': requestId },
      });
    }

    const ip = getClientIp(req);
    const catalog = pathname === '/api/catalog' || pathname === '/api/catalog/';
    const operations = /^\/api\/(admin|rider)(\/|$)/.test(pathname);
    if (catalog || operations) {
      const policy = catalog ? RATE_LIMITS.SEARCH_CATALOG : RATE_LIMITS.ADMIN_RIDER_API;
      const limit = await checkRateLimit(policy, ip);
      if (!limit.success) return createRateLimitResponse(limit, 'Too many requests. Please wait.');
    }

    const requestHeaders = new Headers(req.headers);
    requestHeaders.set('x-request-id', requestId);
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    if (operations || /^\/api\/(auth|orders)(\/|$)/.test(pathname)) {
      response.headers.set('Cache-Control', 'private, no-store');
    }
    response.headers.set('x-request-id', requestId);
    return response;
  }

  const portal = pathname === '/admin' || pathname.startsWith('/admin/') ? 'admin' : 'rider';
  const loginPath = `/${portal}/login`;
  if (pathname === loginPath || pathname === `${loginPath}/`) {
    return NextResponse.next();
  }

  const authCookies = new Map<string, { name: string; value: string; options: CookieOptions }>();
  const authHeaders = new Headers();
  const supabase = createServerSupabaseClient(req, (cookiesToSet, headers) => {
    for (const cookie of cookiesToSet) {
      req.cookies.set(cookie.name, cookie.value);
      authCookies.set(cookie.name, cookie);
    }
    for (const [name, value] of Object.entries(headers)) {
      authHeaders.set(name, value);
    }
  });
  const guard = portal === 'admin' ? requireAdmin : requireRider;
  const access = await guard(req, supabase);
  const res = access instanceof NextResponse
    ? NextResponse.redirect(new URL(loginPath, requestOrigin(req) ?? req.nextUrl.origin))
    : NextResponse.next({ request: { headers: req.headers } });

  authCookies.forEach(({ name, value, options }) => {
    res.cookies.set(name, value, options);
  });
  authHeaders.forEach((value, name) => res.headers.set(name, value));
  res.headers.set('Cache-Control', 'private, no-store');
  res.headers.set('x-request-id', requestId);
  return res;
}

export const config = {
  matcher: ['/api/:path*', '/admin/:path*', '/rider/:path*', '/products/:id'],
};
