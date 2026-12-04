'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';

const noopSubscribe = () => () => {};

function subscribeAuthState(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener('codehost-auth-change', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('codehost-auth-change', callback);
  };
}

export function useHasAuthToken(): boolean {
  return useSyncExternalStore(
    subscribeAuthState,
    () => (typeof window !== 'undefined' ? Boolean(localStorage.getItem('token')) : false),
    () => false
  );
}

export function useClientPathname(fallback = '/requested-route'): string {
  const pathname = usePathname();
  return pathname || fallback;
}

export function useIsMounted(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
}

const SIDEBAR_STORAGE_KEY = 'codehost_sidebar_collapsed';

function subscribeSidebarState(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener('codehost-sidebar-change', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('codehost-sidebar-change', callback);
  };
}

export function setSidebarCollapsed(collapsed: boolean) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0');
    window.dispatchEvent(new Event('codehost-sidebar-change'));
  } catch {
    // ignore storage errors
  }
}

export function useSidebarCollapsed(): boolean {
  return useSyncExternalStore(
    subscribeSidebarState,
    () => (typeof window !== 'undefined' ? localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1' : false),
    () => false
  );
}

export type DashboardViewMode = 'list' | 'grid';

const DASHBOARD_VIEW_STORAGE_KEY = 'codehost_dashboard_view';

function subscribeDashboardView(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener('codehost-dashboard-view-change', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('codehost-dashboard-view-change', callback);
  };
}

export function setDashboardViewMode(mode: DashboardViewMode) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DASHBOARD_VIEW_STORAGE_KEY, mode);
    window.dispatchEvent(new Event('codehost-dashboard-view-change'));
  } catch {
    // ignore storage errors
  }
}

export function useDashboardViewMode(): DashboardViewMode {
  return useSyncExternalStore(
    subscribeDashboardView,
    () => (typeof window !== 'undefined' && localStorage.getItem(DASHBOARD_VIEW_STORAGE_KEY) === 'grid' ? 'grid' : 'list'),
    () => 'list'
  );
}

/**
 * Returns the current epoch timestamp in ms (null during SSR / first hydration pass)
 * and ticks every 60s so relative expiry countdowns stay pure during render.
 */
export function useMinuteClock(): number | null {
  const [nowMs, setNowMs] = useState<number | null>(null);
  useEffect(() => {
    const initTimer = setTimeout(() => setNowMs(Date.now()), 0);
    const interval = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, []);
  return nowMs;
}

export interface CachedPanelUser {
  id?: string;
  email: string;
  username: string;
  role: string;
  name?: string | null;
  avatarUrl?: string | null;
  provider?: string | null;
  tier?: string | null;
  serverLimit?: number;
  emailVerified?: boolean;
  createdAt?: string;
}

const USER_CACHE_KEY = 'codehost_user_cache';
const WALLET_CACHE_KEY = 'codehost_wallet_cache';
const USER_CACHE_EVENT = 'codehost-user-cache-change';
const WALLET_CACHE_EVENT = 'codehost-wallet-cache-change';

let lastUserRaw: string | null | undefined = undefined;
let lastUserParsed: CachedPanelUser | null = null;

function readCachedUserSnapshot(): CachedPanelUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(USER_CACHE_KEY);
    if (raw === lastUserRaw) return lastUserParsed;
    lastUserRaw = raw;
    if (!raw) {
      lastUserParsed = null;
      return null;
    }
    const parsed = JSON.parse(raw) as CachedPanelUser;
    lastUserParsed = parsed && typeof parsed === 'object' ? parsed : null;
    return lastUserParsed;
  } catch {
    lastUserRaw = null;
    lastUserParsed = null;
    return null;
  }
}

function subscribeUserCache(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(USER_CACHE_EVENT, callback);
  window.addEventListener('codehost-auth-change', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(USER_CACHE_EVENT, callback);
    window.removeEventListener('codehost-auth-change', callback);
  };
}

export function setCachedUser(user: CachedPanelUser | null) {
  if (typeof window === 'undefined') return;
  try {
    if (!user) {
      localStorage.removeItem(USER_CACHE_KEY);
      lastUserRaw = null;
      lastUserParsed = null;
    } else {
      const serialized = JSON.stringify(user);
      if (serialized === lastUserRaw) return;
      localStorage.setItem(USER_CACHE_KEY, serialized);
      lastUserRaw = serialized;
      lastUserParsed = user;
    }
    window.dispatchEvent(new Event(USER_CACHE_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function useCachedUser(): CachedPanelUser | null {
  return useSyncExternalStore(
    subscribeUserCache,
    readCachedUserSnapshot,
    () => null
  );
}

let lastWalletRaw: string | null | undefined = undefined;
let lastWalletBalance: number | null = null;

function readCachedWalletBalanceSnapshot(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(WALLET_CACHE_KEY);
    if (raw === lastWalletRaw) return lastWalletBalance;
    lastWalletRaw = raw;
    if (!raw) {
      lastWalletBalance = null;
      return null;
    }
    const parsed = JSON.parse(raw) as { balance?: unknown };
    lastWalletBalance = typeof parsed?.balance === 'number' ? parsed.balance : null;
    return lastWalletBalance;
  } catch {
    lastWalletRaw = null;
    lastWalletBalance = null;
    return null;
  }
}

function subscribeWalletCache(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(WALLET_CACHE_EVENT, callback);
  window.addEventListener('codehost-auth-change', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(WALLET_CACHE_EVENT, callback);
    window.removeEventListener('codehost-auth-change', callback);
  };
}

export function setCachedWalletBalance(balance: number | null) {
  if (typeof window === 'undefined') return;
  try {
    if (balance === null) {
      localStorage.removeItem(WALLET_CACHE_KEY);
      lastWalletRaw = null;
      lastWalletBalance = null;
    } else {
      let merged: Record<string, unknown> = { balance };
      const existingRaw = localStorage.getItem(WALLET_CACHE_KEY);
      if (existingRaw) {
        try {
          const parsed = JSON.parse(existingRaw) as Record<string, unknown>;
          if (parsed && typeof parsed === 'object') {
            merged = { ...parsed, balance };
          }
        } catch {
          // overwrite malformed cache
        }
      }
      const serialized = JSON.stringify(merged);
      if (serialized === lastWalletRaw) return;
      localStorage.setItem(WALLET_CACHE_KEY, serialized);
      lastWalletRaw = serialized;
      lastWalletBalance = balance;
    }
    window.dispatchEvent(new Event(WALLET_CACHE_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function useCachedWalletBalance(): number | null {
  return useSyncExternalStore(
    subscribeWalletCache,
    readCachedWalletBalanceSnapshot,
    () => null
  );
}
