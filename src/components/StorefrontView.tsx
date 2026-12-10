'use client';

import React, { useEffect } from 'react';
import { useParams, usePathname } from 'next/navigation';
import { useStore } from '@/context/StoreContext';
import HeroSection from '@/components/HeroSection';
import CategoryGrid from '@/components/CategoryGrid';
import FeaturedProducts from '@/components/FeaturedProducts';
import PromoBanners from '@/components/PromoBanners';
import { CustomerReviews, WhyChooseUs } from '@/components/HomeExtras';
import dynamic from 'next/dynamic';

const PageSkeleton = () => (
  <div className="w-full max-w-7xl mx-auto px-4 py-8 animate-pulse space-y-4 min-h-[60vh]">
    <div className="h-8 bg-slate-200 rounded w-1/4" />
    <div className="h-64 bg-slate-100 rounded-2xl" />
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <div className="h-48 bg-slate-100 rounded-xl" />
      <div className="h-48 bg-slate-100 rounded-xl" />
      <div className="h-48 bg-slate-100 rounded-xl" />
      <div className="h-48 bg-slate-100 rounded-xl" />
    </div>
  </div>
);

const MonthlyListPage = dynamic(() => import('./MonthlyListPage'), { loading: () => <PageSkeleton /> });
const ProductsPage = dynamic(() => import('@/components/ProductsPage'), { loading: () => <PageSkeleton /> });
const OrderAgainPage = dynamic(() => import('@/components/OrderAgainPage'), { loading: () => <PageSkeleton /> });
const CheckoutPage = dynamic(() => import('@/components/CheckoutPage'), { loading: () => <PageSkeleton /> });
const OrdersPage = dynamic(() => import('@/components/OrdersPage'), { loading: () => <PageSkeleton /> });
const ProductDetailPage = dynamic(() => import('@/components/ProductDetailPage'), { loading: () => <PageSkeleton /> });
const ProfilePage = dynamic(() => import('@/components/ProfilePage'), { loading: () => <PageSkeleton /> });
const WishlistPage = dynamic(() => import('@/components/WishlistPage'), { loading: () => <PageSkeleton /> });
import AppShell from '@/components/AppShell';


export default function StorefrontView({ initialPage }: { initialPage?: string } = {}) {
  const { dispatch, state } = useStore();
  const params = useParams<{ id?: string }>();
  const pathname = usePathname();
  const productId = params?.id;
  const activePage = initialPage || 'home';
  useEffect(() => {
    if (activePage === 'product-detail' && productId) {
      dispatch({ type: 'SET_PRODUCT_DETAIL', id: productId });
    }
    dispatch({ type: 'SYNC_PAGE', page: activePage });
  }, [activePage, dispatch, productId]);

  useEffect(() => {
    if (activePage !== 'products') return;
    const syncFilters = () => {
      const search = new URLSearchParams(window.location.search);
      dispatch({
        type: 'SYNC_CATALOG_FILTERS',
        query: (search.get('q') ?? '').trim().slice(0, 60),
        category: search.get('category') || 'all',
      });
    };
    syncFilters();
    window.addEventListener('popstate', syncFilters);
    return () => window.removeEventListener('popstate', syncFilters);
  }, [activePage, dispatch, pathname]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activePage]);

  const renderPage = () => {
    switch (activePage) {
      case 'products':
        return <ProductsPage />;
      case 'monthly-list':
        return <MonthlyListPage />;
      case 'order-again':
        return <OrderAgainPage />;
      case 'checkout':
        return <CheckoutPage key={state.userId ?? 'guest'} />;
      case 'orders':
        return <OrdersPage key={state.userId ?? 'guest'} />;
      case 'product-detail':
        return <ProductDetailPage key={productId ?? state.productDetailId} />;
      case 'profile':
        return <ProfilePage />;
      case 'wishlist':
        return <WishlistPage />;
      default:
        return (
          <>
            <HeroSection />
            <CategoryGrid />
            <PromoBanners />
            <FeaturedProducts />
            <WhyChooseUs />
            <CustomerReviews />
          </>
        );
    }
  };

  const showCatalogStatus = ['home', 'products', 'product-detail', 'checkout'].includes(activePage);
  const catalogMessage = state.catalogStatus === 'loading' ? 'Loading store availability…'
    : state.catalogStatus === 'closed' ? 'The store is currently closed for online orders.'
    : state.catalogStatus === 'unavailable' ? 'Store availability could not be verified. Ordering is temporarily unavailable.'
    : state.catalog.length === 0 ? 'There are no products available online right now.' : null;
  return (
    <AppShell flushFooter={activePage === 'home'}>
      {showCatalogStatus && catalogMessage && (
        <p role="status" className="bg-brand-mint px-4 py-2 text-center text-sm text-brand-deep">{catalogMessage}</p>
      )}
      {renderPage()}
    </AppShell>
  );
}

