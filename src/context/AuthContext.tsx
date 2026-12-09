import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { absorbOtaHandoffToken, isRunningFromLocalBundle } from '../utils/liveAutoUpdater';
import { isNativeMobile } from '../utils/platform';

export interface User {
  id: string;
  username: string;
  full_name: string;
  role: 'SERVER_ADMIN' | 'ROOM_OWNER' | 'CLIENT';
  department: string | null;
  created_at?: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  serverUrl: string;
  isConnecting: boolean;
  connectionStatus: 'connected' | 'checking' | 'disconnected';
  appMode: 'SERVER' | 'CLIENT';
  setAppMode: (mode: 'SERVER' | 'CLIENT') => void;
  login: (token: string, user: User) => void;
  logout: () => void;
  setCustomServerUrl: (url: string) => void;
  recheckConnection: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | null>(null);

async function fetchWithTimeout(url: string, timeoutMs = 5000, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function checkUrlAlive(url: string, timeoutMs = 4500, maxAttempts = 2): Promise<boolean> {
  if (!url || !url.startsWith('http')) return false;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetchWithTimeout(`${url}/api/health`, timeoutMs, { cache: 'no-store' });
      if (res.ok) {
        // Verify response is legitimate JSON from NetAccCty workspace server and not Cloudflare HTML error
        const text = await res.text();
        try {
          const json = JSON.parse(text);
          if (json && (json.status === 'ok' || json.uptime !== undefined)) {
            return true;
          }
        } catch {
          return false;
        }
      }
    } catch {
      if (attempt < maxAttempts) await new Promise((r) => setTimeout(r, 600));
    }
  }
  return false;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => {
    return absorbOtaHandoffToken() || localStorage.getItem('token');
  });
  const [serverUrl, setServerUrl] = useState<string>(() => {
    if (typeof window !== 'undefined' && !isRunningFromLocalBundle() && window.location.port !== '5173' && window.location.origin.startsWith('http')) {
      return window.location.origin;
    }
    return localStorage.getItem('server_url') || 'http://127.0.0.1:8080';
  });
  const [isConnecting, setIsConnecting] = useState<boolean>(true);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'checking' | 'disconnected'>('checking');
  const [appMode, setAppMode] = useState<'SERVER' | 'CLIENT'>('CLIENT');
  const isResolvingRef = useRef<boolean>(false);

  // Auto-Discovery resolution
  const resolveDiscovery = async (silent = false): Promise<boolean> => {
    if (isResolvingRef.current) return false;
    isResolvingRef.current = true;
    if (!silent) {
      setIsConnecting(true);
      setConnectionStatus('checking');
    }

    try {
      let detectedMode: 'SERVER' | 'CLIENT' = 'CLIENT';

      if ((window as any).electronAPI) {
        // Desktop Electron App
        const mode = await (window as any).electronAPI.getAppMode?.();
        if (mode === 'SERVER' || mode === 'CLIENT') {
          detectedMode = mode;
        } else {
          const isServer = await (window as any).electronAPI.isServerMode?.();
          detectedMode = isServer ? 'SERVER' : 'CLIENT';
        }
      } else {
        // Web Browser context
        const urlParamMode = typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('mode')?.toUpperCase()
          : null;
        const path = typeof window !== 'undefined' ? window.location.pathname.toLowerCase() : '';
        const hostname = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';

        if (urlParamMode === 'CLIENT' || urlParamMode === 'SERVER') {
          detectedMode = urlParamMode as 'SERVER' | 'CLIENT';
        } else if (path.startsWith('/server') || path.startsWith('/admin') || hostname.startsWith('admin.') || hostname.startsWith('server.')) {
          detectedMode = 'SERVER';
        } else {
          // Default to CLIENT for staff web access
          detectedMode = 'CLIENT';
        }
      }
      setAppMode(detectedMode);

      if (detectedMode === 'SERVER') {
        // SERVER MODE: Always use localhost loopback. Zero latency, 100% reliability.
        setServerUrl('http://127.0.0.1:8080');
        localStorage.setItem('server_url', 'http://127.0.0.1:8080');
        setConnectionStatus('connected');
        return true;
      }

      // CLIENT MODE: Connect via Global Discovery across any network
      console.log('[AuthContext] Client Edition: Resolving server across network...');

      // 0. If already loaded live from the Server origin (OTA Live Update or Web Browser), connect immediately!
      if (
        typeof window !== 'undefined' &&
        !isRunningFromLocalBundle() &&
        window.location.port !== '5173' &&
        window.location.origin.startsWith('http')
      ) {
        if (await checkUrlAlive(window.location.origin, 4000, 1)) {
          setServerUrl(window.location.origin);
          localStorage.setItem('server_url', window.location.origin);
          setConnectionStatus('connected');
          return true;
        }
      }

      // 1. If running on same desktop machine as server, check 127.0.0.1:8080 first (skip on native mobile)
      if (!isNativeMobile() && (await checkUrlAlive('http://127.0.0.1:8080', 500, 1))) {
        setServerUrl('http://127.0.0.1:8080');
        setConnectionStatus('connected');
        return true;
      }

      // 2. Collect candidate URLs (both Tier-1 LAN IPs & Tier-2/3 HTTPS Tunnels) in PARALLEL
      const candidates: string[] = [];
      const lanCandidates: string[] = [];
      const addCandidate = (u: string | null | undefined) => {
        if (!u || !u.startsWith('http')) return;
        const clean = u.trim().replace(/\/+$/, '');
        if (!candidates.includes(clean)) candidates.push(clean);
      };
      const addLanIp = (ip: string | null | undefined) => {
        if (!ip) return;
        const cleanIp = ip.trim();
        if (!cleanIp || cleanIp.startsWith('127.')) return;
        const url = `http://${cleanIp}:8080`;
        if (!lanCandidates.includes(url)) lanCandidates.push(url);
      };

      const dweetTask = (async () => {
        const result: { publicUrl: string | null; lanIps: string[] } = { publicUrl: null, lanIps: [] };
        try {
          const dweetRes = await fetchWithTimeout(
            'https://dweet.cc/get/latest/dweet/for/netacc-company-channel',
            6000,
            { cache: 'no-store' }
          );
          if (dweetRes.ok) {
            const data: any = await dweetRes.json();
            const latest = data?.with?.[0]?.content;
            if (latest?.b64) {
              result.publicUrl = atob(latest.b64).trim();
            }
            if (typeof latest?.lan === 'string' && latest.lan.trim()) {
              result.lanIps = latest.lan.split(',').map((s: string) => s.trim()).filter(Boolean);
            }
          }
        } catch {}
        return result;
      })();

      const electronTask = (async () => {
        if ((window as any).electronAPI?.getDiscoveryEndpoint) {
          try {
            const endpoint = await (window as any).electronAPI.getDiscoveryEndpoint();
            return endpoint?.serverUrl || null;
          } catch {}
        }
        return null;
      })();

      const ntfyTask = (async () => {
        const found: string[] = [];
        const lanIps: string[] = [];
        try {
          const ntfyRes = await fetchWithTimeout(
            'https://ntfy.sh/netacc-company-channel/json?poll=1&since=60m',
            6000,
            { cache: 'no-store' }
          );
          if (ntfyRes.ok) {
            const text = await ntfyRes.text();
            const lines = text.trim().split('\n');
            for (let i = lines.length - 1; i >= 0 && found.length < 3; i--) {
              try {
                const evt = JSON.parse(lines[i]);
                if (evt.event === 'message' && evt.message) {
                  let candidate = '';
                  try {
                    const parsed = JSON.parse(evt.message);
                    if (parsed.serverUrl?.startsWith('http')) candidate = parsed.serverUrl.trim();
                    if (Array.isArray(parsed.activeInterfaces)) {
                      for (const ip of parsed.activeInterfaces) {
                        if (typeof ip === 'string' && !lanIps.includes(ip)) lanIps.push(ip);
                      }
                    }
                  } catch {
                    if (evt.message.startsWith('http')) candidate = evt.message.trim();
                  }
                  if (candidate && !found.includes(candidate)) {
                    found.push(candidate);
                  }
                }
              } catch {}
            }
          }
        } catch {}
        return { found, lanIps };
      })();

      const [dweetInfo, electronUrl, ntfyInfo] = await Promise.all([dweetTask, electronTask, ntfyTask]);
      addCandidate(dweetInfo.publicUrl);
      addCandidate(electronUrl);
      for (const u of ntfyInfo.found) addCandidate(u);
      for (const ip of dweetInfo.lanIps) addLanIp(ip);
      for (const ip of ntfyInfo.lanIps) addLanIp(ip);

      // 3A. TIER 1 (Same Wi-Fi / LAN-First): Race LAN IPs in parallel (ultra-fast 700ms timeout, <5ms latency)
      const canUseCleartextLan =
        isNativeMobile() ||
        Boolean((window as any).electronAPI) ||
        (typeof window !== 'undefined' && window.location.protocol !== 'https:');

      if (canUseCleartextLan && lanCandidates.length > 0) {
        try {
          const lanChecks = lanCandidates.map(async (lanUrl) => {
            const ok = await checkUrlAlive(lanUrl, 750, 1);
            if (!ok) throw new Error('lan_unreachable');
            return lanUrl;
          });
          const fastestLan = await Promise.any(lanChecks);
          if (fastestLan) {
            console.log(`[AuthContext] Tier-1 LAN-First Connected: ${fastestLan}`);
            setServerUrl(fastestLan);
            localStorage.setItem('server_url', fastestLan);
            setConnectionStatus('connected');
            return true;
          }
        } catch {
          // Not on same Wi-Fi -> seamlessly fall through to Tier-2/3 HTTPS Tunnels
        }
      }

      // 3B. TIER 2 & 3 (Internet HTTPS: Named Domain / Quick Tunnel / Backup HTTPS Tunnel)
      for (const candidate of candidates) {
        if (await checkUrlAlive(candidate, 4500, 2)) {
          console.log(`[AuthContext] Connected to Live Server: ${candidate}`);
          setServerUrl(candidate);
          localStorage.setItem('server_url', candidate);
          setConnectionStatus('connected');
          return true;
        }
      }

      // 4. Test saved URL from localStorage as backup
      const saved = localStorage.getItem('server_url');
      if (saved && saved.startsWith('http') && !candidates.includes(saved) && (await checkUrlAlive(saved, 3500, 1))) {
        console.log(`[AuthContext] Connected to Cached Server: ${saved}`);
        setServerUrl(saved);
        setConnectionStatus('connected');
        return true;
      }

      // If no candidate is alive, mark disconnected so user can paste manually
      setConnectionStatus('disconnected');
      return false;
    } catch (err) {
      console.warn('[AuthContext] Discovery resolution error:', err);
      setConnectionStatus('disconnected');
      return false;
    } finally {
      isResolvingRef.current = false;
      setIsConnecting(false);
    }
  };

  useEffect(() => {
    resolveDiscovery(false);
  }, []);

  // Background auto-reconnect loop every 6 seconds if disconnected or checking
  useEffect(() => {
    if (appMode === 'SERVER' || connectionStatus === 'connected') return;

    const interval = setInterval(async () => {
      const isCurrentAlive = await checkUrlAlive(serverUrl, 2500);
      if (isCurrentAlive) {
        setConnectionStatus('connected');
        return;
      }
      // Try discovery silently without flickering connectionStatus back to 'checking'
      resolveDiscovery(true);
    }, 6000);

    return () => clearInterval(interval);
  }, [appMode, connectionStatus, serverUrl]);

  const recheckConnection = async (): Promise<boolean> => {
    setConnectionStatus('checking');
    if (appMode === 'SERVER') {
      const isAlive = await checkUrlAlive('http://127.0.0.1:8080', 1000, 1);
      setConnectionStatus(isAlive ? 'connected' : 'disconnected');
      return isAlive;
    }

    // Try current serverUrl first
    if (await checkUrlAlive(serverUrl, 3500, 1)) {
      setConnectionStatus('connected');
      return true;
    }

    // Full cross-network discovery (dweet.cc + ntfy.sh + electronAPI)
    return await resolveDiscovery(false);
  };

  // Fetch current user if token exists
  useEffect(() => {
    if (!token) return;

    fetch(`${serverUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.user) {
          setUser(data.user);
        } else {
          logout();
        }
      })
      .catch(() => {
        // Keep offline cached user if any
      });
  }, [token, serverUrl]);

  const login = (newToken: string, newUser: User) => {
    setToken(newToken);
    setUser(newUser);
    localStorage.setItem('token', newToken);
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('token');
  };

  const setCustomServerUrl = (url: string) => {
    let clean = url.trim();
    if (clean && !clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = `https://${clean}`;
    }
    // Strip trailing /client, /server, or trailing slashes if user pasted full web URL
    clean = clean.replace(/\/client\/?$/i, '').replace(/\/server\/?$/i, '').replace(/\/+$/, '');
    setServerUrl(clean);
    localStorage.setItem('server_url', clean);
    setConnectionStatus('checking');
    checkUrlAlive(clean, 4500).then((alive) => {
      setConnectionStatus(alive ? 'connected' : 'disconnected');
    });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        serverUrl,
        isConnecting,
        connectionStatus,
        appMode,
        setAppMode,
        login,
        logout,
        setCustomServerUrl,
        recheckConnection,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
