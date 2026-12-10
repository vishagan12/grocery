'use client';

import { variantSelection } from '@/lib/cartVariant';

import dynamic from 'next/dynamic';

import React, { useState, useRef, useEffect } from 'react';
import { useStore } from '@/context/StoreContext';
import { t } from '@/data/translations';
import { categories } from '@/data/products';
import { useCatalogSearch } from '@/hooks/useCatalogSearch';
import { useDialog } from '@/hooks/useDialog';
import {
  Search,
  Clock,
  User,
  ChevronDown,
  Languages,
  Store,
  ShoppingBag,
  Package,
  Leaf,
  Milk,
  Droplets,
  Cookie,
  Sparkles,
  X,
  Plus,
  MapPin,
  Heart,
  RotateCcw,
} from 'lucide-react';

const LoginModal = dynamic(() => import('@/components/LoginModal'), { ssr: false });

export default function Header() {
  const { state, dispatch, showToast } = useStore();
  const lang = state.lang;
  const [searchFocused, setSearchFocused] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const queryTrimmed = state.searchQuery.trim().slice(0, 60);
  const search = useCatalogSearch(queryTrimmed, searchFocused);
  const suggestions = search.products?.slice(0, 8) ?? [];
  const isSearching = search.pending;
  const [selection, setSelection] = useState({ query: '', index: -1 });
  const activeIndex = searchFocused && selection.query === queryTrimmed ? selection.index : -1;
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = localStorage.getItem('sas_recent_searches');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) setRecentSearches(parsed.filter((term): term is string => typeof term === 'string').slice(0, 5));
        }
      } catch {
        // safe fallback in private/incognito mode
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const saveRecentSearch = (term: string) => {
    const trimmed = term.trim();
    if (!trimmed || trimmed.length < 2) return;
    try {
      const updated = [trimmed, ...recentSearches.filter((s) => s.toLowerCase() !== trimmed.toLowerCase())].slice(0, 5);
      setRecentSearches(updated);
      localStorage.setItem('sas_recent_searches', JSON.stringify(updated));
    } catch {
      // safe fallback in private/incognito mode
    }
  };

  const clearRecentSearches = () => {
    try {
      localStorage.removeItem('sas_recent_searches');
      setRecentSearches([]);
    } catch {}
  };

  const popupOpen = searchFocused && (queryTrimmed.length >= 2 || recentSearches.length > 0);

  useEffect(() => {
    function handleScroll() {
      if (typeof window !== 'undefined') {
        setIsScrolled(window.scrollY > 40);
      }
    }
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Quick horizontal category tabs for Row 3 with Lucide stroke icons
  const quickTabs = [
    { id: 'all', labelEn: 'All', labelTa: 'அனைத்தும்', Icon: ShoppingBag },
    { id: 'rice-grains', labelEn: 'Provisions', labelTa: 'மளிகை', Icon: Package },
    { id: 'vegetables-fruits', labelEn: 'Vegetables', labelTa: 'காய்கறி', Icon: Leaf },
    { id: 'dairy-eggs', labelEn: 'Dairy & Milk', labelTa: 'பால்', Icon: Milk },
    { id: 'oils-ghee', labelEn: 'Oils & Ghee', labelTa: 'எண்ணெய்', Icon: Droplets },
    { id: 'snacks-biscuits', labelEn: 'Snacks', labelTa: 'சிற்றுண்டி', Icon: Cookie },
    { id: 'household-pooja', labelEn: 'Pooja Needs', labelTa: 'பூஜை', Icon: Sparkles },
  ];

  return (
    <>
      {/* Top Bar: Brand Store Icon, Location, Language Toggle & Profile */}
      <div className="bg-apple text-brand-forest relative z-40 border-b border-brand-forest/10">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-2">
          <div className="flex items-center justify-between gap-2.5">
            {/* Left: Store Logo Badge + Clean Aligned Location Pill */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              {/* Home Logo Button - Supermarket Store Icon Badge */}
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: 'SET_PAGE', page: 'home' });
                  dispatch({ type: 'SET_CATEGORY', category: 'all' });
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="tap-target w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-brand-forest text-apple flex items-center justify-center shadow-md border-2 border-brand-forest/30 hover:scale-105 active:scale-95 transition-all shrink-0 group"
                title={lang === 'ta' ? 'ஸ்ரீ அம்மன் சூப்பர்மார்க்கெட் முகப்பு' : 'Sri Amman Supermarket'}
                aria-label={lang === 'ta' ? 'ஸ்ரீ அம்மன் சூப்பர்மார்க்கெட் முகப்பு' : 'Sri Amman Supermarket home'}
              >
                <Store aria-hidden="true" className="w-5 h-5 text-apple group-hover:scale-110 relative z-10 transition-transform drop-shadow-2xs stroke-[2.2]" />
              </button>

              {/* Subtle vertical divider */}
              <div className="h-6 w-px bg-brand-forest/20 shrink-0" />

              {/* Clean, perfectly aligned location pill with MapPin */}
              <button
                type="button"
                onClick={() => dispatch({ type: 'SET_LOCATION_MODAL', open: true })}
                aria-haspopup="dialog"
                className="flex items-center gap-2 min-h-[40px] bg-brand-forest/15 hover:bg-brand-forest/25 border border-brand-forest/20 px-2.5 py-1 rounded-xl text-left group min-w-0 transition-all active:scale-95"
                title={lang === 'ta' ? 'டெலிவரி இடத்தை மாற்றவும்' : 'Change delivery location'}
              >
                <MapPin aria-hidden="true" className="w-3.5 h-3.5 text-brand-forest shrink-0" />
                <span className="sr-only">{lang === 'ta' ? 'டெலிவரி இடம்:' : 'Delivery location:'}</span>
                <div className="flex flex-col leading-none min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="font-extrabold text-brand-forest text-[11px] sm:text-xs uppercase tracking-wide break-words max-w-[150px] xs:max-w-[220px] sm:max-w-[320px]">
                      {state.location.area || 'Madurai'}
                    </span>
                    <ChevronDown aria-hidden="true" className="w-2.5 h-2.5 text-brand-forest/80 group-hover:translate-y-0.5 transition-transform shrink-0" />
                  </div>
                  <span className="text-brand-forest font-extrabold text-[9px] sm:text-[10px] whitespace-nowrap mt-0.5">
                    {state.location.deliveryMins} {lang === 'ta' ? 'நிமிடம்' : 'mins'}
                  </span>
                </div>
              </button>
            </div>

            {/* Right: Language Toggle & Profile Button */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Language Pill Switcher */}
              <button
                type="button"
                onClick={() => dispatch({ type: 'SET_LANG', lang: lang === 'en' ? 'ta' : 'en' })}
                className="tap-target flex items-center gap-1.5 bg-brand-forest/15 hover:bg-brand-forest/25 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full border border-brand-forest/25 text-[11px] sm:text-xs font-black text-brand-forest shadow-2xs transition-all active:scale-95"
                title={lang === 'en' ? 'Switch to Tamil' : 'Switch to English'}
              >
                <Languages aria-hidden="true" className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-brand-forest shrink-0" />
                <span className="font-extrabold" lang={lang === 'en' ? 'ta' : 'en'}>
                  {lang === 'en' ? 'தமிழ்' : 'English'}
                </span>
              </button>

              {/* User Profile / Login Icon Button */}
              <button
                type="button"
                onClick={() => {
                  if (state.isLoggedIn) {
                    dispatch({ type: 'SET_PAGE', page: 'profile' });
                  } else {
                    setLoginOpen(true);
                  }
                }}
                aria-haspopup={state.isLoggedIn ? undefined : 'dialog'}
                className="tap-target w-9 h-9 rounded-full bg-brand-forest/15 hover:bg-brand-forest/25 border border-brand-forest/25 flex items-center justify-center text-brand-forest transition-all shadow-2xs active:scale-95"
                aria-label={
                  state.isLoggedIn
                    ? lang === 'ta' ? 'என் கணக்கு' : 'My account'
                    : lang === 'ta' ? 'உள்நுழைக' : 'Log in'
                }
                title={lang === 'ta' ? 'கணக்கு' : 'Account'}
              >
                <User aria-hidden="true" className="w-4 h-4 text-brand-forest" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky search & categories header */}
      <header
        className={`sticky top-0 z-50 text-brand-forest transition-[background-color,border-color,box-shadow] duration-300 ${
          isScrolled
            ? 'bg-apple/95 backdrop-blur-xl shadow-xl border-b border-brand-forest/15'
            : 'bg-apple shadow-md border-b border-brand-forest/10'
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-2 pb-1.5">
          {/* Row 2: Search Bar + Wishlist Heart Button Layout (Equal symmetric spacing on both sides) */}
          <div
            ref={searchRef}
            className="relative z-30 mb-2 w-full"
            onBlur={(e) => {
              if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) {
                setSearchFocused(false);
              }
            }}
          >
            <div className="flex items-center gap-2 sm:gap-3 w-full">
              {/* Floating Pill Search Bar */}
              <div
                className={`flex-1 min-w-0 flex items-center bg-white rounded-2xl shadow-md h-11 sm:h-12 px-3 sm:px-4 border-2 transition-all ${
                  searchFocused
                    ? 'border-yellow-400 ring-2 ring-yellow-400/30'
                    : 'border-transparent'
                }`}
              >
                {/* Green Magnifying Glass Icon */}
                <Search aria-hidden="true" className="w-4 h-4 sm:w-5 sm:h-5 text-apple shrink-0 mr-2 sm:mr-2.5" />

                <input
                  type="search"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={popupOpen && suggestions.length > 0}
                  aria-haspopup="grid"
                  aria-controls={popupOpen && suggestions.length > 0 ? "search-results-grid" : undefined}
                  aria-activedescendant={popupOpen && activeIndex >= 0 && suggestions[activeIndex] ? `search-item-${suggestions[activeIndex].id}` : undefined}
                  aria-label={lang === 'ta' ? 'பொருட்களைத் தேடுங்கள்' : 'Search products'}
                  autoComplete="off"
                  enterKeyHint="search"
                  maxLength={60}
                  placeholder={lang === 'ta' ? 'தேடுங்கள்' : 'Search'}
                  value={state.searchQuery}
                  onChange={(e) => {
                    setSelection({ query: '', index: -1 });
                    setSearchFocused(true);
                    dispatch({ type: 'SET_SEARCH', query: e.target.value });
                  }}
                  onFocus={() => setSearchFocused(true)}
                  onClick={() => setSearchFocused(true)}
                  onBlur={(event) => { if (!searchRef.current?.contains(event.relatedTarget)) setSearchFocused(false); }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setSearchFocused(true);
                      if (suggestions.length > 0) {
                        setSelection({ query: queryTrimmed, index: (activeIndex + 1) % suggestions.length });
                      }
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      if (suggestions.length > 0) {
                        setSelection({ query: queryTrimmed, index: activeIndex > 0 ? activeIndex - 1 : suggestions.length - 1 });
                      }
                    } else if (e.key === 'Enter') {
                      if (activeIndex >= 0 && suggestions[activeIndex]) {
                        e.preventDefault();
                        const p = suggestions[activeIndex];
                        dispatch({ type: 'SET_PRODUCT_DETAIL', id: p.id });
                        dispatch({ type: 'SET_PAGE', page: 'product-detail' });
                        setSearchFocused(false);
                      } else {
                        if (queryTrimmed) saveRecentSearch(queryTrimmed);
                        setSearchFocused(false);
                        dispatch({ type: 'SET_PAGE', page: 'products' });
                      }
                    } else if (e.key === 'Escape' && popupOpen) {
                      e.preventDefault();
                      setSearchFocused(false);
                      setSelection({ query: '', index: -1 });
                    }
                  }}
                  className="flex-1 bg-transparent text-xs sm:text-base outline-none focus-visible:outline-none text-slate-900 placeholder-slate-500 font-medium min-w-0 [&::-webkit-search-cancel-button]:hidden"
                />

                {state.searchQuery && (
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'SET_SEARCH', query: '' })}
                    className="tap-target p-1 text-slate-500 hover:text-slate-700 mr-1 rounded-md"
                    aria-label={lang === 'ta' ? 'தேடலை அழி' : 'Clear search'}
                  >
                    <X aria-hidden="true" className="w-4 h-4" />
                  </button>
                )}

                {/* Right: Subtle vertical divider + Quick 1-Click Order Again Badge */}
                <div className="h-5 sm:h-6 w-px bg-slate-200 mx-1 sm:mx-1.5 shrink-0" />
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'SET_PAGE', page: 'order-again' })}
                  className="tap-target flex items-center gap-1 sm:gap-1.5 bg-brand-mint hover:bg-[#E2F3D9] text-brand-forest px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl text-[10px] sm:text-xs font-black transition-all shrink-0 border border-apple/30"
                >
                  <RotateCcw aria-hidden="true" className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-brand-highlight shrink-0" />
                  <span className="whitespace-nowrap">
                    {lang === 'ta' ? 'மீண்டும்' : 'Reorder'}
                  </span>
                </button>
              </div>

              {/* Wishlist Heart Button - Equal symmetric spacing on both sides */}
              <button
                type="button"
                onClick={() => dispatch({ type: 'SET_PAGE', page: 'wishlist' })}
                className="relative h-11 w-11 sm:h-12 sm:w-12 rounded-2xl bg-white hover:bg-slate-50 border-2 border-slate-100 flex items-center justify-center transition-all shadow-md active:scale-95 shrink-0 group"
                aria-label={
                  lang === 'ta'
                    ? `விருப்பப் பட்டியல் (${state.wishlist.length})`
                    : `Wishlist (${state.wishlist.length} items)`
                }
                aria-current={state.currentPage === 'wishlist' ? 'page' : undefined}
                title={lang === 'ta' ? 'விருப்பப் பட்டியல்' : 'Wishlist'}
              >
                <Heart
                  aria-hidden="true"
                  className={`w-4 h-4 sm:w-5 sm:h-5 transition-transform group-hover:scale-110 duration-200 ${
                    state.wishlist.length > 0
                      ? 'fill-rose-500 text-rose-500'
                      : 'text-slate-600 group-hover:text-rose-500'
                  }`}
                />
                {state.wishlist.length > 0 && (
                  <span aria-hidden="true" className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white text-[10px] font-black min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center border-2 border-white shadow-xs animate-scale-in">
                    {state.wishlist.length}
                  </span>
                )}
              </button>
            </div>

            {/* Search Autocomplete Dropdown */}
            {popupOpen && (
              <div
                id="search-suggestions-dropdown"
                className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-slate-100 z-50 overflow-hidden animate-fade-in text-slate-900"
              >
                {/* 1. Loading Skeleton */}
                {isSearching && (
                  <div className="p-3 space-y-2" role="status" aria-label={lang === 'ta' ? 'தேடுகிறது' : 'Searching products'}>
                    {[1, 2, 3].map((n) => (
                      <div key={n} className="flex items-center gap-3 p-2 animate-pulse">
                        <div className="w-10 h-10 rounded-xl bg-slate-200 shrink-0" />
                        <div className="flex-1 space-y-1.5">
                          <div className="h-4 bg-slate-200 rounded w-2/3" />
                          <div className="h-3 bg-slate-100 rounded w-1/3" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* 2. Empty State */}
                {!isSearching && queryTrimmed.length >= 2 && suggestions.length === 0 && (
                  <div className="p-6 text-center text-slate-600" role="status">
                    <p className="text-sm font-bold text-slate-800">
                      {search.failed ? (lang === 'ta' ? 'தேடல் தற்காலிகமாக கிடைக்கவில்லை' : 'Search temporarily unavailable') : (lang === 'ta' ? 'பொருட்கள் எதுவும் கிடைக்கவில்லை' : 'No products found')}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">
                      {!search.failed && (lang === 'ta'
                        ? `"${queryTrimmed}" என்பதற்கு பொருந்தும் பொருட்கள் இல்லை.`
                        : `No matches found for "${queryTrimmed}". Try checking spelling.`)}
                    </p>
                  </div>
                )}

                                {/* Recent Searches */}
                {!isSearching && queryTrimmed.length < 2 && recentSearches.length > 0 && (
                  <div className="p-3">
                    <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-100">
                      <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {lang === 'ta' ? 'சமீபத்திய தேடல்கள்' : 'Recent Searches'}
                      </span>
                      <button
                        type="button"
                        onClick={clearRecentSearches}
                        className="text-[11px] font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {lang === 'ta' ? 'அழி' : 'Clear'}
                      </button>
                    </div>
                    <div className="pt-1.5 flex flex-wrap gap-1.5">
                      {recentSearches.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => {
                            dispatch({ type: 'SET_SEARCH', query: term });
                            dispatch({ type: 'SET_PAGE', page: 'products' });
                            setSearchFocused(false);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1.5 transition-colors border border-slate-200/60"
                        >
                          <Clock className="w-3 h-3 text-slate-400" />
                          <span>{term}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {/* 3. Suggestions List */}
                {!isSearching && suggestions.length > 0 && (
                  <ul
                    id="search-results-grid"
                    role="grid"
                    aria-label={lang === 'ta' ? 'தேடல் பரிந்துரைகள்' : 'Search suggestions'}
                    className="max-h-[340px] overflow-y-auto"
                  >
                    {suggestions.map((p, idx) => {
                      const cat = categories.find((c) => c.id === p.category);
                      const firstVariant = p.variants?.[0] || { price: 0, label: '1 pack' };
                      const name = lang === 'ta' ? p.nameTa : p.nameEn;
                      const isSelected = activeIndex === idx;

                      return (
                        <li
                          key={p.id}
                          id={`search-item-${p.id}`}
                          role="row"
                          aria-selected={isSelected}
                          className={`flex items-center gap-3 px-4 py-3 transition-colors border-b border-slate-100 last:border-0 ${
                            isSelected ? 'bg-brand-cream/80 ring-1 ring-inset ring-apple/50' : 'hover:bg-brand-cream'
                          }`}
                        >
                          <div role="gridcell" className="flex-1 min-w-0">
                          <button
                            type="button"
                            className="flex w-full flex-1 min-w-0 items-center gap-3 text-left rounded-lg"
                            onClick={() => {
                              if (queryTrimmed) saveRecentSearch(queryTrimmed);
                              dispatch({ type: 'SET_PRODUCT_DETAIL', id: p.id });
                              dispatch({ type: 'SET_PAGE', page: 'product-detail' });
                              setSearchFocused(false);
                            }}
                          >
                            <span className="w-10 h-10 rounded-xl overflow-hidden bg-slate-50 border border-slate-200 shrink-0 flex items-center justify-center p-1">
                              <img
                                src={p.image || cat?.image}
                                alt=""
                                width={40}
                                height={40}
                                className="w-full h-full object-contain"
                                loading="lazy"
                                decoding="async"
                              />
                            </span>
                            <span className="flex-1 min-w-0">
                              <span className="block font-bold text-sm text-slate-900 leading-snug break-words">
                                {name}
                              </span>
                              <span className="block text-xs text-slate-600 font-medium">
                                ₹{firstVariant.price} — {firstVariant.label}
                              </span>
                            </span>
                          </button>
                          </div>
                          <div role="gridcell">
                          <button
                            type="button"
                            disabled={!p.inStock || state.catalogStatus !== 'available'}
                            onClick={() => {
                              dispatch({ type: 'ADD_TO_CART', productId: p.id, ...variantSelection(0, p.variants[0]) });
                              showToast(t('addedToCart', lang));
                            }}
                            aria-label={lang === 'ta' ? `${name} கூடையில் சேர்` : `Add ${name} to cart`}
                            className="min-h-[44px] bg-apple hover:bg-apple-hover text-brand-forest px-3 py-1.5 rounded-xl text-xs font-black transition-all whitespace-nowrap shadow-xs flex items-center gap-1 active:scale-95"
                          >
                            <Plus aria-hidden="true" className="w-3.5 h-3.5" />
                            <span>{lang === 'ta' ? 'சேர்' : 'ADD'}</span>
                          </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Row 3: Blinkit-Style Horizontal Icon Category Strip with Lucide Icons (Seamless Edge-to-Edge) */}
          <nav
            aria-label={lang === 'ta' ? 'பிரிவுகள்' : 'Categories'}
            className="flex items-center gap-2 overflow-x-auto overflow-y-hidden no-scrollbar py-1 text-brand-forest -mx-3 sm:-mx-6 px-3 sm:px-6 touch-pan-x select-none"
          >
            {quickTabs.map((tab) => {
              const TabIcon = tab.Icon;
              const isActive =
                tab.id === 'all'
                  ? state.currentPage === 'home' || (state.currentPage === 'products' && state.activeCategory === 'all')
                  : state.activeCategory === tab.id && state.currentPage === 'products';

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id === 'all') {
                      dispatch({ type: 'SET_SEARCH', query: '' });
                      dispatch({ type: 'SET_PAGE', page: 'products' });
                      dispatch({ type: 'SET_CATEGORY', category: 'all' });
                    } else {
                      dispatch({ type: 'SET_CATEGORY', category: tab.id });
                      dispatch({ type: 'SET_PAGE', page: 'products' });
                    }
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all shrink-0 relative ${
                    isActive
                      ? 'bg-brand-forest text-white shadow-md font-black'
                      : 'bg-brand-forest/10 hover:bg-brand-forest/20 text-brand-forest font-bold'
                  }`}
                >
                  <TabIcon aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'ta' ? tab.labelTa : tab.labelEn}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Login Modal */}
      {loginOpen && <LoginModal onClose={() => setLoginOpen(false)} />}
    </>
  );
}
