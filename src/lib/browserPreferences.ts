export function readBrowserPreferences(raw: string) {
  const value = JSON.parse(raw);
  const cart = Array.isArray(value?.cart) ? value.cart.flatMap((item: unknown) => {
    if (!item || typeof item !== 'object') return [];
    const { productId, variantIndex, quantity, variantId, variantLabel } = item as Record<string, unknown>;
    if (typeof productId !== 'string' || !productId ||
        typeof variantIndex !== 'number' || !Number.isSafeInteger(variantIndex) || variantIndex < 0 ||
        typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity <= 0) return [];
    return [{
      productId, variantIndex, quantity,
      ...(typeof variantId === 'string' && variantId.length <= 128 ? { variantId } : {}),
      ...(typeof variantLabel === 'string' && variantLabel.length <= 150 ? { variantLabel } : {}),
    }];
  }) : [];
  const wishlist: string[] = Array.isArray(value?.wishlist)
    ? value.wishlist.filter((id: unknown): id is string => typeof id === 'string' && id.length > 0)
    : [];
  const legacyWishlist = wishlist.length === 3 && ['mil-1', 'ric-1', 'oil-1'].every((id) => wishlist.includes(id));
  const lang = value?.lang === 'ta' ? 'ta' : 'en';
  return { cart, wishlist: legacyWishlist ? [] : wishlist, lang } as const;
}

const orderReferencePattern = /^#?SAS-[a-z0-9]{4,80}$/i;
const guestSecretPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function legacyGuestReceipts(raw: string) {
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed?.orders)) return [];
  return parsed.orders.flatMap((record: unknown) => {
    if (!record || typeof record !== 'object') return [];
    const { id, orderSecret } = record as Record<string, unknown>;
    if (typeof id !== 'string' || !orderReferencePattern.test(id) ||
        typeof orderSecret !== 'string' || !guestSecretPattern.test(orderSecret)) return [];
    return [{ id, orderSecret }];
  }) as { id: string; orderSecret: string }[];
}
