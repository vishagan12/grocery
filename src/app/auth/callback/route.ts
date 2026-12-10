import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/serverAuth';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') || '/';
  let destination = new URL('/', origin);
  if (next.startsWith('/')) {
    try {
      const candidate = new URL(next, origin);
      if (candidate.origin === origin) {
        destination = candidate;
      }
    } catch {
      // Fall back to the storefront for malformed destinations.
    }
  }

  if (code) {
    const response = NextResponse.redirect(destination);
    const supabase = createServerSupabaseClient(request, (cookiesToSet, headers) => {
      for (const { name, value, options } of cookiesToSet) {
        request.cookies.set(name, value);
        response.cookies.set(name, value, options);
      }
      Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
    });

    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return response;
    }
  }

  // Return user to an error page or home if exchange fails
  return NextResponse.redirect(`${origin}/?error=auth_exchange_failed`);
}

