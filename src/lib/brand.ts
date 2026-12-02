import tokens from '@/styles/design-tokens.json';

export const BRAND_PRIMARY = tokens.colors.apple.DEFAULT;
export const BRAND_PRIMARY_HOVER = tokens.colors.apple.hover;
export const BRAND_FOREST = tokens.colors.brand.forest;
export const BRAND_DEEP = tokens.colors.brand.deep;
export const BRAND_CREAM = tokens.colors.brand.cream;

export const FREE_DELIVERY_THRESHOLD = 299;
export const STANDARD_DELIVERY_FEE = 25;

export function getCouponDiscount(code: string | null, subtotal: number): number {
  if (code === 'MADURAI50' && subtotal >= 499) return 50;
  if (code === 'FIRST10' && subtotal >= 299) return Math.min(Math.round(subtotal * 0.1), 100);
  return 0;
}
