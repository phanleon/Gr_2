import { useEffect, useRef, useState } from 'react';
import { isNativeMobile } from './platform';

export interface LiveVersionInfo {
  version: string;
  buildId: string;
  builtAt: string | null;
  hasFrontend: boolean;
}

/**
 * Restores auth token passed via URL hash during one-time OTA handoff
 * from local bundle (file:// or https://localhost) to the live Server origin.
 */
export function absorbOtaHandoffToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const hash = window.location.hash || '';
    const match = hash.match(/ota_token=([^&]+)/);
    if (match && match[1]) {
      const token = decodeURIComponent(match[1]);
      localStorage.setItem('token', token);
      // Clean URL hash immediately so token is not visible in address bar
      const cleanUrl = window.location.pathname + window.location.search;
      window.history.replaceState(null, '', cleanUrl);
      return token;
    }
  } catch {}
  return null;
}

/**
 * Returns true if the current window is loaded from a local bundled shell
 * (Electron file:// or Capacitor https://localhost) rather than the live Server.
 */
export function isRunningFromLocalBundle(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location.protocol;
  const origin = window.location.origin;
  if (proto === 'file:' || proto === 'capacitor:') return true;
  if (origin === 'https://localhost' || origin === 'http://localhost') return true;
  return false;
}

/**
 * Live OTA Auto-Update Hook:
 * 1. If Client is running from local Electron/APK bundle and connects to a live Server,
 *    automatically hands off to the Server's live frontend so the user ALWAYS gets the newest version.
 * 2. While running live from Server, polls `/api/app-version` every 45s (and on focus).
 *    When Server deploys a new buildId, displays a banner and auto-reloads seamlessly.
 */
export function useLiveAutoUpdater(params: {
  serverUrl: string;
  connectionStatus: 'connected' | 'checking' | 'disconnected';
  appMode: 'SERVER' | 'CLIENT';
  token: string | null;
}) {
  const { serverUrl, connectionStatus, appMode, token } = params;
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);
  const [liveBuildId, setLiveBuildId] = useState<string | null>(null);
  const initialBuildIdRef = useRef<string | null>(null);
  const handoffStartedRef = useRef<boolean>(false);

  useEffect(() => {
    if (connectionStatus !== 'connected' || !serverUrl) return;
    if (typeof window === 'undefined') return;

    // Never redirect during Vite dev mode (localhost:5173)
    if (window.location.port === '5173') return;

    const cleanServer = serverUrl.replace(/\/+$/, '');
    const isLocalBundle = isRunningFromLocalBundle();
    const isSameOrigin = window.location.origin === cleanServer;

    // 1. CLIENT running from local Electron/Android bundle -> seamless handoff to live Server frontend
    // IMPORTANT: On native mobile (Capacitor https://localhost), ONLY hand off to HTTPS server origins;
    // never downgrade WebView to plain http:// LAN IP because Android disables Camera/Mic (Face ID & Call) on non-HTTPS origins.
    const canOtaHandoff = !isNativeMobile() || cleanServer.startsWith('https://');
    if (appMode === 'CLIENT' && isLocalBundle && !isSameOrigin && canOtaHandoff && !handoffStartedRef.current) {
      let cancelled = false;
      (async () => {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 5000);
          const res = await fetch(`${cleanServer}/api/app-version`, {
            cache: 'no-store',
            signal: controller.signal,
          });
          clearTimeout(timer);
          if (!res.ok || cancelled) return;
          const manifest: LiveVersionInfo = await res.json();
          if (!manifest?.hasFrontend || !manifest?.buildId || cancelled) return;

          handoffStartedRef.current = true;
          setIsUpdating(true);
          setUpdateMessage(`Đang đồng bộ phiên bản mới nhất (${manifest.buildId}) từ Máy Chủ...`);

          const qs = new URLSearchParams();
          qs.set('mode', 'client');
          qs.set('ota', '1');
          if (isNativeMobile()) {
            qs.set('platform', 'android');
          }

          const hashPart = token ? `#ota_token=${encodeURIComponent(token)}` : '';
          const targetUrl = `${cleanServer}/?${qs.toString()}${hashPart}`;

          setTimeout(() => {
            if (!cancelled) {
              window.location.replace(targetUrl);
            }
          }, 500);
        } catch {
          // Stay on local bundle if server doesn't expose /api/app-version yet
        }
      })();
      return () => {
        cancelled = true;
      };
    }

    // 2. Running live on Server origin -> watch for newer buildId and auto-reload
    let cancelled = false;
    const checkForUpdates = async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const res = await fetch(`${cleanServer}/api/app-version`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!res.ok || cancelled) return;
        const manifest: LiveVersionInfo = await res.json();
        if (!manifest?.buildId || manifest.buildId === 'no-dist') return;

        setLiveBuildId(manifest.buildId);

        if (!initialBuildIdRef.current) {
          initialBuildIdRef.current = manifest.buildId;
          return;
        }

        if (manifest.buildId !== initialBuildIdRef.current) {
          setIsUpdating(true);
          setUpdateMessage(`Phát hiện bản cập nhật mới (${manifest.buildId}) — Đang tự động làm mới...`);
          setTimeout(() => {
            if (!cancelled) {
              window.location.reload();
            }
          }, 2200);
        }
      } catch {
        // Ignore transient network hiccups
      }
    };

    checkForUpdates();
    const timer = setInterval(checkForUpdates, 45000);
    const onFocus = () => checkForUpdates();
    window.addEventListener('focus', onFocus);

    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [serverUrl, connectionStatus, appMode, token]);

  return { isUpdating, updateMessage, liveBuildId };
}
