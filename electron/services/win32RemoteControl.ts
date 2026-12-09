import { EventEmitter } from 'events';

let koffi: any = null;
try {
  koffi = require('koffi');
} catch (err) {
  console.warn('[Win32RemoteControl] koffi native addon not available:', err);
}

export interface RemoteInputEvent {
  type: 'mouse_move' | 'mouse_down' | 'mouse_up' | 'mouse_wheel' | 'key_down' | 'key_up';
  xRatio?: number; // 0.0 to 1.0
  yRatio?: number; // 0.0 to 1.0
  button?: 'left' | 'right' | 'middle';
  deltaY?: number;
  vkCode?: number;
  key?: string;
}

// Windows Virtual Keycodes & Mouse Constants
const MOUSEEVENTF_MOVE = 0x0001;
const MOUSEEVENTF_LEFTDOWN = 0x0002;
const MOUSEEVENTF_LEFTUP = 0x0004;
const MOUSEEVENTF_RIGHTDOWN = 0x0008;
const MOUSEEVENTF_RIGHTUP = 0x0010;
const MOUSEEVENTF_MIDDLEDOWN = 0x0020;
const MOUSEEVENTF_MIDDLEUP = 0x0040;
const MOUSEEVENTF_WHEEL = 0x0800;
const KEYEVENTF_KEYUP = 0x0002;
const VK_F12 = 0x7b; // F12 Emergency disconnect

export class Win32RemoteControlService extends EventEmitter {
  private isWindows: boolean = false;
  private user32: any = null;
  private SetCursorPosFn: any = null;
  private mouse_eventFn: any = null;
  private keybd_eventFn: any = null;
  private GetSystemMetricsFn: any = null;
  private screenWidth: number = 1920;
  private screenHeight: number = 1080;
  private isSessionActive: boolean = false;

  constructor() {
    super();
    this.isWindows = process.platform === 'win32';
    this.initNativeBindings();
  }

  private initNativeBindings() {
    if (this.isWindows && koffi) {
      try {
        this.user32 = koffi.load('user32.dll');
        this.SetCursorPosFn = this.user32.func('int __stdcall SetCursorPos(int X, int Y)');
        this.mouse_eventFn = this.user32.func('void __stdcall mouse_event(uint32_t dwFlags, uint32_t dx, uint32_t dy, uint32_t dwData, uintptr_t dwExtraInfo)');
        this.keybd_eventFn = this.user32.func('void __stdcall keybd_event(uint8_t bVk, uint8_t bScan, uint32_t dwFlags, uintptr_t dwExtraInfo)');
        this.GetSystemMetricsFn = this.user32.func('int __stdcall GetSystemMetrics(int nIndex)');

        // Retrieve primary display resolution
        this.screenWidth = this.GetSystemMetricsFn(0) || 1920; // SM_CXSCREEN
        this.screenHeight = this.GetSystemMetricsFn(1) || 1080; // SM_CYSCREEN
        console.log(`[Win32RemoteControl] Native user32.dll loaded. Screen resolution: ${this.screenWidth}x${this.screenHeight}`);
      } catch (err) {
        console.warn('[Win32RemoteControl] Failed to load native user32.dll with koffi:', err);
      }
    } else {
      console.log('[Win32RemoteControl] Non-Windows environment or koffi unavailable. Running in simulated mode.');
    }
  }

  public startSession() {
    this.isSessionActive = true;
    console.log('[Win32RemoteControl] Remote control session started. Press F12 to trigger emergency disconnect.');
  }

  public stopSession() {
    this.isSessionActive = false;
    console.log('[Win32RemoteControl] Remote control session terminated.');
  }

  /**
   * Dispatches incoming remote input event on target machine
   */
  public handleRemoteInput(event: RemoteInputEvent) {
    if (!this.isSessionActive) return;

    // Check F12 Emergency Panic Key
    if (event.vkCode === VK_F12 || event.key === 'F12') {
      console.warn('[Win32RemoteControl] EMERGENCY F12 PANIC HOOK TRIGGERED! Terminating remote session immediately.');
      this.isSessionActive = false;
      this.emit('panic_disconnect', { reason: 'User pressed F12 emergency disconnect' });
      return;
    }

    switch (event.type) {
      case 'mouse_move': {
        if (event.xRatio !== undefined && event.yRatio !== undefined) {
          const x = Math.max(0, Math.min(this.screenWidth, Math.round(event.xRatio * this.screenWidth)));
          const y = Math.max(0, Math.min(this.screenHeight, Math.round(event.yRatio * this.screenHeight)));

          if (this.SetCursorPosFn) {
            this.SetCursorPosFn(x, y);
          }
        }
        break;
      }
      case 'mouse_down': {
        let flag = MOUSEEVENTF_LEFTDOWN;
        if (event.button === 'right') flag = MOUSEEVENTF_RIGHTDOWN;
        if (event.button === 'middle') flag = MOUSEEVENTF_MIDDLEDOWN;

        if (this.mouse_eventFn) {
          this.mouse_eventFn(flag, 0, 0, 0, 0);
        }
        break;
      }
      case 'mouse_up': {
        let flag = MOUSEEVENTF_LEFTUP;
        if (event.button === 'right') flag = MOUSEEVENTF_RIGHTUP;
        if (event.button === 'middle') flag = MOUSEEVENTF_MIDDLEUP;

        if (this.mouse_eventFn) {
          this.mouse_eventFn(flag, 0, 0, 0, 0);
        }
        break;
      }
      case 'mouse_wheel': {
        const delta = Math.round((event.deltaY || 0) * -1);
        if (this.mouse_eventFn) {
          this.mouse_eventFn(MOUSEEVENTF_WHEEL, 0, 0, delta, 0);
        }
        break;
      }
      case 'key_down': {
        if (event.vkCode && this.keybd_eventFn) {
          this.keybd_eventFn(event.vkCode, 0, 0, 0);
        }
        break;
      }
      case 'key_up': {
        if (event.vkCode && this.keybd_eventFn) {
          this.keybd_eventFn(event.vkCode, 0, KEYEVENTF_KEYUP, 0);
        }
        break;
      }
    }
  }

  public getScreenResolution() {
    return { width: this.screenWidth, height: this.screenHeight };
  }
}

export const win32RemoteControl = new Win32RemoteControlService();

