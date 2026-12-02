import type { Product, UserProfile } from '../types';
import { getDaysRemaining } from '../utils/warranty';
import { markProductReminderSent } from './firestoreService';

export interface ActiveReminderAlert {
  productId: string;
  productName: string;
  daysRemaining: number;
  message: string;
  key: string;
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.requestPermission();
}

export async function dispatchSystemNotification(
  title: string,
  body: string,
  productId?: string
): Promise<boolean> {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const targetUrl = productId ? `/?productId=${encodeURIComponent(productId)}` : '/';

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: productId ? `duewise-${productId}` : 'duewise-reminder',
          data: { url: targetUrl, productId },
        });
        return true;
      }
    }
  } catch {
    // Fallback to Notification constructor
  }

  try {
    const notification = new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: productId ? `duewise-${productId}` : 'duewise-reminder',
    });
    notification.onclick = () => {
      window.focus();
      if (productId) {
        window.history.pushState({}, '', targetUrl);
        window.dispatchEvent(new CustomEvent('duewise:open-product', { detail: { productId } }));
      }
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}

export async function sendTestNotification(): Promise<boolean> {
  return dispatchSystemNotification(
    'DueWise Warranty Alert',
    'Your HP Laptop warranty expires in 7 days. Check your warranty details before it expires.'
  );
}

export function buildReminderMessage(productName: string, daysRemaining: number): string {
  if (daysRemaining === 0) {
    return `Your ${productName} warranty expires today! Check your warranty details before coverage ends.`;
  }
  if (daysRemaining === 1) {
    return `Your ${productName} warranty expires in 1 day. Check your warranty details before it expires.`;
  }
  return `Your ${productName} warranty expires in ${daysRemaining} days. Check your warranty details before it expires.`;
}

const LOCAL_SENT_KEY = 'duewise_sent_reminders_v1';

function getLocalSentSet(): Set<string> {
  try {
    const raw = localStorage.getItem(LOCAL_SENT_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

function addLocalSentKey(key: string): void {
  try {
    const set = getLocalSentSet();
    set.add(key);
    const trimmed = Array.from(set).slice(-100);
    localStorage.setItem(LOCAL_SENT_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Evaluates all user products against scheduled reminder intervals (30, 15, 7, 3, 1, 0),
 * fires non-duplicate browser/PWA notifications, and returns any due in-app alerts.
 */
export async function evaluateDueReminders(
  products: Product[],
  profile: UserProfile | null
): Promise<ActiveReminderAlert[]> {
  if (!profile || !profile.remindersEnabled) return [];

  const localSent = getLocalSentSet();
  const alerts: ActiveReminderAlert[] = [];

  for (const product of products) {
    if (!product.warrantyExpiryDate) continue;
    const daysRemaining = getDaysRemaining(product.warrantyExpiryDate);
    if (daysRemaining === null || daysRemaining < 0) continue;

    const intervals = product.reminderIntervals?.length
      ? product.reminderIntervals
      : profile.reminderIntervals;

    // Fire exact interval match OR catch up if user opens app within window (next matching milestone)
    if (!intervals.includes(daysRemaining)) continue;

    const reminderKey = `${product.warrantyExpiryDate}:${daysRemaining}`;
    const alreadySentInDb = (product.sentReminders || []).includes(reminderKey);
    const globalLocalKey = `${product.id}:${reminderKey}`;

    if (alreadySentInDb || localSent.has(globalLocalKey)) continue;

    const message = buildReminderMessage(product.productName, daysRemaining);
    alerts.push({
      productId: product.id,
      productName: product.productName,
      daysRemaining,
      message,
      key: reminderKey,
    });

    addLocalSentKey(globalLocalKey);
    await dispatchSystemNotification('Warranty Expiry Reminder', message, product.id);

    const updatedSent = [...(product.sentReminders || []), reminderKey].slice(-30);
    markProductReminderSent(product.id, updatedSent).catch((err) => {
      console.error('Failed to record sent reminder:', err);
    });
  }

  return alerts;
}
