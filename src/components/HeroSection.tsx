'use client';

import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { ArrowRight, Pause, Play, Sparkles, Zap } from 'lucide-react';
import { useStore } from '@/context/StoreContext';

const heroSlides = [
  {
    id: 'monthly-bundle',
    tagEn: 'Bestselling Bundle',
    tagTa: 'குடும்ப மெகா சேமிப்பு',
    titleEn: 'Monthly Maligai Bundle',
    titleTa: 'மாதாந்திர மளிகை தொகுப்பு',
    subEn: 'Rice, Dals, Oils & Masalas in 1 tap',
    subTa: 'அரிசி, பருப்பு, எண்ணெய் & மசாலா அனைத்தும் ஒரே கிளிக்கில்',
    price: '₹1,725',
    saveEn: 'SAVE ₹320',
    saveTa: 'ரூ.320 மிச்சம்',
    actionEn: 'Order Now',
    actionTa: 'ஆர்டர் செய்',
    image: '/images/hero-bundle.webp',
    targetPage: 'monthly-list' as const,
  },
  {
    id: 'super-saver-deals',
    tagEn: 'Today Special Offers',
    tagTa: 'இன்றைய அதிரடி தள்ளுபடி',
    titleEn: 'Wholesale Grocery Deals',
    titleTa: 'மொத்த விலை மளிகை சலுகைகள்',
    subEn: 'Top kitchen essentials at direct counter prices',
    subTa: 'அத்தியாவசிய சமையல் மளிகைக்கு 30% வரை நேரடி தள்ளுபடி',
    price: 'Up to 30% OFF',
    saveEn: 'HOT DEALS',
    saveTa: 'சூப்பர் சேவர்',
    actionEn: 'View Deals',
    actionTa: 'சலுகைகள் பார்',
    image: '/images/hero-deals.webp',
    targetPage: 'products' as const,
    targetCat: 'all',
    targetSort: 'discount',
  },
  {
    id: 'fresh-farm-produce',
    tagEn: 'Farm Fresh Direct',
    tagTa: 'நேரடி பண்ணை புதிய வரத்து',
    titleEn: 'Morning Fresh Vegetables',
    titleTa: 'காலை புதிய பண்ணை காய்கறிகள்',
    subEn: 'Harvested fresh & delivered in 20 minutes',
    subTa: 'தினசரி காலை புதிய காய்கறிகள் உங்கள் வாசலில்',
    price: 'Daily Fresh',
    saveEn: 'FRESH PICK',
    saveTa: 'புதியது',
    actionEn: 'Shop Veggies',
    actionTa: 'காய்கறி வாங்க',
    image: '/images/hero-veggies.webp',
    targetPage: 'products' as const,
    targetCat: 'vegetables-fruits',
  },
];

const bentoCards = [
  {
    id: 'vegetables-fruits',
    titleEn: 'Fresh Farm Vegetables',
    titleTa: 'பண்ணை காய்கறிகள்',
    badgeEn: 'Up to 25% Off',
    badgeTa: '25% வரை தள்ளுபடி',
    subEn: 'Daily Fresh Stock',
    subTa: 'தினசரி புதிய வரத்து',
    image: '/images/cat-vegetables-fruits.webp',
  },
  {
    id: 'oils-ghee',
    titleEn: 'Cooking Oils & Ghee',
    titleTa: 'சமையல் எண்ணெய் & நெய்',
    badgeEn: 'Wholesale Price',
    badgeTa: 'மொத்த விலை சேமிப்பு',
    subEn: 'Direct Store Counter',
    subTa: 'கவுண்டர் விலை',
    image: '/images/cat-oils-ghee.webp',
  },
  {
    id: 'dairy-eggs',
    titleEn: 'Aavin Dairy & Eggs',
    titleTa: 'ஆவின் பால் & முட்டை',
    badgeEn: 'Morning Fresh',
    badgeTa: 'காலை புதிய வரத்து',
    subEn: 'Chilled & Inspected',
    subTa: 'பரிசோதிக்கப்பட்ட தரம்',
    image: '/images/cat-dairy-eggs.webp',
  },
  {
    id: 'household-pooja',
    titleEn: 'Daily Pooja Essentials',
    titleTa: 'பூஜை & விசேஷ தேவைகள்',
    badgeEn: 'Pooja Needs',
    badgeTa: 'விசேஷ தேவைகள்',
    subEn: 'Camphor, Agarbatti & Oils',
    subTa: 'கற்பூரம், அகர்பத்தி',
    image: '/images/cat-household-pooja.webp',
  },
];

export default function HeroSection() {
  const { state: { lang }, dispatch } = useStore();
  const [activeSlide, setActiveSlide] = useState(0);
  const [hasAdvanced, setHasAdvanced] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const touchStart = useRef<number | null>(null);
  const currentSlide = heroSlides[activeSlide];

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncPlayback = () => setPlaying(!preference.matches);
    syncPlayback();
    preference.addEventListener('change', syncPlayback);
    return () => preference.removeEventListener('change', syncPlayback);
  }, []);

  useEffect(() => {
    if (!playing || hovered || focused) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setHasAdvanced(true);
      setActiveSlide((index) => (index + 1) % heroSlides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activeSlide, playing, hovered, focused]);

  function selectSlide(index: number) {
    setHasAdvanced(true);
    setActiveSlide((index + heroSlides.length) % heroSlides.length);
  }

  function handleTouchEnd(event: TouchEvent) {
    if (touchStart.current === null) return;
    const distance = touchStart.current - event.changedTouches[0].clientX;
    touchStart.current = null;
    if (Math.abs(distance) > 40) selectSlide(activeSlide + (distance > 0 ? 1 : -1));
  }

  function browse(category: string, sort = 'popularity') {
    dispatch({ type: 'SET_SEARCH', query: '' });
    dispatch({ type: 'SET_CATEGORY', category });
    dispatch({ type: 'SET_SORT', sort });
    dispatch({ type: 'SET_PAGE', page: 'products' });
  }

  return (
    <section aria-label={lang === 'ta' ? 'சூப்பர் சேவர்' : 'Super Saver'} className="bg-gradient-to-b from-apple/30 via-apple/10 to-white pt-2.5 sm:pt-3.5 pb-5 sm:pb-7 px-3 sm:px-6">
      <div className="max-w-7xl mx-auto">
        {/* Top Headline Banner: Super Saver Typography - 100% full text visible without ellipses */}
        <div className="py-2 px-3 mb-3 bg-white/95 rounded-2xl border border-apple/20 shadow-2xs flex items-center justify-center gap-1.5 sm:gap-2">
          <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-apple shrink-0" />
          <h1 className="text-[11px] xs:text-xs sm:text-sm font-extrabold text-brand-forest tracking-tight text-center whitespace-normal sm:whitespace-nowrap leading-tight">
            {lang === 'ta'
              ? 'ஸ்ரீ அம்மன் சூப்பர் சேவர் • அத்தியாவசிய மளிகைக்கு 30% வரை தள்ளுபடி'
              : 'Sri Amman Super Saver • Up to 30% OFF Daily Essentials'}
          </h1>
          <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-apple shrink-0" />
        </div>

        {/* 3-Column Asymmetric Bento Grid (Mobile & Desktop) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-4">
          {/* Left Tall Card: Dynamic Swipeable Auto-Carousel (5s interval, touch swipe, smooth fade) */}
          <div
            onTouchStart={(event) => { touchStart.current = event.touches[0].clientX; }}
            onTouchEnd={handleTouchEnd}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onFocus={() => setFocused(true)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
            }}
            className="md:col-span-5 relative rounded-2xl sm:rounded-3xl overflow-hidden bg-slate-900 text-white p-4 sm:p-5 md:p-6 flex flex-col justify-between shadow-xs hover:shadow-md transition-shadow duration-300 cursor-pointer min-h-[165px] sm:min-h-[210px] md:min-h-[360px] group border border-emerald-800/30 select-none min-w-0 touch-pan-y"
          >
            {/* Background Image Overlay with smooth fade */}
            <div className="absolute inset-0 z-0">
              <img
                key={currentSlide.id}
                src={currentSlide.image}
                srcSet={`${currentSlide.image} 480w, ${currentSlide.image.replace('.webp', '-2x.webp')} 900w`}
                sizes="(min-width: 1280px) 520px, (min-width: 768px) 42vw, calc(100vw - 24px)"
                alt=""
                width={900}
                height={600}
                className={`w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 ${hasAdvanced ? 'animate-smooth-fade' : ''}`}
                loading="eager"
                fetchPriority={activeSlide === 0 && !hasAdvanced ? 'high' : 'auto'}
              />
              {/* Soft subtle gradient overlay */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/25" />
            </div>

            <button
              type="button"
              aria-label={lang === 'ta' ? currentSlide.actionTa : currentSlide.actionEn}
              className="absolute inset-0 z-20 rounded-[inherit] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-yellow-300"
              onClick={() => {
                if (currentSlide.targetPage === 'monthly-list') {
                  dispatch({ type: 'SET_PAGE', page: 'monthly-list' });
                  return;
                }
                browse(currentSlide.targetCat ?? 'all', currentSlide.targetSort ?? 'popularity');
              }}
            />

            {/* Content Top with smooth fade */}
            <div className="relative z-20 pointer-events-none">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-2">
                <div className="inline-flex items-center gap-1.5 bg-yellow-400 text-brand-forest text-[11px] sm:text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-2xs whitespace-nowrap">
                  <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current shrink-0" />
                  <span>{lang === 'ta' ? currentSlide.tagTa : currentSlide.tagEn}</span>
                </div>

                <div className="pointer-events-auto relative z-30 flex items-center gap-0.5 rounded-full border border-white/10 bg-black/45 px-1 text-white backdrop-blur-xs">
                  {heroSlides.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={lang === 'ta' ? `படம் ${idx + 1}` : `Slide ${idx + 1}`}
                      aria-current={idx === activeSlide ? 'true' : undefined}
                      onClick={() => selectSlide(idx)}
                      className="grid h-6 min-w-6 place-items-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-300"
                    >
                      <span className={`h-1.5 rounded-full transition-all ${idx === activeSlide ? 'w-5 bg-yellow-300' : 'w-1.5 bg-white/50'}`} />
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label={lang === 'ta' ? (playing ? 'படங்களை நிறுத்து' : 'படங்களை இயக்கு') : (playing ? 'Pause slides' : 'Play slides')}
                    onClick={() => setPlaying(!playing)}
                    className="grid h-6 w-6 place-items-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-300"
                  >
                    {playing ? <Pause aria-hidden="true" size={12} /> : <Play aria-hidden="true" size={12} />}
                  </button>
                </div>
              </div>

              <div key={currentSlide.id} className={hasAdvanced ? 'animate-fade-in' : undefined}>
                <h2 className="text-base xs:text-lg sm:text-2xl md:text-3xl font-black text-white leading-tight mb-1.5 break-words drop-shadow-xs">
                  {lang === 'ta' ? currentSlide.titleTa : currentSlide.titleEn}
                </h2>
                <p className="text-xs xs:text-[13px] sm:text-sm md:text-base text-emerald-100 font-medium leading-relaxed break-words drop-shadow-xs">
                  {lang === 'ta' ? currentSlide.subTa : currentSlide.subEn}
                </p>
              </div>
            </div>

            {/* Content Bottom: Price Pill + Action Trigger */}
            <div key={`bottom-${activeSlide}`} className={`relative z-10 mt-3 sm:mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/20 pt-2 ${hasAdvanced ? 'animate-fade-in' : ''}`}>
              <div className="flex items-baseline gap-1.5 sm:gap-2.5 bg-black/55 backdrop-blur-md px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-xl border border-white/20 shrink-0">
                <span className="text-sm xs:text-base sm:text-xl font-black text-yellow-300">{currentSlide.price}</span>
                <span className="text-[10px] sm:text-xs font-black text-emerald-300 bg-emerald-950/80 px-2 py-0.5 rounded">
                  {lang === 'ta' ? currentSlide.saveTa : currentSlide.saveEn}
                </span>
              </div>
              <span className="bg-white text-brand-forest font-black text-xs sm:text-sm px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl shadow-xs group-hover:bg-yellow-300 transition-colors flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                <span>{lang === 'ta' ? currentSlide.actionTa : currentSlide.actionEn}</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </span>
            </div>
          </div>

          {/* Right 4 Bento Grid Cards (Spans 7 cols on desktop, 2x2 grid on mobile) */}
          <div className="md:col-span-7 min-w-0 grid grid-cols-2 gap-2.5 sm:gap-4">
            {bentoCards.map((card) => (
              <article
                key={card.id}
                className="min-w-0 relative rounded-2xl overflow-hidden bg-white p-3 sm:p-4 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all cursor-pointer border border-slate-200/80 hover:border-apple group min-h-[195px] sm:min-h-[215px] select-none"
              >
                <button
                  type="button"
                  aria-label={lang === 'ta' ? card.titleTa : card.titleEn}
                  onClick={() => browse(card.id)}
                  className="absolute inset-0 z-10 rounded-[inherit] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-forest"
                />
                {/* Card Top: Badge & Full Title visible on multiple lines */}
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-1.5 mb-1.5">
                    <span className="text-[10px] sm:text-[11px] font-black text-emerald-900 bg-emerald-100/90 px-2 sm:px-2.5 py-0.5 rounded-full inline-block">
                      {lang === 'ta' ? card.badgeTa : card.badgeEn}
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-bold text-apple group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5 shrink-0 whitespace-nowrap">
                      <span>{lang === 'ta' ? 'பார்க்க' : 'Shop'}</span>
                      <ArrowRight className="w-3 h-3 shrink-0" />
                    </span>
                  </div>
                  <h3 className="font-extrabold text-[13px] sm:text-base text-slate-900 leading-snug break-words">
                    {lang === 'ta' ? card.titleTa : card.titleEn}
                  </h3>
                </div>

                {/* Card Center: Prominent, High-Resolution Studio Image Showcase */}
                <div className="w-full h-20 sm:h-24 my-1.5 rounded-xl overflow-hidden bg-brand-cream border border-slate-100/80 shadow-2xs flex items-center justify-center relative group-hover:bg-brand-mint transition-colors">
                  <img
                    src={card.image}
                    srcSet={`${card.image} 300w, ${card.image.replace('.webp', '-2x.webp')} 600w`}
                    sizes="(min-width: 1280px) 330px, (min-width: 768px) 29vw, calc(50vw - 30px)"
                    alt=""
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                  />
                </div>

                {/* Card Bottom: Subtext fully visible */}
                <div className="flex items-center justify-between text-[11px] text-slate-600 font-semibold pt-0.5 leading-tight">
                  <span>{lang === 'ta' ? card.subTa : card.subEn}</span>
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* Wide Action Strip Below Bento Grid: 1-Tap Reorder (Full text visible) */}
        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_PAGE', page: 'order-again' })}
          className="mt-2.5 w-full text-left sm:mt-4 bg-brand-mint hover:bg-[#E6F5DE] border border-apple/30 rounded-2xl p-3 sm:p-3.5 flex items-center justify-between gap-2.5 shadow-2xs transition-all cursor-pointer select-none group"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-apple text-white flex items-center justify-center shrink-0 shadow-2xs">
              <Zap className="w-4 h-4 text-yellow-300 fill-current" />
            </span>
            <span className="text-xs sm:text-sm text-slate-800 font-semibold leading-snug">
              <strong className="font-extrabold text-brand-forest">
                {lang === 'ta'
                  ? 'கடந்த மாத மளிகையை 1 தட்டலில் மீண்டும் ஆர்டர் செய்'
                  : "Reorder Last Month's Groceries in 1 Tap"}
              </strong>
              <span className="hidden sm:inline text-slate-500">
                {' '}
                — {lang === 'ta' ? '20 நிமிடம் மிச்சப்படுத்துங்கள்' : 'Save 20 minutes today'}
              </span>
            </span>
          </span>
          <span className="w-8 h-8 rounded-full bg-white border border-apple/30 flex items-center justify-center text-apple font-bold group-hover:bg-apple group-hover:text-white transition-all shrink-0">
            <ArrowRight className="w-4 h-4" />
          </span>
        </button>
      </div>
    </section>
  );
}
