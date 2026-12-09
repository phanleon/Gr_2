import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';

/**
 * Returns true when running inside the native Android/iOS Capacitor shell
 * (also preserved after OTA Live Update handoff via ?platform=android).
 */
export function isNativeMobile(): boolean {
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {}
  try {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('platform') === 'android') {
        sessionStorage.setItem('native_mobile_platform', 'android');
        return true;
      }
      if (sessionStorage.getItem('native_mobile_platform') === 'android') {
        return true;
      }
    }
  } catch {}
  return false;
}

/**
 * Safe guard for Electron desktop IPC bridge.
 */
export function isElectronDesktop(): boolean {
  return typeof window !== 'undefined' && Boolean((window as any).electronAPI);
}

/**
 * Responsive hook that returns true on Capacitor native platforms
 * or whenever viewport width is below Tailwind's `md` breakpoint (768px).
 */
export function useIsMobileLayout(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (isNativeMobile()) return true;
    if (typeof window !== 'undefined') {
      return window.innerWidth < 768;
    }
    return false;
  });

  useEffect(() => {
    if (isNativeMobile()) {
      setIsMobile(true);
      return;
    }
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return isMobile;
}
