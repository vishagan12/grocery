'use client';

import { variantSelection } from '@/lib/cartVariant';

import React, { useState } from 'react';
import { Clock, Heart, Minus, Plus } from 'lucide-react';
import { Product } from '@/data/products';
import { useStore } from '@/context/StoreContext';
import { t } from '@/data/translations';
import ProductImage from './ProductImage';

type Props = {
  product: Product;
  priority?: boolean;
  eager?: boolean;
};

export default function ProductCard({ product, priority = false, eager = false }: Props) {
  const { state, dispatch, getItemQuantity, isWishlisted, toggleWishlist, showToast } = useStore();
  const { lang } = state;
  const name = lang === 'ta' ? product.nameTa : product.nameEn;
  const [selectedVariant, setSelectedVariant] = useState(0);
  const variantIndex = selectedVariant < product.variants.length ? selectedVariant : 0;
  const variant = product.variants[variantIndex];
  const quantity = getItemQuantity(product.id, variantIndex, variant);
  const wishlisted = isWishlisted(product.id);
  const available = state.catalogStatus === 'available' && product.inStock && Boolean(variant);
  const discount = variant && variant.mrp > variant.price ? Math.round(100 * (1 - variant.price / variant.mrp)) : 0;
  const unavailableText = lang === 'ta' ? 'இருப்பில் இல்லை' : 'Out of stock';

  function changeQuantity(delta: number) {
    dispatch({ type: 'UPDATE_QUANTITY', productId: product.id, ...variantSelection(variantIndex, variant), quantity: quantity + delta });
  }

  return (
    <article className="group relative isolate flex h-full min-w-0 select-none flex-col rounded-2xl border border-slate-200/80 bg-white p-2 shadow-2xs transition-shadow duration-200 hover:shadow-md sm:p-2.5">
      {discount > 0 && (
        <span className="pointer-events-none absolute left-0 top-0 z-10 whitespace-nowrap rounded-br-xl rounded-tl-xl bg-apple px-2 py-0.5 text-[10px] font-black text-brand-forest shadow-2xs sm:text-[11px]">
          {discount}% {lang === 'ta' ? 'தள்ளுபடி' : 'OFF'}
        </span>
      )}
      <button type="button" onClick={() => toggleWishlist(product.id)}
        aria-label={lang === 'ta' ? `${name} விருப்பப்பட்டியலில்` : `Save ${name} to wishlist`} aria-pressed={wishlisted}
        className={`absolute right-1.5 top-1.5 z-10 grid h-9 w-9 place-items-center rounded-full border shadow-xs transition-all active:scale-90 ${wishlisted
          ? 'border-rose-200 bg-rose-50 text-rose-600'
          : 'border-slate-200/80 bg-white/90 text-slate-500 hover:bg-white hover:text-rose-600'}`}>
        <Heart aria-hidden="true" className={`h-4 w-4 transition-transform ${wishlisted ? 'scale-110 fill-current' : ''}`} />
      </button>
      <div className="mb-2 grid aspect-square w-full overflow-hidden rounded-xl border border-slate-100 bg-brand-cream p-1.5 transition-colors group-hover:bg-brand-mint/50 sm:p-2">
        <ProductImage src={product.image} alt="" category={product.category} priority={priority} eager={eager}
          className="h-full w-full transition-transform duration-300 group-hover:scale-105" />
      </div>
      <div className="mb-1.5 inline-flex w-fit items-center gap-1 whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
        <Clock aria-hidden="true" className="h-3 w-3 shrink-0" />
        <span>{lang === 'ta' ? '20 நிமிடம்' : '20 MINS'}</span>
      </div>
      <h3 className="mb-1 break-words text-xs font-extrabold leading-snug text-brand-slate xs:text-sm sm:text-base">
        <button type="button" className="text-left transition-colors hover:text-brand-deep after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-brand-deep"
          onClick={() => {
            dispatch({ type: 'SET_PRODUCT_DETAIL', id: product.id });
            dispatch({ type: 'SET_PAGE', page: 'product-detail' });
          }}>
          {name}
        </button>
      </h3>
      <div className="my-1 flex min-h-[30px] min-w-0 items-center rounded-lg">
        {product.variants.length > 1 ? (
          <div role="group" aria-label={lang === 'ta' ? `${name} பேக் அளவு` : `Pack size for ${name}`}
            className="no-scrollbar relative z-10 flex min-w-0 items-center gap-1 overflow-x-auto px-0.5 py-1">
            {product.variants.map((pack, index) => (
              <button type="button" key={pack.id ?? index} onClick={() => setSelectedVariant(index)}
                aria-pressed={index === variantIndex}
                className={`min-h-6 shrink-0 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition-colors sm:text-[11px] ${index === variantIndex
                  ? 'border-brand-primary bg-brand-primary text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-brand-primary/40'}`}>
                {pack.label}
              </button>
            ))}
          </div>
        ) : variant && (
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700 sm:text-[11px]">
            {variant.label}
          </span>
        )}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 pt-2">
        {variant && (
          <div className="flex min-w-0 flex-col">
            <strong className="text-sm font-extrabold leading-none text-brand-slate sm:text-base">₹{variant.price}</strong>
            {variant.mrp > variant.price && <del className="mt-0.5 text-[10px] leading-none text-slate-600 sm:text-xs">₹{variant.mrp}</del>}
          </div>
        )}
        {quantity > 0 ? (
          <div className="relative z-10 flex min-h-9 items-center rounded-xl bg-brand-primary text-sm font-bold text-white shadow-sm sm:min-h-10">
            <button type="button" aria-label={lang === 'ta' ? `${name} அளவைக் குறை` : `Decrease quantity of ${name}`} onClick={() => changeQuantity(-1)} className="grid h-9 w-8 place-items-center rounded-xl"><Minus aria-hidden="true" size={16} /></button>
            <span className="tabular-nums" aria-live="polite">{quantity}</span>
            <button type="button" disabled={!available} aria-label={lang === 'ta' ? `${name} அளவைக் கூட்டு` : `Increase quantity of ${name}`} onClick={() => changeQuantity(1)} className="grid h-9 w-8 place-items-center rounded-xl disabled:opacity-50"><Plus aria-hidden="true" size={16} /></button>
          </div>
        ) : (
          <button type="button" disabled={!available}
            aria-label={available ? (lang === 'ta' ? `${name} கூடையில் சேர்` : `Add ${name} to cart`) : unavailableText}
            onClick={() => {
              dispatch({ type: 'ADD_TO_CART', productId: product.id, ...variantSelection(variantIndex, variant) });
              showToast(t('addedToCart', lang));
            }}
            className="relative z-10 inline-flex min-h-9 min-w-16 items-center justify-center whitespace-nowrap rounded-xl border-2 border-brand-primary bg-brand-mint px-2.5 text-xs font-extrabold text-brand-forest shadow-2xs transition-colors hover:bg-brand-primary hover:text-white disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-600 sm:min-h-10 sm:min-w-20 sm:text-sm">
            {available ? (lang === 'ta' ? 'சேர்' : 'ADD') : unavailableText}
          </button>
        )}
      </div>
    </article>
  );
}
