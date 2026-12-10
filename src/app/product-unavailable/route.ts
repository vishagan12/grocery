import tokens from '@/styles/design-tokens.json';

const { colors } = tokens;

export function GET() {
  return new Response(`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Product unavailable | Sri Amman Supermarket</title>
<style>
  body { background: ${colors.brand.cream}; color: ${colors.brand.forest}; font: 1rem/1.6 system-ui, sans-serif; margin: 0; }
  main { max-width: 36rem; margin: 12vh auto; padding: 1.5rem; }
  h1 { font-size: clamp(1.5rem, 4vw, 2rem); line-height: 1.2; }
  a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 1rem; border-radius: .75rem; background: ${colors.apple.DEFAULT}; color: ${colors.brand.forest}; font-weight: 700; }
  a:focus-visible { outline: 2px solid currentColor; outline-offset: 4px; }
</style>
<main>
<p>Sri Amman Supermarket</p>
<h1>Product details are temporarily unavailable</h1>
<p lang="ta">பொருள் விவரங்கள் தற்காலிகமாக கிடைக்கவில்லை.</p>
<a href="/products">Browse products</a>
</main>
</html>`, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '30' },
  });
}
