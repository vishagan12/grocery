'use client';

import React from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MobileBottomNav from '@/components/MobileBottomNav';
import Toast from '@/components/Toast';
import dynamic from 'next/dynamic';
import { useStore } from '@/context/StoreContext';

const CartDrawer = dynamic(() => import('@/components/CartDrawer'), { ssr: false });
const LocationModal = dynamic(() => import('@/components/LocationModal'), { ssr: false });

let registeringWorker = false;

export default function AppShell({ children, flushFooter = false }: { children: React.ReactNode; flushFooter?: boolean }) {
  const { state } = useStore();
  React.useEffect(() => {
    if (!('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return;
    const register = () => {
      if (registeringWorker) return;
      registeringWorker = true;
      void navigator.serviceWorker.register('/sw.js').catch(() => {
        registeringWorker = false;
        console.warn('Service worker registration failed');
      });
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
    return () => window.removeEventListener('load', register);
  }, []);

  return (
    <div className="min-h-screen min-h-dvh flex flex-col bg-brand-cream text-slate-900 w-full relative">
      <a href="#main-content" className="skip-link">
        {state.lang === 'ta' ? 'முக்கிய உள்ளடக்கத்திற்குச் செல்ல' : 'Skip to main content'}
      </a>
      <Header />
      <main id="main-content" tabIndex={-1} className={`flex-1 w-full focus:outline-none ${flushFooter ? '' : 'pb-28 sm:pb-16'}`}>
        {children}
      </main>
      <Footer />
      {state.cartOpen && <CartDrawer />}
      <MobileBottomNav />
      <Toast />
      {state.locationModalOpen && <LocationModal />}
    </div>
  );
}
