import type { Variant } from '@/data/products';

export type VariantSelection = { variantIndex: number; variantId?: string; variantLabel?: string };

export function variantSelection(variantIndex: number, variant?: Variant): VariantSelection {
  return variant ? { variantIndex, variantId: variant.id, variantLabel: variant.label } : { variantIndex };
}

export function sameVariant(a: VariantSelection, b: VariantSelection): boolean {
  if (a.variantId && b.variantId) return a.variantId === b.variantId;
  if (a.variantLabel || b.variantLabel) return Boolean(a.variantLabel && a.variantLabel === b.variantLabel);
  return a.variantIndex === b.variantIndex;
}

export function resolveVariant(variants: readonly Variant[], selection: VariantSelection): Variant | undefined {
  if (selection.variantId) return variants.find((variant) => variant.id === selection.variantId);
  if (selection.variantLabel) return variants.find((variant) => variant.label === selection.variantLabel);
}
