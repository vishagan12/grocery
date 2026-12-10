export type CheckoutAttempt = { fingerprint: string; key: string };

export async function checkoutFingerprint(payload: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function readCheckoutAttempt(raw: string | null): CheckoutAttempt | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    if (typeof value?.key === 'string' && /^[0-9a-f-]{36}$/i.test(value.key) &&
        typeof value.fingerprint === 'string' && /^[0-9a-f]{64}$/.test(value.fingerprint)) return value;
  } catch {}
  return null;
}
