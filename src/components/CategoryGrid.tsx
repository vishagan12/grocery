'use client';

import { ArrowRight } from 'lucide-react';
import { useStore } from '@/context/StoreContext';

const aisles = [
  {
    titleEn: 'Grocery & Kitchen',
    titleTa: 'மளிகை & சமையலறை பொருட்கள்',
    items: [
      {
        id: 'vegetables-fruits',
        nameEn: 'Vegetables & Fruits',
        nameTa: 'காய்கறி & பழங்கள்',
        image: '/images/cat-vegetables-fruits.webp',
      },
      {
        id: 'rice-grains',
        nameEn: 'Atta, Rice & Dal',
        nameTa: 'மாவு, அரிசி & பருப்பு',
        image: '/images/cat-rice-grains.webp',
      },
      {
        id: 'oils-ghee',
        nameEn: 'Oil, Ghee & Masala',
        nameTa: 'எண்ணெய் & மசாலா',
        image: '/images/cat-oils-ghee.webp',
      },
      {
        id: 'dairy-eggs',
        nameEn: 'Dairy, Bread & Eggs',
        nameTa: 'பால், ரொட்டி & முட்டை',
        image: '/images/cat-dairy-eggs.webp',
      },
    ],
  },
  {
    titleEn: 'Snacks & Drinks',
    titleTa: 'சிற்றுண்டி & குளிர்பானங்கள்',
    items: [
      {
        id: 'snacks-biscuits',
        nameEn: 'Chips & Namkeen',
        nameTa: 'சிப்ஸ் & முறுக்கு',
        image: '/images/cat-snacks-biscuits.webp',
      },
      {
        id: 'dals-pulses',
        nameEn: 'Dals, Pulses & Spices',
        nameTa: 'பருப்பு & மசாலா',
        image: '/images/cat-dals-pulses.webp',
      },
      {
        id: 'beverages',
        nameEn: 'Tea, Coffee & Drinks',
        nameTa: 'டீ, காபி & பானங்கள்',
        image: '/images/cat-beverages.webp',
      },
      {
        id: 'household-pooja',
        nameEn: 'Kitchenware & Pooja',
        nameTa: 'வீட்டு உபயோகம் & பூஜை',
        image: '/images/cat-household-pooja.webp',
      },
    ],
  },
];

const originalIds = new Set(aisles.flatMap((aisle) => aisle.items.map((category) => category.id)));

export default function CategoryGrid() {
  const { state, dispatch } = useStore();
  const { lang } = state;
  const additional = state.categories.filter((category) => !originalIds.has(category.id));
  const sections = additional.length
    ? [...aisles, { titleEn: 'More categories', titleTa: 'மேலும் பிரிவுகள்', items: additional }]
    : aisles;

  function browse(category: string) {
    dispatch({ type: 'SET_SEARCH', query: '' });
    dispatch({ type: 'SET_CATEGORY', category });
    dispatch({ type: 'SET_SORT', sort: 'popularity' });
    dispatch({ type: 'SET_PAGE', page: 'products' });
  }

  return (
    <section className="bg-white py-4 sm:py-7">
      <div className="mx-auto max-w-7xl px-3 sm:px-6">
        {sections.map((aisle, index) => (
          <div key={aisle.titleEn} className={index ? 'mt-6 sm:mt-8' : undefined}>
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-1">
              <h2 className="text-base font-black tracking-tight text-brand-slate sm:text-xl">
                {lang === 'ta' ? aisle.titleTa : aisle.titleEn}
              </h2>
              {index === 0 && (
                <button type="button" onClick={() => browse('all')}
                  className="flex shrink-0 items-center gap-1 text-xs font-black text-apple transition-colors hover:text-apple-hover sm:text-sm">
                  {lang === 'ta' ? 'அனைத்தும்' : 'See all'}
                  <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2 sm:gap-3.5 md:grid-cols-8">
              {aisle.items.map((category) => (
                <button key={category.id} type="button" onClick={() => browse(category.id)}
                  className="group flex min-w-0 select-none flex-col items-center rounded-xl text-center">
                  <span className={`mb-1.5 block aspect-square w-full overflow-hidden rounded-2xl bg-slate-100 shadow-2xs transition-all group-hover:shadow-xs ${state.activeCategory === category.id
                    ? 'border-2 border-apple ring-2 ring-apple'
                    : 'border border-slate-200/90 group-hover:border-apple'}`}>
                    <img src={category.image} alt="" width={300} height={300} loading="lazy" decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                  </span>
                  <span className="w-full break-words px-0.5 text-[11px] font-bold leading-tight text-slate-800 sm:text-xs">
                    {lang === 'ta' ? category.nameTa : category.nameEn}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
