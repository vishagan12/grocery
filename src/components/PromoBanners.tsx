'use client';

import React from 'react';
import { useStore } from '@/context/StoreContext';
import { t } from '@/data/translations';
import { IconTag, IconTruck } from './Icons';

const bannerSizes = '(min-width: 1280px) 610px, (min-width: 768px) calc(50vw - 34px), calc(100vw - 24px)';

export default function PromoBanners() {
  const { state, dispatch } = useStore();
  const lang = state.lang;

  function browse(sort: string) {
    dispatch({ type: 'SET_SEARCH', query: '' });
    dispatch({ type: 'SET_CATEGORY', category: 'all' });
    dispatch({ type: 'SET_SORT', sort });
    dispatch({ type: 'SET_PAGE', page: 'products' });
  }

  return (
    <section className="py-4 sm:py-6 bg-white">
      <div className="max-w-7xl mx-auto px-3 sm:px-6">
        <div className="grid md:grid-cols-2 gap-3 sm:gap-5">
          {/* Weekend Super Saver Banner - 100% full text visible */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => browse('discount')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                browse('discount');
              }
            }}
            className="relative rounded-2xl sm:rounded-3xl overflow-hidden group hover:shadow-lg transition-all duration-300 cursor-pointer min-h-[160px] sm:min-h-[190px] flex items-center p-4 sm:p-7 shadow-2xs border border-emerald-900/10 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-apple"
          >
            <img
              src="/images/promo-wholesale.webp"
              srcSet="/images/promo-wholesale.webp 400w, /images/promo-wholesale-2x.webp 800w"
              sizes={bannerSizes}
              alt="Weekend Grocery Deals"
              width={800}
              height={360}
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#173812]/95 via-[#1D4A17]/85 to-transparent" />

            <div className="relative z-10 max-w-sm text-white min-w-0">
              <span className="inline-flex items-center gap-1.5 bg-[#FDE047] text-[#1E3B18] text-[10px] sm:text-[11px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider mb-2 shadow-2xs whitespace-nowrap">
                <IconTag className="w-3 h-3 shrink-0" />
                <span>{t('limitedOffer', lang)}</span>
              </span>
              <h3 className="text-lg sm:text-2xl font-black text-white leading-tight mb-1">
                {t('weekendSaver', lang)}
              </h3>
              <p className="text-white/85 text-xs sm:text-sm font-medium leading-normal">
                {t('upTo30Off', lang)}
              </p>
            </div>
          </div>

          {/* 20-Min Delivery Banner - 100% full text visible */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => browse('popularity')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                browse('popularity');
              }
            }}
            className="relative rounded-2xl sm:rounded-3xl overflow-hidden group hover:shadow-lg transition-all duration-300 cursor-pointer min-h-[160px] sm:min-h-[190px] flex items-center p-4 sm:p-7 shadow-2xs border border-emerald-900/10 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-apple"
          >
            <img
              src="/images/promo-festival.webp"
              srcSet="/images/promo-festival.webp 400w, /images/promo-festival-2x.webp 800w"
              sizes={bannerSizes}
              alt="Express Delivery Fresh Produce"
              width={800}
              height={360}
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#142C12]/95 via-[#1D3E1A]/85 to-transparent" />

            <div className="relative z-10 max-w-sm text-white min-w-0">
              <span className="inline-flex items-center gap-1.5 bg-apple text-white text-[10px] sm:text-[11px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider mb-2 shadow-2xs whitespace-nowrap">
                <IconTruck className="w-3 h-3 text-white shrink-0" />
                <span>{t('expressRider', lang)}</span>
              </span>
              <h3 className="text-lg sm:text-2xl font-black text-white leading-tight mb-1">
                {lang === 'ta' ? '20 நிமிட விரைவு டெலிவரி' : '20-Min Superfast Delivery'}
              </h3>
              <p className="text-white/85 text-xs sm:text-sm font-medium leading-normal">
                {t('byOurRiders', lang)}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
