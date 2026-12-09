import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  getAppMode: () => ipcRenderer.invoke('get-app-mode'),
  isServerMode: () => ipcRenderer.invoke('is-server-mode'),
  getDiscoveryEndpoint: () => ipcRenderer.invoke('get-discovery-endpoint'),
  getTunnelStatus: () => ipcRenderer.invoke('get-tunnel-status'),
  getNamedTunnelConfig: () => ipcRenderer.invoke('get-named-tunnel-config'),
  saveNamedTunnelConfig: (config: { enabled: boolean; tunnelToken?: string; customDomain?: string }) =>
    ipcRenderer.invoke('save-named-tunnel-config', config),
  onTunnelStatusChanged: (callback: (status: any) => void) => {
    ipcRenderer.on('tunnel-status-changed', (_event, value) => callback(value));
  },
  triggerPanicDisconnect: () => ipcRenderer.send('trigger-panic-disconnect'),
  getDesktopSources: () => ipcRenderer.invoke('get-desktop-sources'),
  sendRemoteInput: (event: any) => ipcRenderer.send('handle-remote-input', event),
  startRemoteSession: () => ipcRenderer.send('start-remote-session'),
  stopRemoteSession: () => ipcRenderer.send('stop-remote-session'),
  onEmergencyF12: (callback: () => void) => {
    ipcRenderer.on('emergency-f12-pressed', callback);
  },
});

