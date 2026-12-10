'use client';

import { useState, type FormEvent } from 'react';

export function LegacyOrderTracking() {
  const [reference, setReference] = useState('');
  const [secret, setSecret] = useState('');
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setResult('');
    try {
      const entered = reference.trim();
      const storageKey = 'sas_guest_tracking:' + entered.toUpperCase().replace(/^#/, '');
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
      const credential = secret.trim() || saved?.orderSecret;
      if (!credential) {
        setResult('Enter your tracking code or use the device where you placed the order.');
        return;
      }
      const orderId = saved?.id ?? entered;
      const response = await fetch('/api/orders?orderId=' + encodeURIComponent(orderId), {
        headers: { 'x-order-secret': credential },
        signal: AbortSignal.timeout(8000),
      });
      const order = response.ok ? (await response.json()).orders?.[0] : null;
      const labels = ['Order received', 'Packing', 'Out for delivery', 'Delivered', 'Cancelled'];
      setResult(order ? labels[order.status] ?? 'Status unavailable' : 'No order could be verified with those details.');
    } catch {
      setResult('Tracking is temporarily unavailable. Please retry.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <details id="guest-order-tracking" className="mt-6 text-left">
      <summary className="cursor-pointer font-semibold">Track a guest order</summary>
      <form className="mt-3 space-y-2" onSubmit={lookup}>
        <label className="block text-sm">Order reference
          <input className="block w-full rounded border p-2" value={reference} onChange={(event) => setReference(event.target.value)} maxLength={100} required />
        </label>
        <label className="block text-sm">Tracking code if saved separately
          <input className="block w-full rounded border p-2" type="password" autoComplete="off" value={secret} onChange={(event) => setSecret(event.target.value)} maxLength={36} />
        </label>
        <button className="rounded bg-brand-deep px-4 py-2 text-white" disabled={busy}>{busy ? 'Checking…' : 'Check status'}</button>
        <p role="status" className="text-sm">{result}</p>
      </form>
    </details>
  );
}
