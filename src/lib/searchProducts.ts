import type { Product } from '@/data/products';

const requests = new Map<string, Promise<Product[]>>();
let recent: { query: string; products: Product[]; expires: number } | undefined;

export function searchCatalogFast(query: string): Promise<Product[]> {
  const term = query.trim().slice(0, 60);
  if (term.length < 2) return Promise.resolve([]);
  if (recent?.query === term && recent.expires > Date.now()) return Promise.resolve(recent.products);
  const active = requests.get(term);
  if (active) return active;
  const request = (async () => {
    const response = await fetch('/api/catalog?' + new URLSearchParams({ q: term }), {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('Search is temporarily unavailable');
    const data = await response.json();
    if (!Array.isArray(data.catalog)) throw new Error('Search response is invalid');
    recent = { query: term, products: data.catalog, expires: Date.now() + 15_000 };
    return recent.products;
  })().finally(() => requests.delete(term));
  requests.set(term, request);
  return request;
}
