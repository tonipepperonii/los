import { VAPID_PUBLIC_KEY } from './config.js';
import { savePushSubscription, removePushSubscription } from './store.js';

export function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

export function isAppleMobile() {
    const ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function pushSupported() {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function pushConfigured() {
    return Boolean(VAPID_PUBLIC_KEY);
}

export async function currentSubscription() {
    if (!pushSupported()) return null;
    const registration = await navigator.serviceWorker.ready;
    return registration.pushManager.getSubscription();
}

export async function enablePush() {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('Benachrichtigungen wurden nicht erlaubt.');
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
        subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: base64UrlToUint8Array(VAPID_PUBLIC_KEY)
        });
    }
    await savePushSubscription(subscription);
    return subscription;
}

export async function disablePush() {
    const subscription = await currentSubscription();
    if (!subscription) return;
    await removePushSubscription(subscription.endpoint).catch(() => {});
    await subscription.unsubscribe();
}

export async function testNotification() {
    const registration = await navigator.serviceWorker.ready;
    await registration.showNotification('Life OS', {
        body: 'So sehen deine Erinnerungen aus.',
        icon: 'icon-192.png',
        badge: 'icon-192.png'
    });
}

function base64UrlToUint8Array(value) {
    const padding = '='.repeat((4 - (value.length % 4)) % 4);
    const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    return Uint8Array.from(raw, char => char.charCodeAt(0));
}
