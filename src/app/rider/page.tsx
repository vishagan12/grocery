'use client';

import { useVisibleRefresh } from '@/hooks/useVisibleRefresh';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { parseRiderSession, signOutStaff } from '@/lib/staffSession';
import { supabase } from '@/lib/supabase';
import {
  Bike,
  Package,
  Clock,
  LogOut,
  Wifi,
  WifiOff,
  Bell,
  RefreshCw,
  Wallet,
  Calendar,
  User,
} from 'lucide-react';
import { RiderAuthView, RiderSession } from '@/components/rider/RiderAuthView';
import { RiderHomeView, RiderOrder } from '@/components/rider/RiderHomeView';
import { RiderOrdersListView } from '@/components/rider/RiderOrdersListView';
import { RiderOrderDetailView } from '@/components/rider/RiderOrderDetailView';
import { RiderEarningsView } from '@/components/rider/RiderEarningsView';
import { RiderHistoryView } from '@/components/rider/RiderHistoryView';
import { RiderNotificationsView } from '@/components/rider/RiderNotificationsView';
import { RiderProfileView } from '@/components/rider/RiderProfileView';
import { RiderBottomNav, RiderNavItem } from '@/components/rider/ui/RiderPrimitives';

export default function RiderPage() {
  const [lang, setLang] = useState<'en' | 'ta'>('en');
  const [session, setSession] = useState<RiderSession | null>(null);
  const [currentTab, setCurrentTab] = useState<
    'home' | 'orders' | 'earnings' | 'history' | 'notifications' | 'profile' | 'detail'
  >('home');
  const [activeOrder, setActiveOrder] = useState<RiderOrder | null>(null);
  const [selectedDetailOrder, setSelectedDetailOrder] = useState<RiderOrder | null>(null);
  const [orders, setOrders] = useState<RiderOrder[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [hasLegacyUpdates, setHasLegacyUpdates] = useState(false);

  const riderReadSequence = useRef(0);
  const detailRequest = useRef(0);
  const detailId = useRef<string | null>(null);
  const [locking, setLocking] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [detailError, setDetailError] = useState(false);

  const clearOrders = useCallback(() => {
    detailRequest.current++;
    detailId.current = null;
    setOrders([]);
    setActiveOrder(null);
    setSelectedDetailOrder(null);
  }, []);

  const fetchDetail = useCallback(async (query: string) => {
    const request = ++detailRequest.current;
    setDetailError(false);
    try {
      const res = await fetch('/api/rider?' + query, { signal: AbortSignal.timeout(8000) });
      const order = res.ok ? (await res.json()).order : null;
      if (request !== detailRequest.current) return;
      if (!order) throw new Error('Order unavailable');
      detailId.current = order.id;
      setSelectedDetailOrder(order);
    } catch {
      if (request !== detailRequest.current) return;
      setSelectedDetailOrder(null);
      setDetailError(true);
    }
  }, []);

  const openDetail = (id: string) => {
    detailId.current = id;
    setSelectedDetailOrder(null);
    setCurrentTab('detail');
    void fetchDetail(new URLSearchParams({ id }).toString());
  };
  const closeDetail = () => {
    detailRequest.current++;
    detailId.current = null;
    setSelectedDetailOrder(null);
    setCurrentTab('home');
  };

  // 1. Fetch Orders Scoped to Rider
  const fetchOrders = useCallback(async () => {
    if (!session) return;
    const request = ++riderReadSequence.current;
    setIsSyncing(true);

    try {
      const res = await fetch('/api/rider', { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const data = await res.json();
        if (request !== riderReadSequence.current) return;
        const fetched: RiderOrder[] = data.orders || [];
        setOrders(fetched);

        // Find active in-transit order assigned to this rider
        const ongoing = fetched.find((o) => o.status === 2);
        setActiveOrder(ongoing || null);

        if (detailId.current) await fetchDetail(new URLSearchParams({ id: detailId.current }).toString());
      } else if (request === riderReadSequence.current) {
        clearOrders();
        setDetailError(true);
        if (res.status === 401 || res.status === 403) {
          try { sessionStorage.removeItem('sas_rider_session'); } catch {}
          setSession(null);
        }
      }
    } catch {
      if (request === riderReadSequence.current && detailId.current) {
        detailRequest.current++;
        setSelectedDetailOrder(null);
        setDetailError(true);
      }
    } finally {
      if (request === riderReadSequence.current) setIsSyncing(false);
    }
  }, [session, clearOrders, fetchDetail]);
  useVisibleRefresh(fetchOrders, Boolean(session) && isOnline);

  // 3. Session Initialization & Network listener
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const setup = window.setTimeout(() => {
        setIsOnline(navigator.onLine);
        try {
          setHasLegacyUpdates(localStorage.getItem('sas_rider_pending_mutations') !== null);
        } catch {}
      }, 0);
      const controller = new AbortController();
      fetch('/api/rider?profile=1', { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) })
        .then(async (response) => {
          const profile = response.ok ? parseRiderSession((await response.json()).rider) : null;
          if (controller.signal.aborted) return;
          if (profile) {
            let stored: RiderSession | null = null;
            try { stored = parseRiderSession(JSON.parse(sessionStorage.getItem('sas_rider_session') ?? 'null')); } catch {}
            setSession(stored?.id === profile.id ? {
              ...profile, shiftStatus: stored.shiftStatus, loginTime: stored.loginTime,
            } : profile);
          } else {
            setSession(null);
            try { sessionStorage.removeItem('sas_rider_session'); } catch {}
          }
        })
        .catch(() => {})
        .finally(() => { if (!controller.signal.aborted) setCheckingSession(false); });

      const handleOnline = () => setIsOnline(true);
      const handleOffline = () => {
        setIsOnline(false);
        detailRequest.current++;
        setSelectedDetailOrder(null);
        setDetailError(true);
      };

      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      return () => {
        controller.abort();
        window.clearTimeout(setup);
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }
  }, []);

  // Periodic and on-mount sync
  useEffect(() => {
    if (!session || !isOnline) return;
    const timer = window.setTimeout(fetchOrders, 0);
    return () => window.clearTimeout(timer);
  }, [session, fetchOrders, isOnline]);

  // Realtime Supabase Subscription
  useEffect(() => {
    if (!session) return;

    const channel = supabase
      .channel('rider_portal_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => {
          fetchOrders();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session, fetchOrders]);

  // 4. Quick Bag Lookup
  const handleLookupCode = (code: string) => {
    detailId.current = null;
    setSelectedDetailOrder(null);
    setCurrentTab('detail');
    void fetchDetail(new URLSearchParams({ code }).toString());
  };

  // 5. Shift Availability Toggle
  const handleToggleShiftStatus = () => {
    if (!session) return;
    const nextStatus = session.shiftStatus === 'active' ? 'on_break' : 'active';
    const updated: RiderSession = { ...session, shiftStatus: nextStatus };
    setSession(updated);
    try {
      sessionStorage.setItem('sas_rider_session', JSON.stringify(updated));
    } catch {}
  };

  const submittingStatus = React.useRef(false);
  const submitStatus = async (
    orderId: string,
    status: 2 | 3,
    paymentCollectedMethod?: 'cash' | 'upi',
  ): Promise<boolean> => {
    if (!session || submittingStatus.current) return false;
    if (!navigator.onLine) return false;

    submittingStatus.current = true;
    try {
      const response = await fetch('/api/rider', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, status, paymentCollectedMethod }),
      });
      if (!response.ok) return false;
      await fetchOrders();
      return true;
    } catch {
      return false;
    } finally {
      submittingStatus.current = false;
    }
  };

  const handleStartRide = (orderId: string) => submitStatus(orderId, 2);
  const handleMarkDelivered = (orderId: string, cashCollected: boolean) =>
    submitStatus(orderId, 3, cashCollected && selectedDetailOrder?.paymentMethod === 'cod' ? 'cash' : undefined);

  // 8. Logout
  const handleLogout = async () => {
    riderReadSequence.current++;
    setSession(null);
    clearOrders();
    try { sessionStorage.removeItem('sas_rider_session'); } catch {}
    setLocking(true);
    setSignOutError(false);
    if (await signOutStaff()) window.location.replace('/rider/login');
    else setSignOutError(true);
  };

  if (locking) return (
    <main className="p-6" role="status">
      {signOutError ? (
        <>Sign-out could not be confirmed. <button className="underline" onClick={handleLogout}>Retry sign-out</button></>
      ) : 'Signing out…'}
    </main>
  );
  if (checkingSession) return <main className="p-6" role="status">Checking session…</main>;

  // If unauthenticated, show Rider Login
  if (!session) {
    return (
      <RiderAuthView
        onLoginSuccess={(newSession) => {
          setSession(newSession);
          setCurrentTab('home');
        }}
        lang={lang}
        onToggleLang={() => setLang(lang === 'en' ? 'ta' : 'en')}
      />
    );
  }

  // Navigation Items for Bottom Bar
  const navItems: RiderNavItem[] = [
    {
      id: 'home',
      label: lang === 'ta' ? 'முகப்பு' : 'Active HUD',
      icon: <Bike className="w-5 h-5" />,
      badge: activeOrder ? 1 : undefined,
    },
    {
      id: 'orders',
      label: lang === 'ta' ? 'ஆர்டர்கள்' : 'Orders',
      icon: <Package className="w-5 h-5" />,
      badge: orders.filter((o) => o.status === 0 || o.status === 1).length,
    },
    {
      id: 'earnings',
      label: lang === 'ta' ? 'வருமானம்' : 'Earnings',
      icon: <Wallet className="w-5 h-5" />,
    },
    {
      id: 'history',
      label: lang === 'ta' ? 'வரலாறு' : 'History',
      icon: <Calendar className="w-5 h-5" />,
    },
    {
      id: 'profile',
      label: lang === 'ta' ? 'சுயவிவரம்' : 'Profile',
      icon: <User className="w-5 h-5" />,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAF7] text-[#0F172A] flex flex-col font-sans antialiased max-w-md mx-auto relative">
      {/* Top Mobile Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] px-4 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setCurrentTab('home')}
            className="w-9 h-9 rounded-xl bg-[#143B0D] flex items-center justify-center text-white"
            aria-label="Home"
          >
            <Bike className="w-5 h-5 text-[#76CA3E]" />
          </button>
          <div>
            <h1 className="text-xs font-black tracking-tight leading-none text-[#0F172A]">
              Sri Amman Dispatch
            </h1>
            <span className="text-[10px] font-mono text-[#047857] font-bold">
              {session.name.split(' ')[0]} • #{session.id.slice(-2)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Notifications Trigger */}
          <button
            onClick={() => setCurrentTab('notifications')}
            className={`min-h-[36px] min-w-[36px] rounded-lg border flex items-center justify-center relative transition-colors ${
              currentTab === 'notifications'
                ? 'bg-[#143B0D] text-white border-[#143B0D]'
                : 'bg-[#F8FAF7] border-[#E2E8F0] text-[#0F172A] hover:bg-[#F1F9EC]'
            }`}
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            <span className="w-2 h-2 rounded-full bg-[#FE932C] absolute top-1.5 right-1.5" />
          </button>

          {/* Online status indicator */}
          <span
            className={`w-2.5 h-2.5 rounded-full mx-1 ${
              isOnline ? 'bg-[#76CA3E]' : 'bg-[#BA1A1A] animate-pulse'
            }`}
            title={isOnline ? 'Online' : 'Offline'}
          />

          {/* Language Switcher */}
          <button
            onClick={() => setLang(lang === 'en' ? 'ta' : 'en')}
            className="min-h-[36px] px-2 rounded-lg bg-[#F8FAF7] border border-[#E2E8F0] text-[11px] font-mono font-bold text-[#0F172A] hover:bg-[#F1F9EC]"
          >
            {lang === 'en' ? 'தமிழ்' : 'EN'}
          </button>

          {/* Logout */}
          <button
            onClick={handleLogout}
            className="min-h-[36px] min-w-[36px] rounded-lg bg-[#F8FAF7] border border-[#E2E8F0] text-[#475569] hover:text-[#BA1A1A] flex items-center justify-center"
            title="End shift & log out"
            aria-label="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Realtime / Offline Notification Banner */}
      {hasLegacyUpdates && (
        <div
          role="status"
          aria-live="polite"
          className="bg-[#047857] text-white text-xs font-bold px-4 py-2 text-center"
        >
          {lang === 'ta' ? 'முந்தைய ஆஃப்லைன் டெலிவரி நிலைகளைச் சரிபார்க்கவும்.' : 'Review the delivery status of any earlier offline updates.'}
        </div>
      )}

      {/* Main Screen Views */}
      <main className="p-4 flex-1">
        {currentTab === 'detail' && selectedDetailOrder ? (
          <RiderOrderDetailView
            order={selectedDetailOrder}
            onBack={closeDetail}
            onStartRide={handleStartRide}
            onMarkDelivered={handleMarkDelivered}
            onResetToNext={() => {
              closeDetail();
              fetchOrders();
            }}
            isOnline={isOnline}
            lang={lang}
          />
        ) : currentTab === 'detail' ? (
          <div role="status">
            <p>{detailError ? 'Order details are unavailable.' : 'Loading order details…'}</p>
            <button className="underline" onClick={closeDetail}>Back to assignments</button>
          </div>
        ) : currentTab === 'orders' ? (
          <RiderOrdersListView
            orders={orders}
            onSelectOrder={(ord) => openDetail(ord.id)}
            onRefresh={fetchOrders}
            isSyncing={isSyncing}
            lang={lang}
          />
        ) : currentTab === 'earnings' ? (
          <RiderEarningsView
            lang={lang}
          />
        ) : currentTab === 'history' ? (
          <RiderHistoryView
            session={session}
            orders={orders}
            onSelectOrder={(ord) => openDetail(ord.id)}
            lang={lang}
          />
        ) : currentTab === 'notifications' ? (
          <RiderNotificationsView
            lang={lang}
            onNavigateTab={(tab) => setCurrentTab(tab as any)}
          />
        ) : currentTab === 'profile' ? (
          <RiderProfileView
            session={session}
            onLogout={handleLogout}
            onToggleShiftStatus={handleToggleShiftStatus}
            lang={lang}
            onToggleLang={() => setLang(lang === 'en' ? 'ta' : 'en')}
          />
        ) : (
          <RiderHomeView
            session={session}
            activeOrder={activeOrder}
            readyOrders={orders.filter((o) => o.status === 0 || o.status === 1)}
            isOnline={isOnline}
            isSyncing={isSyncing}
            onRefresh={fetchOrders}
            onSelectOrder={(ord) => openDetail(ord.id)}
            onLookupCode={handleLookupCode}
            onToggleShiftStatus={handleToggleShiftStatus}
            lang={lang}
          />
        )}
      </main>

      {/* Rider Bottom Navigation Dock (Hidden in Order Detail to leave room for Sticky Action Bar) */}
      {currentTab !== 'detail' && (
        <RiderBottomNav
          items={navItems}
          activeId={currentTab}
          onChange={(id) => setCurrentTab(id as any)}
        />
      )}
    </div>
  );
}
