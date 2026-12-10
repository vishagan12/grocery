import { NextRequest, NextResponse } from 'next/server';
import { publicServerData as supabase } from '@/lib/publicServerData';
import type { Json } from '@/lib/database.types';
import { products as initialProducts } from '@/data/products';
import { readSharedCatalog } from '@/lib/storefrontCatalogCache';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';
export const maxDuration = 15;

const initialOrder = new Map(initialProducts.map((product, index) => [product.id, index]));
const noStore = { 'Cache-Control': 'no-store' };

type CatalogRow = {
  id: string;
  name_en: string;
  name_ta?: string | null;
  category_id: string | null;
  image: string;
  in_stock: boolean | null;
  badge?: string | null;
  badge_ta?: string | null;
};

type VariantRow = {
  id: string;
  label: string;
  price: number;
  mrp: number;
  stock_qty: number | null;
};

type CategoryRow = { id: string; name_en: string; name_ta: string | null; image: string | null };
type ListingRows = (CatalogRow & { product_variants: VariantRow[] })[];

function searchVariants(value: Json): VariantRow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [];
    const { id, label, price, mrp, stock_qty } = entry;
    if (typeof id !== 'string' || typeof label !== 'string' ||
        typeof price !== 'number' || typeof mrp !== 'number') return [];
    return [{ id, label, price, mrp, stock_qty: typeof stock_qty === 'number' ? stock_qty : null }];
  });
}

function toProduct(row: CatalogRow, variants: VariantRow[]) {
  return {
    id: row.id,
    nameEn: row.name_en,
    nameTa: row.name_ta ?? '',
    category: row.category_id ?? '',
    image: row.image,
    inStock: Boolean(row.in_stock) && variants.length > 0,
    badge: row.badge ?? undefined,
    badgeTa: row.badge_ta ?? undefined,
    variants: variants.map((variant) => ({
      id: variant.id,
      label: variant.label,
      price: Number(variant.price),
      mrp: Number(variant.mrp),
      stock_qty: variant.stock_qty ?? 0,
    })),
  };
}

function toListing(products: ListingRows, categories: CategoryRow[]) {
  return {
    catalog: products.filter((row) => row.product_variants.length > 0)
      .map((row) => toProduct(row, row.product_variants))
      .sort((a, b) => (initialOrder.get(a.id) ?? Infinity) - (initialOrder.get(b.id) ?? Infinity)),
    categories: categories.map((category) => ({
      id: category.id, nameEn: category.name_en, nameTa: category.name_ta ?? '', image: category.image ?? '',
    })),
  };
}

async function loadSnapshot(signal: AbortSignal) {
  const { data, error } = await supabase.rpc('storefront_catalog_snapshot').abortSignal(signal);
  if (error) throw error;
  const snapshot = data as {
    revision: string; products: ListingRows; categories: CategoryRow[];
  } | null;
  if (!snapshot?.revision || !Array.isArray(snapshot.products) || !Array.isArray(snapshot.categories)) {
    throw new Error('Catalog snapshot unavailable');
  }
  return { revision: snapshot.revision, ...toListing(snapshot.products, snapshot.categories) };
}

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get('q')?.trim().slice(0, 60) ?? '';
  const started = performance.now();
  const signal = AbortSignal.timeout(4000);

  try {
    if (query.length < 2 && process.env.CATALOG_REDIS_CACHE === '1') {
      const { data: state, error } = await supabase.rpc('storefront_catalog_state').abortSignal(signal).single();
      if (state && !error) {
        const { entry, acceptingOrders, cache } = await readSharedCatalog(
          state.revision, state.accepting_orders, () => loadSnapshot(signal),
        );
        return NextResponse.json({ catalog: entry.catalog, categories: entry.categories, acceptingOrders }, {
          headers: { ...noStore, 'Server-Timing': `catalog;dur=${Math.round(performance.now() - started)}, catalog-cache;desc="${cache}"` },
        });
      }
      // Support preview and rollbacks where the additive migration has not been applied.
      if (error?.code !== 'PGRST202' && error?.code !== '42883') throw new Error('Catalog state unavailable');
    }

    const flagsQuery = supabase.from('feature_flags').select('enabled')
      .eq('key', 'accepting_orders').abortSignal(signal).maybeSingle();

    if (query.length >= 2) {
      const [results, flag] = await Promise.all([
        supabase.rpc('search_products_fast', { query, p_limit: 30 }).abortSignal(signal),
        flagsQuery,
      ]);
      if (results.error || flag.error) throw new Error('Catalog search unavailable');
      const catalog = (results.data ?? []).flatMap((row) => {
        const variants = searchVariants(row.variants);
        return variants.length ? [toProduct(row, variants)] : [];
      });
      return NextResponse.json({
        catalog, query, count: catalog.length, acceptingOrders: flag.data?.enabled !== false,
      }, { headers: noStore });
    }

    const [categories, products, flag] = await Promise.all([
      supabase.from('categories').select('id, name_en, name_ta, image').order('id').abortSignal(signal),
      supabase.from('products')
        .select('id, name_en, name_ta, category_id, image, in_stock, badge, badge_ta, product_variants(id, label, price, mrp, stock_qty)')
        .order('id').abortSignal(signal),
      flagsQuery,
    ]);
    if (categories.error || products.error || flag.error) throw new Error('Catalog unavailable');

    return NextResponse.json({
      ...toListing(products.data ?? [], categories.data ?? []),
      acceptingOrders: flag.data?.enabled !== false,
    }, { headers: noStore });
  } catch {
    logger.warn('CATALOG_READ_UNAVAILABLE', 'Catalog dependency read failed', {
      mode: query.length >= 2 ? 'search' : 'listing', elapsedMs: Math.round(performance.now() - started),
    }, req.headers.get('x-request-id') ?? undefined);
    return NextResponse.json({ error: 'Catalog temporarily unavailable', acceptingOrders: false },
      { status: 503, headers: noStore });
  }
}
