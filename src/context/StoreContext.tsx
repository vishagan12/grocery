'use client';

import { useVisibleRefresh } from '@/hooks/useVisibleRefresh';
import { resolveVariant, sameVariant, variantSelection, type VariantSelection } from '@/lib/cartVariant';

import React, { createContext, useContext, useReducer, useEffect, useState, useCallback, useRef, useLayoutEffect } from 'react';
import { legacyGuestReceipts, readBrowserPreferences } from '@/lib/browserPreferences';
import type { Tables } from '@/lib/database.types';
import { type Category, type Product } from '@/data/products';
import { useRouter } from 'next/navigation';
import { Lang } from '@/data/translations';
import { supabase } from '@/lib/supabase';
import { DEFAULT_SHOP_COORDS, SHOP_MAPS_URL } from '@/lib/geofence';
import { FREE_DELIVERY_THRESHOLD, STANDARD_DELIVERY_FEE, getCouponDiscount } from '@/lib/brand';

export type CartItem = VariantSelection & {
  productId: string;
  unitPrice?: number;
  quantity: number;
};

export type Order = {
  id: string;
  orderSecret?: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  paymentMethod: string;
  address: string;
  phone: string;
  status: number; // 0-4 milestone
  timestamp: number;
  isForSomeoneElse?: boolean;
  recipientName?: string;
  recipientPhone?: string;
};

export type UserLocation = {
  area: string;
  city: string;
  pincode: string;
  landmark: string;
  distanceKm: number;
  deliveryMins: number;
  lat?: number;
  lng?: number;
};

export interface SavedAddress {
  id: string;
  tag: 'Home' | 'Work' | 'Other';
  customLabel?: string; // Used when tag === 'Other' (e.g., "Mom's House", "Shop")
  houseNo: string;      // Door / Flat No. / Building Name
  street: string;       // Street / Road Name
  area: string;         // Locality / Area
  landmark?: string;
  city: string;         // 'Madurai'
  pincode: string;      // 6-digit pincode
  lat: number;
  lng: number;
  distanceKm: number;
  isDefault: boolean;
  isForSomeoneElse?: boolean;
  recipientName?: string;
  recipientPhone?: string;
}

function mapSavedAddress(row: Tables<'addresses'>): SavedAddress {
  return {
    id: String(row.id),
    tag: row.tag === 'Work' || row.tag === 'Other' ? row.tag : 'Home',
    customLabel: row.custom_label ?? undefined,
    houseNo: row.house_no || '',
    street: row.street || '',
    area: row.area || '',
    landmark: row.landmark ?? undefined,
    city: row.city || 'Madurai',
    pincode: row.pincode || '',
    lat: Number(row.lat) || 0,
    lng: Number(row.lng) || 0,
    distanceKm: Number(row.distance_km) || 0,
    isDefault: Boolean(row.is_default),
    isForSomeoneElse: Boolean(row.is_for_someone_else),
    recipientName: row.recipient_name ?? undefined,
    recipientPhone: row.recipient_phone ?? undefined,
  };
}

function addressValues(address: SavedAddress) {
  return {
    tag: address.tag,
    custom_label: address.customLabel ?? null,
    house_no: address.houseNo,
    street: address.street,
    area: address.area,
    landmark: address.landmark ?? null,
    city: address.city || 'Madurai',
    pincode: address.pincode,
    lat: address.lat,
    lng: address.lng,
    distance_km: address.distanceKm,
    is_default: address.isDefault,
    is_for_someone_else: Boolean(address.isForSomeoneElse),
    recipient_name: address.recipientName ?? null,
    recipient_phone: address.recipientPhone ?? null,
  };
}

type StoreState = {
  lang: Lang;
  catalog: Product[];
  categories: Category[];
  catalogStatus: 'loading' | 'available' | 'closed' | 'unavailable';
  cart: CartItem[];
  wishlist: string[]; // product IDs in wishlist
  orders: Order[];
  cartOpen: boolean;
  searchQuery: string;
  activeCategory: string;
  currentPage: string;
  userId: string | null;
  loginPhone: string;
  userName: string;
  userDob: string;
  isLoggedIn: boolean;
  toastMessage: string;
  productDetailId: string | null;
  sortBy: string;
  location: UserLocation;
  locationModalOpen: boolean;
  appliedCoupon: string | null;
  couponDiscount: number;
  savedAddresses: SavedAddress[];
  selectedAddressId: string | null;
  shopCoords: { lat: number; lng: number; shopUrl: string };
};

type StoreAction =
  | { type: 'SET_LANG'; lang: Lang }
  | ({ type: 'ADD_TO_CART'; productId: string; quantity?: number } & VariantSelection)
  | ({ type: 'REMOVE_FROM_CART'; productId: string } & VariantSelection)
  | ({ type: 'UPDATE_QUANTITY'; productId: string; quantity: number } & VariantSelection)
  | { type: 'CLEAR_CART' }
  | { type: 'APPLY_COUPON'; code: string; discount: number }
  | { type: 'REMOVE_COUPON' }
  | { type: 'SET_CART_OPEN'; open: boolean }
  | { type: 'TOGGLE_WISHLIST'; productId: string }
  | { type: 'CLEAR_WISHLIST' }
  | { type: 'SET_SEARCH'; query: string }
  | { type: 'SET_CATEGORY'; category: string }
  | { type: 'SYNC_CATALOG_FILTERS'; query: string; category: string }
  | { type: 'SYNC_PAGE'; page: string }
  | { type: 'SET_PAGE'; page: string }
  | { type: 'SET_LOGIN'; userId: string; phone: string; name?: string; dob?: string; loggedIn: boolean }
  | { type: 'LOGOUT' | 'SESSION_MISSING' }
  | { type: 'SHOW_TOAST'; message: string }
  | { type: 'HIDE_TOAST' }
  | { type: 'SET_PRODUCT_DETAIL'; id: string | null }
  | { type: 'ADD_ORDER'; order: Order; purchased?: CartItem[]; userId: string | null }
  | { type: 'LOAD_ORDER_HISTORY'; orders: Order[]; userId: string }
  | { type: 'ADVANCE_ORDER'; orderId: string }
  | { type: 'SET_SORT'; sort: string }
  | { type: 'SET_LOCATION'; location: UserLocation }
  | { type: 'SET_LOCATION_MODAL'; open: boolean }
  | { type: 'SET_CATALOG'; products?: Product[]; categories?: Category[]; status: StoreState['catalogStatus'] }
  | { type: 'UPDATE_ORDER_STATUS_LIVE'; orderId: string; status: number }
  | { type: 'SET_ADDRESSES'; addresses: SavedAddress[]; selectedId?: string | null }
  | { type: 'ADD_ADDRESS'; address: SavedAddress }
  | { type: 'UPDATE_ADDRESS'; address: SavedAddress }
  | { type: 'SELECT_ADDRESS'; id: string }
  | { type: 'DELETE_ADDRESS'; id: string }
  | { type: 'SET_SHOP_COORDS'; coords: { lat: number; lng: number; shopUrl: string } }
  | { type: 'LOAD_STATE'; state: Partial<StoreState> };

const defaultLocation: UserLocation = {
  area: '',
  city: 'Madurai',
  pincode: '',
  landmark: '',
  distanceKm: 0,
  deliveryMins: 20,
};

const initialState: StoreState = {
  lang: 'en',
  catalog: [],
  categories: [],
  catalogStatus: 'loading',
  cart: [],
  wishlist: [],
  orders: [],
  cartOpen: false,
  searchQuery: '',
  activeCategory: 'all',
  currentPage: 'home',
  userId: null,
  loginPhone: '',
  userName: '',
  userDob: '',
  isLoggedIn: false,
  toastMessage: '',
  productDetailId: null,
  sortBy: 'popularity',
  location: defaultLocation,
  locationModalOpen: false,
  appliedCoupon: null,
  couponDiscount: 0,
  savedAddresses: [],
  selectedAddressId: null,
  shopCoords: { ...DEFAULT_SHOP_COORDS, shopUrl: SHOP_MAPS_URL },
};

function reducer(state: StoreState, action: StoreAction): StoreState {
  switch (action.type) {
    case 'SET_LANG':
      return { ...state, lang: action.lang };

    case 'ADD_TO_CART': {
      const product = state.catalog.find((entry) => entry.id === action.productId);
      const selected = action.variantId || action.variantLabel
        ? action : variantSelection(action.variantIndex, product?.variants[action.variantIndex]);
      const variant = product && resolveVariant(product.variants, selected);
      if (state.catalogStatus !== 'available' || !product?.inStock || !variant) return state;
      const canonical = variantSelection(product.variants.indexOf(variant), variant);
      const existing = state.cart.find((item) => item.productId === action.productId && sameVariant(item, canonical));
      const quantity = action.quantity ?? 1;
      return {
        ...state,
        cart: existing
          ? state.cart.map((item) => item === existing ? { ...item, quantity: item.quantity + quantity } : item)
          : [...state.cart, { productId: action.productId, quantity, ...canonical }],
      };
    }

    case 'REMOVE_FROM_CART':
    case 'UPDATE_QUANTITY': {
      const quantity = action.type === 'REMOVE_FROM_CART' ? 0 : action.quantity;
      return {
        ...state,
        cart: state.cart.flatMap((item) => {
          if (item.productId !== action.productId || !sameVariant(item, action)) return [item];
          return quantity > 0 ? [{ ...item, quantity }] : [];
        }),
      };
    }

    case 'CLEAR_CART':
      return { ...state, cart: [], appliedCoupon: null, couponDiscount: 0 };

    case 'APPLY_COUPON':
      return { ...state, appliedCoupon: action.code, couponDiscount: action.discount };

    case 'REMOVE_COUPON':
      return { ...state, appliedCoupon: null, couponDiscount: 0 };

    case 'SET_CART_OPEN':
      return { ...state, cartOpen: action.open };

    case 'TOGGLE_WISHLIST': {
      const exists = state.wishlist.includes(action.productId);
      return {
        ...state,
        wishlist: exists
          ? state.wishlist.filter((id) => id !== action.productId)
          : [...state.wishlist, action.productId],
      };
    }

    case 'CLEAR_WISHLIST':
      return { ...state, wishlist: [] };

    case 'SET_SEARCH':
      return { ...state, searchQuery: action.query };

    case 'SET_CATEGORY':
      return { ...state, activeCategory: action.category };

    case 'SYNC_CATALOG_FILTERS':
      return { ...state, activeCategory: action.category, searchQuery: action.query };

    case 'SYNC_PAGE':
    case 'SET_PAGE':
      return { ...state, currentPage: action.page, productDetailId: action.page === 'home' ? null : state.productDetailId };

    case 'SET_LOGIN': {
      const sameAccount = state.userId === action.userId;
      return {
        ...state,
        ...(sameAccount ? {} : { orders: [], savedAddresses: [], selectedAddressId: null, location: defaultLocation }),
        userId: action.userId,
        loginPhone: action.phone,
        userName: action.name ?? (sameAccount ? state.userName : ''),
        userDob: action.dob ?? (sameAccount ? state.userDob : ''),
        isLoggedIn: action.loggedIn,
      };
    }

    case 'SESSION_MISSING':
      if (!state.userId) return state;
      // A guest keeps the receipt for the current visit.
      // Fall through for a previously signed-in user.
    case 'LOGOUT':
      return {
        ...state,
        userId: null,
        isLoggedIn: false,
        loginPhone: '',
        userName: '',
        userDob: '',
        orders: [],
        savedAddresses: [],
        selectedAddressId: null,
        location: defaultLocation,
      };

    case 'SHOW_TOAST':
      return { ...state, toastMessage: action.message };

    case 'HIDE_TOAST':
      return { ...state, toastMessage: '' };

    case 'SET_PRODUCT_DETAIL':
      return { ...state, productDetailId: action.id };

    case 'ADD_ORDER': {
      if (action.userId !== state.userId) return state;
      const cart = state.cart.flatMap((entry) => {
        const placed = (action.purchased ?? action.order.items).find((item) =>
          item.productId === entry.productId && sameVariant(item, entry));
        const quantity = entry.quantity - (placed?.quantity ?? 0);
        return quantity > 0 ? [{ ...entry, quantity }] : [];
      });
      return { ...state, orders: [action.order, ...state.orders.filter((order) => order.id !== action.order.id)], cart, appliedCoupon: null, couponDiscount: 0 };
    }

    case 'LOAD_ORDER_HISTORY': {
      if (action.userId !== state.userId) return state;
      const recentOrders = new Map(action.orders.map((order) => [order.id, order]));
      for (const order of state.orders) {
        if (!recentOrders.has(order.id)) recentOrders.set(order.id, order);
      }
      return { ...state, orders: Array.from(recentOrders.values()).sort((a, b) => b.timestamp - a.timestamp) };
    }

    case 'ADVANCE_ORDER':
      return {
        ...state,
        orders: state.orders.map((o) =>
          o.id === action.orderId ? { ...o, status: Math.min(o.status + 1, 4) } : o
        ),
      };

    case 'SET_CATALOG':
      return { ...state, catalog: action.products ?? state.catalog, categories: action.categories ?? state.categories, catalogStatus: action.status };

    case 'UPDATE_ORDER_STATUS_LIVE':
      return {
        ...state,
        orders: state.orders.map((o) =>
          o.id === action.orderId ? { ...o, status: action.status } : o
        ),
      };

    case 'SET_SORT':
      return { ...state, sortBy: action.sort };

    case 'SET_LOCATION':
      return { ...state, location: action.location, locationModalOpen: false };

    case 'SET_LOCATION_MODAL':
      return { ...state, locationModalOpen: action.open };

    case 'SET_ADDRESSES': {
      const selectedId =
        action.selectedId !== undefined
          ? action.selectedId
          : action.addresses.find((a) => a.isDefault && a.distanceKm <= 3.0)?.id ||
            action.addresses.find((a) => a.distanceKm <= 3.0)?.id ||
            action.addresses[0]?.id ||
            null;
      return {
        ...state,
        savedAddresses: action.addresses,
        selectedAddressId: selectedId,
      };
    }

    case 'ADD_ADDRESS': {
      const updated = [action.address, ...state.savedAddresses.filter((a) => a.id !== action.address.id)];
      if (action.address.isDefault) {
        updated.forEach((a) => {
          if (a.id !== action.address.id) a.isDefault = false;
        });
      }
      return {
        ...state,
        savedAddresses: updated,
        selectedAddressId: action.address.id,
      };
    }

    case 'UPDATE_ADDRESS': {
      const updated = state.savedAddresses.map((a) => (a.id === action.address.id ? action.address : a));
      if (action.address.isDefault) {
        updated.forEach((a) => {
          if (a.id !== action.address.id) a.isDefault = false;
        });
      }
      return {
        ...state,
        savedAddresses: updated,
      };
    }

    case 'SELECT_ADDRESS': {
      const chosen = state.savedAddresses.find((a) => a.id === action.id);
      return {
        ...state,
        selectedAddressId: action.id,
        location: chosen
          ? {
              area: chosen.area || chosen.street,
              city: chosen.city || 'Madurai',
              pincode: chosen.pincode,
              landmark: chosen.landmark || '',
              distanceKm: chosen.distanceKm,
              deliveryMins: Math.min(30, Math.max(15, Math.round(chosen.distanceKm * 7))),
              lat: chosen.lat,
              lng: chosen.lng,
            }
          : state.location,
      };
    }

    case 'DELETE_ADDRESS': {
      const remaining = state.savedAddresses.filter((a) => a.id !== action.id);
      const newSelected = state.selectedAddressId === action.id ? remaining[0]?.id || null : state.selectedAddressId;
      return {
        ...state,
        savedAddresses: remaining,
        selectedAddressId: newSelected,
      };
    }

    case 'SET_SHOP_COORDS':
      return { ...state, shopCoords: action.coords };

    case 'LOAD_STATE':
      return { ...state, ...action.state };

    default:
      return state;
  }
}

type StoreContextType = {
  state: StoreState;
  dispatch: React.Dispatch<StoreAction>;
  getProduct: (id: string) => Product | undefined;
  getCartItemCount: () => number;
  getCartSubtotal: () => number;
  getCartMrpTotal: () => number;
  getCartDiscount: () => number;
  getDeliveryFee: () => number;
  getCartTotal: () => number;
  getItemQuantity: (productId: string, variantIndex: number, variant?: Product['variants'][number]) => number;
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (productId: string) => void;
  showToast: (msg: string) => void;
  saveAddress: (addr: Omit<SavedAddress, 'id'>) => Promise<SavedAddress>;
  updateAddress: (addr: SavedAddress) => Promise<SavedAddress>;
  deleteAddress: (id: string) => Promise<void>;
  selectAddress: (id: string) => void;
};

const StoreContext = createContext<StoreContextType | null>(null);

function catalogUrl({ query, category }: { query: string; category: string }) {
  const search = new URLSearchParams();
  if (query.trim()) search.set('q', query.trim().slice(0, 60));
  if (category !== 'all') search.set('category', category);
  return search.size ? '/products?' + search : '/products';
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const router = useRouter();
  const selectedProduct = React.useRef<string | null>(null);
  const catalogFilters = React.useRef({ query: '', category: 'all' });
  const navigateOrDispatch = useCallback((action: StoreAction) => {
    if (action.type === 'SET_PRODUCT_DETAIL') selectedProduct.current = action.id;
    if (action.type === 'SYNC_CATALOG_FILTERS') {
      catalogFilters.current = { query: action.query, category: action.category };
    }
    if (action.type === 'SET_SEARCH' || action.type === 'SET_CATEGORY') {
      const filters = catalogFilters.current;
      if (action.type === 'SET_SEARCH') filters.query = action.query;
      else filters.category = action.category;
      if (window.location.pathname === '/products') {
        const url = catalogUrl(filters);
        if (url !== window.location.pathname + window.location.search) {
          if (action.type === 'SET_CATEGORY') window.history.pushState(null, '', url);
          else window.history.replaceState(null, '', url);
        }
      }
    }
    if (action.type === 'SET_PAGE') {
      const path = action.page === 'product-detail' && selectedProduct.current
        ? '/products/' + encodeURIComponent(selectedProduct.current)
        : action.page === 'home' ? '/' : action.page === 'products' ? catalogUrl(catalogFilters.current) : '/' + action.page;
      const current = action.page === 'products'
        ? window.location.pathname + window.location.search
        : window.location.pathname;
      if (current !== path) router.push(path);
    }
    dispatch(action);
  }, [router]);
  const [mounted, setMounted] = useState(false);

  // Load shop coordinates from dynamic resolver
  useEffect(() => {
    fetch('/api/resolve-shop')
      .then((r) => r.json())
      .then((data) => {
        if (data && typeof data.lat === 'number' && typeof data.lng === 'number') {
          dispatch({
            type: 'SET_SHOP_COORDS',
            coords: {
              lat: data.lat,
              lng: data.lng,
              shopUrl: data.shopUrl || SHOP_MAPS_URL,
            },
          });
        }
      })
      .catch(() => {});
  }, []);

  const preferencesReady = useRef(false);

  // Initial local state restoration
  useEffect(() => {
    const restorePreferences = window.setTimeout(() => {
      setMounted(true);
      try {
        const saved = localStorage.getItem('sriAmmanStore');
        if (saved) {
          for (const receipt of legacyGuestReceipts(saved)) {
            localStorage.setItem('sas_guest_tracking:' + receipt.id.toUpperCase().replace(/^#/, ''), JSON.stringify(receipt));
          }
          dispatch({ type: 'LOAD_STATE', state: readBrowserPreferences(saved) });
        }
        preferencesReady.current = true;
      } catch {}
    }, 0);

    let disposed = false;
    let generation = 0;
    const refreshUser = async () => {
      const request = ++generation;
      const { data: { user } } = await supabase.auth.getUser();
      if (disposed || request !== generation) return;
      if (!user) {
        dispatch({ type: 'SESSION_MISSING' });
        return;
      }
      const phone = user.phone?.replace(/^\+?91(\d{10})$/, '+91-$1') || '';
      dispatch({
        type: 'SET_LOGIN',
        userId: user.id,
        phone,
        name: user.user_metadata?.full_name || 'Customer',
        dob: user.user_metadata?.dob || '',
        loggedIn: true,
      });
    };
    const sync = () => { void refreshUser().catch(() => {}); };
    sync();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        generation++;
        dispatch({ type: 'LOGOUT' });
      }
    });
    window.addEventListener('focus', sync);
    return () => {
      disposed = true;
      window.clearTimeout(restorePreferences);
      subscription.unsubscribe();
      window.removeEventListener('focus', sync);
    };
  }, []);

  const currentUserId = useRef(state.userId);
  useLayoutEffect(() => { currentUserId.current = state.userId; }, [state.userId]);

  useEffect(() => {
    if (!state.userId) return;
    let current = true;
    void (async () => {
      const { data, error } = await supabase.from('addresses').select('*').eq('user_id', state.userId);
      if (!current || currentUserId.current !== state.userId || error || !data) return;
      const canonical = data.map(mapSavedAddress);
      dispatch({ type: 'SET_ADDRESSES', addresses: canonical });
      try {
        const phone = state.loginPhone;
        if (!phone) return;
        const key = 'sas_addresses_' + phone;
        const legacy = JSON.parse(localStorage.getItem(key) ?? 'null');
        if (Array.isArray(legacy) && legacy.every((entry) => entry && canonical.some((address) =>
          address.houseNo === entry.houseNo && address.street === entry.street &&
          address.area === entry.area && address.pincode === entry.pincode && address.tag === entry.tag &&
          address.lat === entry.lat && address.lng === entry.lng &&
          (address.landmark ?? '') === (entry.landmark ?? '') &&
          (address.customLabel ?? '') === (entry.customLabel ?? '') &&
          (address.recipientName ?? '') === (entry.recipientName ?? '') &&
          (address.recipientPhone ?? '') === (entry.recipientPhone ?? '')))) localStorage.removeItem(key);
      } catch {}
    })();
    return () => { current = false; };
  }, [state.userId, state.loginPhone]);

  useEffect(() => {
    const userId = state.userId;
    if (!userId) return;
    const controller = new AbortController();
    type HistoryRow = Pick<Tables<'orders'>,
      'id' | 'subtotal' | 'discount' | 'delivery_fee' | 'total' | 'payment_method' | 'address' | 'phone' |
      'status' | 'created_at' | 'is_for_someone_else' | 'recipient_name' | 'recipient_phone'
    > & {
      order_items: Pick<Tables<'order_items'>, 'product_id' | 'variant_label' | 'quantity' | 'price'>[];
    };
    void (async () => {
      const { data, error } = await supabase.from('orders')
        .select('id,subtotal,discount,delivery_fee,total,payment_method,address,phone,status,created_at,is_for_someone_else,recipient_name,recipient_phone,order_items(product_id,variant_label,quantity,price)')
        .eq('user_id', userId).order('created_at', { ascending: false }).limit(30).abortSignal(controller.signal);
      if (error || !data || controller.signal.aborted) return;
      const orders = data.map((row: HistoryRow): Order => ({
        id: row.id,
        items: (row.order_items ?? []).flatMap((item) => item.product_id ? [{
          productId: item.product_id, quantity: item.quantity, variantIndex: -1,
          variantLabel: item.variant_label ?? undefined, unitPrice: item.price,
        }] : []),
        subtotal: row.subtotal,
        discount: row.discount ?? 0,
        deliveryFee: row.delivery_fee ?? 0,
        total: row.total,
        paymentMethod: row.payment_method,
        address: row.address,
        phone: row.phone,
        status: row.status ?? 0,
        timestamp: Date.parse(row.created_at),
        isForSomeoneElse: row.is_for_someone_else ?? false,
        recipientName: row.recipient_name ?? undefined,
        recipientPhone: row.recipient_phone ?? undefined,
      }));
      dispatch({ type: 'LOAD_ORDER_HISTORY', userId, orders });
    })();
    return () => controller.abort();
  }, [state.userId]);

  // Persist store state to localStorage
  useEffect(() => {
    if (!mounted || !preferencesReady.current) return;
    try {
      localStorage.setItem(
        'sriAmmanStore',
        JSON.stringify({
          cart: state.cart,
          wishlist: state.wishlist,
          lang: state.lang,
        })
      );
    } catch (e) {
      // ignore
    }
  }, [state.cart, state.wishlist, state.lang, mounted]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = state.lang;
      document.documentElement.setAttribute('data-lang', state.lang);
    }
  }, [state.lang]);

  const catalogRead = useRef<AbortController | null>(null);
  const refreshCatalog = useCallback(async () => {
    catalogRead.current?.abort();
    const controller = new AbortController();
    catalogRead.current = controller;
    try {
      const response = await fetch('/api/catalog', { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) });
      if (!response.ok) throw new Error('Catalog unavailable');
      const { catalog, categories, acceptingOrders } = await response.json();
      if (!Array.isArray(catalog) || !Array.isArray(categories) || typeof acceptingOrders !== 'boolean') throw new Error('Invalid catalog');
      if (!controller.signal.aborted) {
        dispatch({ type: 'SET_CATALOG', products: catalog, categories, status: acceptingOrders ? 'available' : 'closed' });
      }
    } catch {
      if (!controller.signal.aborted) dispatch({ type: 'SET_CATALOG', status: 'unavailable' });
    }
  }, [dispatch]);
  useVisibleRefresh(refreshCatalog);
  useEffect(() => {
    void refreshCatalog();
    return () => catalogRead.current?.abort();
  }, [refreshCatalog]);

  const getProduct = useCallback(
    (id: string) => state.catalog.find((p) => p.id === id),
    [state.catalog]
  );

  const getCartItemCount = useCallback(() => state.cart.reduce((sum, i) => sum + i.quantity, 0), [state.cart]);

  const getCartSubtotal = useCallback(() => {
    return state.cart.reduce((sum, item) => {
      const product = state.catalog.find((p) => p.id === item.productId);
      if (!product) return sum;
      const variant = resolveVariant(product.variants, item);
      if (!variant) return sum;
      return sum + variant.price * item.quantity;
    }, 0);
  }, [state.cart, state.catalog]);

  const getCartMrpTotal = useCallback(() => {
    return state.cart.reduce((sum, item) => {
      const product = state.catalog.find((p) => p.id === item.productId);
      if (!product) return sum;
      const variant = resolveVariant(product.variants, item);
      if (!variant) return sum;
      return sum + variant.mrp * item.quantity;
    }, 0);
  }, [state.cart, state.catalog]);

  const getCartDiscount = useCallback(() => getCartMrpTotal() - getCartSubtotal(), [getCartMrpTotal, getCartSubtotal]);

  const activeCouponDiscount = getCouponDiscount(state.appliedCoupon, getCartSubtotal());
  const getDeliveryFee = useCallback(() => {
    const eligibleSubtotal = getCartSubtotal() - activeCouponDiscount;
    return state.cart.length === 0 || eligibleSubtotal >= FREE_DELIVERY_THRESHOLD ? 0 : STANDARD_DELIVERY_FEE;
  }, [state.cart.length, getCartSubtotal, activeCouponDiscount]);

  const getCartTotal = useCallback(() => {
    if (state.cart.length === 0) return 0;
    const rawTotal = getCartSubtotal() + getDeliveryFee();
    return Math.max(0, rawTotal - activeCouponDiscount);
  }, [state.cart.length, getCartSubtotal, getDeliveryFee, activeCouponDiscount]);

  const getItemQuantity = useCallback(
    (productId: string, variantIndex: number, provided?: Product['variants'][number]) => {
      const variant = provided ?? state.catalog.find((product) => product.id === productId)?.variants[variantIndex];
      const selection = variantSelection(variantIndex, variant);
      const item = state.cart.find((i) => i.productId === productId && sameVariant(i, selection));
      return item ? item.quantity : 0;
    },
    [state.cart, state.catalog]
  );

  const showToast = useCallback(
    (msg: string) => {
      dispatch({ type: 'SHOW_TOAST', message: msg });
      setTimeout(() => dispatch({ type: 'HIDE_TOAST' }), 2500);
    },
    []
  );

  const isWishlisted = useCallback((productId: string) => state.wishlist.includes(productId), [state.wishlist]);

  const toggleWishlist = useCallback(
    (productId: string) => {
      const exists = state.wishlist.includes(productId);
      dispatch({ type: 'TOGGLE_WISHLIST', productId });
      const p = state.catalog.find((prod) => prod.id === productId);
      const name = p ? (state.lang === 'ta' ? p.nameTa : p.nameEn) : 'Item';
      if (exists) {
        showToast(state.lang === 'ta' ? `${name} விருப்பப்பட்டியலில் இருந்து நீக்கப்பட்டது` : `${name} removed from wishlist`);
      } else {
        showToast(state.lang === 'ta' ? `${name} விருப்பப்பட்டியலில் சேர்க்கப்பட்டது` : `${name} added to wishlist`);
      }
    },
    [state.wishlist, state.lang, showToast]
  );

  const saveAddress = useCallback(
    async (addr: Omit<SavedAddress, 'id'>): Promise<SavedAddress> => {
      const newAddr: SavedAddress = {
        id: `addr-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        ...addr,
      };

      if (state.userId) {
        const { data, error } = await supabase.from('addresses')
          .insert({ ...addressValues(newAddr), user_id: state.userId, phone: state.loginPhone || null })
          .select('id').single();
        if (error || !data || currentUserId.current !== state.userId) throw new Error('Could not save this address');
        newAddr.id = String(data.id);
      }
      dispatch({ type: 'ADD_ADDRESS', address: newAddr });

      // Update location immediately to this address
      dispatch({
        type: 'SET_LOCATION',
        location: {
          area: newAddr.area || newAddr.street,
          city: newAddr.city || 'Madurai',
          pincode: newAddr.pincode,
          landmark: newAddr.landmark || '',
          distanceKm: newAddr.distanceKm,
          deliveryMins: Math.min(30, Math.max(15, Math.round(newAddr.distanceKm * 7))),
          lat: newAddr.lat,
          lng: newAddr.lng,
        },
      });

      return newAddr;
    },
    [state.userId, state.loginPhone]
  );

  const updateAddress = useCallback(async (addr: SavedAddress): Promise<SavedAddress> => {
    if (state.userId) {
      const { data, error } = await supabase.from('addresses').update(addressValues(addr))
        .eq('user_id', state.userId).eq('id', addr.id).select('id').maybeSingle();
      if (error || !data || currentUserId.current !== state.userId) throw new Error('Could not update this address');
    }
    dispatch({ type: 'UPDATE_ADDRESS', address: addr });
    return addr;
  }, [state.userId]);

  const deleteAddress = useCallback(async (id: string): Promise<void> => {
    if (state.userId) {
      const { data, error } = await supabase.from('addresses').delete()
        .eq('user_id', state.userId).eq('id', id).select('id').maybeSingle();
      if (error || !data || currentUserId.current !== state.userId) throw new Error('Could not delete this address');
    }
    dispatch({ type: 'DELETE_ADDRESS', id });
  }, [state.userId]);

  const selectAddress = useCallback(
    (id: string) => {
      dispatch({ type: 'SELECT_ADDRESS', id });
    },
    []
  );

  return (
    <StoreContext.Provider
      value={{
        state,
        dispatch: navigateOrDispatch,
        getProduct,
        getCartItemCount,
        getCartSubtotal,
        getCartMrpTotal,
        getCartDiscount,
        getDeliveryFee,
        getCartTotal,
        getItemQuantity,
        isWishlisted,
        toggleWishlist,
        showToast,
        saveAddress,
        updateAddress,
        deleteAddress,
        selectAddress,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
