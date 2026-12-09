/// <reference types="vite/client" />

declare module '*.css' {
  const content: Record<string, string>;
  export default content;
}

interface Window {
  electronAPI?: {
    getAppMode: () => Promise<'SERVER' | 'CLIENT'>;
    isServerMode: () => Promise<boolean>;
    getDiscoveryEndpoint: () => Promise<{ serverUrl?: string }>;
    getTunnelStatus: () => Promise<any>;
    onTunnelStatusChanged: (callback: (status: any) => void) => void;
    triggerPanicDisconnect: () => void;
    getDesktopSources?: () => Promise<Array<{ id: string; name: string }>>;
    sendRemoteInput?: (event: any) => void;
    startRemoteSession?: () => void;
    stopRemoteSession?: () => void;
    onEmergencyF12?: (callback: () => void) => void;
  };
}

