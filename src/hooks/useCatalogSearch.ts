import { useEffect, useState } from 'react';
import type { Product } from '@/data/products';
import { searchCatalogFast } from '@/lib/searchProducts';

export function useCatalogSearch(query: string, enabled = true) {
  const [settled, setSettled] = useState<{ query: string; products: Product[] | null }>();
  useEffect(() => {
    if (!enabled || query.length < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      void searchCatalogFast(query).then(
        (products) => { if (current) setSettled({ query, products }); },
        () => { if (current) setSettled({ query, products: null }); },
      );
    }, 200);
    return () => { current = false; clearTimeout(timer); };
  }, [query, enabled]);

  const result = enabled && query.length >= 2 && settled?.query === query ? settled : undefined;
  return { products: result?.products, pending: enabled && query.length >= 2 && !result, failed: result?.products === null };
}
