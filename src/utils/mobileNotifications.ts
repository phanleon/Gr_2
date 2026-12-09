import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

let initialized = false;
let notificationSeq = 100;

function isNativeCapacitor(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Initialize Android notification channels & request Android 13+ POST_NOTIFICATIONS permission.
 * Also safely requests Web Notification permission on Desktop/Browser.
 */
export async function initMobileNotifications(
  onActionTap?: (extra: { type?: string; roomId?: string }) => void
): Promise<void> {
  if (initialized) return;
  initialized = true;

  if (isNativeCapacitor()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') {
        await LocalNotifications.requestPermissions();
      }

      // Create High-Importance Android Notification Channels (Heads-Up Popup Banners)
      await LocalNotifications.createChannel({
        id: 'messages',
        name: 'Tin nhắn mới',
        description: 'Thông báo tin nhắn phòng ban và tin nhắn riêng',
        importance: 4, // HIGH -> pops up as banner
        visibility: 1, // PUBLIC
        vibration: true,
      });

      await LocalNotifications.createChannel({
        id: 'incoming_calls',
        name: 'Cuộc gọi đến',
        description: 'Thông báo cuộc gọi đàm thoại và gọi thấy mặt',
        importance: 5, // MAX -> urgent heads-up banner
        visibility: 1,
        vibration: true,
      });

      if (onActionTap) {
        LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
          const extra = event.notification?.extra || {};
          onActionTap(extra);
        });
      }
    } catch (err) {
      console.warn('[MobileNotifications] Native init warning:', err);
    }
    return;
  }

  // Web / Electron Desktop fallback notification permission
  try {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  } catch {}
}

/**
 * Show native Android heads-up notification (or desktop notification when hidden) for incoming messages.
 */
export async function showIncomingMessageNotification(params: {
  senderName: string;
  content: string;
  roomId?: string;
  isDirect?: boolean;
}): Promise<void> {
  const title = params.isDirect
    ? `💬 Tin nhắn riêng từ ${params.senderName}`
    : `💬 ${params.senderName}`;
  const body = (params.content || 'Đã gửi một tệp đính kèm').slice(0, 140);

  if (isNativeCapacitor()) {
    try {
      const id = ++notificationSeq;
      await LocalNotifications.schedule({
        notifications: [
          {
            id,
            title,
            body,
            channelId: 'messages',
            autoCancel: true,
            extra: { type: 'message', roomId: params.roomId || '' },
          },
        ],
      });
    } catch (err) {
      console.warn('[MobileNotifications] Message notify error:', err);
    }
    return;
  }

  // Desktop / Web notification when window is unfocused
  try {
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted' &&
      document.hidden
    ) {
      new Notification(title, { body });
    }
  } catch {}
}

/**
 * Show urgent native Android heads-up notification for incoming 1-1 Voice / Video calls.
 */
export async function showIncomingCallNotification(params: {
  callerName: string;
  department: string;
  callType: 'voice' | 'video';
  callRoomId: string;
}): Promise<void> {
  const title =
    params.callType === 'video'
      ? `📹 Cuộc gọi thấy mặt từ ${params.callerName}`
      : `📞 Cuộc đàm thoại từ ${params.callerName}`;
  const body = `Phòng ban: ${params.department || 'Nội bộ'} • Bấm để nhận cuộc gọi`;

  if (isNativeCapacitor()) {
    try {
      const id = ++notificationSeq;
      await LocalNotifications.schedule({
        notifications: [
          {
            id,
            title,
            body,
            channelId: 'incoming_calls',
            autoCancel: true,
            extra: { type: 'call', callRoomId: params.callRoomId },
          },
        ],
      });
    } catch (err) {
      console.warn('[MobileNotifications] Call notify error:', err);
    }
    return;
  }

  try {
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      new Notification(title, { body });
    }
  } catch {}
}
