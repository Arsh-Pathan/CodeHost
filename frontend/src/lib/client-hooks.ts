'use client';

import { useSyncExternalStore } from 'react';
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
