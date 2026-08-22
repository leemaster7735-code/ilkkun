/**
 * LocalNotifications 탭 리스너 — pushService·Errand AI Host 중복 등록 방지.
 */
import type { PluginListenerHandle } from '@capacitor/core';
import { openErrandAiProposalFromPush } from '../errand/errandAiProposalPush';
import { openGuinMatchFromPushData } from './guinMatchPushTarget';

let listenerHandle: PluginListenerHandle | null = null;
let attachInFlight: Promise<void> | null = null;

export async function ensureLocalNotificationTapRouter(): Promise<void> {
  if (listenerHandle) return;
  if (attachInFlight) return attachInFlight;

  attachInFlight = (async () => {
    try {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      listenerHandle = await LocalNotifications.addListener(
        'localNotificationActionPerformed',
        async (action) => {
          try {
            const extra = (action?.notification?.extra || {}) as Record<string, unknown>;
            if (await openErrandAiProposalFromPush(extra)) return;
            if (openGuinMatchFromPushData(extra)) return;

            const target = String(extra?.target || 'notice');
            window.dispatchEvent(
              new CustomEvent('ilkkun-open-view', {
                detail: {
                  view: target === 'tradeChat' ? 'tradeChat' : 'notice',
                  roomKey: String(extra?.roomKey || '').trim() || undefined,
                  channel: String(extra?.channel || '').trim() || undefined,
                },
              }),
            );
          } catch {
            /* ignore */
          }
        },
      );
    } catch {
      listenerHandle = null;
    } finally {
      attachInFlight = null;
    }
  })();

  return attachInFlight;
}

export async function teardownLocalNotificationTapRouter(): Promise<void> {
  if (listenerHandle) {
    try {
      await listenerHandle.remove();
    } catch {
      /* ignore */
    }
    listenerHandle = null;
  }
}
