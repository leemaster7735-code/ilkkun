/**
 * AI 자동배차 제안 — 잠금·백그라운드 고중요도 로컬 알림(커스텀 효과음).
 * Native FCM fullScreenIntent(`ErrandAiPushWakeHelper`)와 채널 ID·사운드를 맞춘다.
 */
import { ensureLocalNotificationTapRouter } from '../notification/localNotificationTapRouter';
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';

/** `ErrandAiPushWakeHelper.CHANNEL_ID` · Capacitor LocalNotifications 채널 */
export const ERRAND_AI_NOTIF_CHANNEL = 'ilkkun_errand_ai';
export const ERRAND_AI_NOTIF_SOUND = 'ilkkun3.mp3';
export const ERRAND_AI_NOTIF_ID = 77_010_103;

let channelReady = false;

export async function ensureErrandAiProposalNotificationChannel(): Promise<void> {
  if (!safeCapacitorIsNativeAppShell()) return;
  if (channelReady) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.createChannel({
      id: ERRAND_AI_NOTIF_CHANNEL,
      name: '심부름 AI 배차',
      description: 'AI 자동배차 제안 — 전체 화면·커스텀 효과음',
      importance: 5,
      visibility: 1,
      sound: ERRAND_AI_NOTIF_SOUND,
      vibration: true,
      lights: true,
    });
    channelReady = true;
  } catch {
    /* 채널 실패 시 기본 채널로 시도 */
  }
}

export async function showErrandAiProposalNotification(
  title: string,
  body: string,
  jobId: string,
): Promise<void> {
  if (!safeCapacitorIsNativeAppShell()) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;

    await ensureErrandAiProposalNotificationChannel();
    await ensureLocalNotificationTapRouter();

    try {
      await LocalNotifications.cancel({ notifications: [{ id: ERRAND_AI_NOTIF_ID }] });
    } catch {
      /* ignore */
    }

    await LocalNotifications.schedule({
      notifications: [
        {
          id: ERRAND_AI_NOTIF_ID,
          title: 'AI 자동배차',
          body: `${title} — ${body}`,
          channelId: ERRAND_AI_NOTIF_CHANNEL,
          smallIcon: 'ic_launcher',
          largeIcon: 'ic_launcher',
          sound: ERRAND_AI_NOTIF_SOUND,
          schedule: { at: new Date(Date.now() + 120) },
          extra: { kind: 'errand_ai_proposal', jobId: String(jobId || '') },
        },
      ],
    });
  } catch (e) {
    console.warn('[errand-ai] proposal notification failed', e);
  }
}
