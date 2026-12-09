import { isNativeAndroid } from './apiClient';

export type AppNotifPermission = 'granted' | 'denied' | 'default' | 'unsupported';

interface AndroidNativeNotifyApi {
  checkPermission?: () => string;
  requestPermission?: () => void;
  show?: (title: string, body: string, channelType: string, tag: string) => void;
}

function getAndroidBridge(): AndroidNativeNotifyApi | null {
  try {
    const w = window as unknown as { AndroidNativeNotify?: AndroidNativeNotifyApi };
    return w.AndroidNativeNotify || null;
  } catch {
    return null;
  }
}

export function getAppNotificationPermission(): AppNotifPermission {
  if (isNativeAndroid()) {
    const bridge = getAndroidBridge();
    const res = bridge?.checkPermission?.();
    if (res === 'granted') return 'granted';
    if (res === 'denied') return 'denied';
    return 'default';
  }
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission as AppNotifPermission;
}

export async function requestAppNotificationPermission(): Promise<AppNotifPermission> {
  if (isNativeAndroid()) {
    const bridge = getAndroidBridge();
    if (!bridge?.requestPermission) return 'unsupported';
    return await new Promise<AppNotifPermission>((resolve) => {
      let settled = false;
      const onResult = (evt: Event) => {
        if (settled) return;
        settled = true;
        window.removeEventListener('1office-notif-permission', onResult);
        const detail = (evt as CustomEvent<{ permission?: string }>).detail;
        resolve(detail?.permission === 'granted' ? 'granted' : 'denied');
      };
      window.addEventListener('1office-notif-permission', onResult);
      bridge.requestPermission?.();
      window.setTimeout(() => {
        if (!settled) {
          settled = true;
          window.removeEventListener('1office-notif-permission', onResult);
          resolve(getAppNotificationPermission());
        }
      }, 15000);
    });
  }

  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    const perm = await Notification.requestPermission();
    return perm as AppNotifPermission;
  } catch {
    return getAppNotificationPermission();
  }
}

export async function showAppNotification(opts: {
  title: string;
  body: string;
  tag?: string;
  channelType?: 'messages' | 'alerts';
}): Promise<void> {
  if (isNativeAndroid()) {
    const bridge = getAndroidBridge();
    if (bridge?.checkPermission?.() === 'granted') {
      bridge.show?.(opts.title, opts.body, opts.channelType || 'alerts', opts.tag || '');
    }
    return;
  }

  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;

  const payload: NotificationOptions = {
    body: opts.body,
    tag: opts.tag,
    icon: '/icon-192.svg',
    badge: '/icon-192.svg',
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.showNotification) {
        await reg.showNotification(opts.title, payload);
        return;
      }
    }
  } catch {
    // Fallback to window Notification below
  }

  try {
    new Notification(opts.title, payload);
  } catch {
    // Some mobile browsers disallow window.Notification constructor when SW is unavailable
  }
}
