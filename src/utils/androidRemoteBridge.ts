import { registerPlugin } from '@capacitor/core';
import { isNativeMobile } from './platform';

export interface AndroidRemotePluginInterface {
  getCapabilities(): Promise<{
    isAndroid: boolean;
    accessibilityEnabled: boolean;
    isCapturing: boolean;
  }>;
  openAccessibilitySettings(): Promise<void>;
  startBackgroundCall(options?: { roomName?: string }): Promise<{ started: boolean }>;
  stopBackgroundCall(): Promise<void>;
  startScreenCapture(options?: {
    maxWidth?: number;
    fps?: number;
    quality?: number;
  }): Promise<{ started: boolean }>;
  stopScreenCapture(): Promise<void>;
  performTouch(options: {
    action: 'tap' | 'swipe' | 'long_press';
    xRatio: number;
    yRatio: number;
    x2Ratio?: number;
    y2Ratio?: number;
    durationMs?: number;
  }): Promise<{ executed: boolean; reason?: string }>;
  performGlobalAction(options: {
    key: 'BACK' | 'HOME' | 'RECENTS' | 'NOTIFICATIONS';
  }): Promise<{ executed: boolean }>;
  addListener(
    eventName: 'screenFrame',
    listenerFunc: (data: { frameBase64: string; width: number; height: number; timestamp: number }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const AndroidRemote = registerPlugin<AndroidRemotePluginInterface>('AndroidRemote');

export const androidRemoteBridge = {
  isAvailable(): boolean {
    return isNativeMobile();
  },
  async getCapabilities() {
    if (!isNativeMobile()) {
      return { isAndroid: false, accessibilityEnabled: false, isCapturing: false };
    }
    try {
      return await AndroidRemote.getCapabilities();
    } catch {
      return { isAndroid: true, accessibilityEnabled: false, isCapturing: false };
    }
  },
  async openAccessibilitySettings() {
    if (!isNativeMobile()) return;
    return AndroidRemote.openAccessibilitySettings();
  },
  async startBackgroundCall(roomName?: string) {
    if (!isNativeMobile()) return;
    try {
      await AndroidRemote.startBackgroundCall({ roomName: roomName || 'Cuộc gọi trực tuyến' });
    } catch {}
  },
  async stopBackgroundCall() {
    if (!isNativeMobile()) return;
    try {
      await AndroidRemote.stopBackgroundCall();
    } catch {}
  },
  async startScreenCapture(options?: { maxWidth?: number; fps?: number; quality?: number }) {
    if (!isNativeMobile()) throw new Error('Not on Android');
    return AndroidRemote.startScreenCapture(options);
  },
  async stopScreenCapture() {
    if (!isNativeMobile()) return;
    try {
      await AndroidRemote.stopScreenCapture();
    } catch {}
  },
  async performTouch(options: {
    action: 'tap' | 'swipe' | 'long_press';
    xRatio: number;
    yRatio: number;
    x2Ratio?: number;
    y2Ratio?: number;
    durationMs?: number;
  }) {
    if (!isNativeMobile()) return { executed: false };
    try {
      return await AndroidRemote.performTouch(options);
    } catch {
      return { executed: false };
    }
  },
  async performGlobalAction(key: 'BACK' | 'HOME' | 'RECENTS' | 'NOTIFICATIONS') {
    if (!isNativeMobile()) return { executed: false };
    try {
      return await AndroidRemote.performGlobalAction({ key });
    } catch {
      return { executed: false };
    }
  },
  async onScreenFrame(
    cb: (data: { frameBase64: string; width: number; height: number; timestamp: number }) => void
  ) {
    if (!isNativeMobile()) return { remove: async () => {} };
    return AndroidRemote.addListener('screenFrame', cb);
  },
};
