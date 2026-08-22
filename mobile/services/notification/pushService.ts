import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import { safeCapacitorIsNativeAppShell } from '../utils/capacitorSafe';
import { ensureLocalNotificationTapRouter } from './localNotificationTapRouter';
import {
  isAdminSupportNotificationRoomKey,
  type ChatNotificationChannel,
} from '../chat/openChatFromNotification';
import { isMemberTradeChatRoomKey } from '../api/tradeChatRemoteSync';
import { shouldSuppressChatNotifyForRoom } from '../chat/activeTradeChatRoom';

export type NotificationPermissionState = NotificationPermission | 'default';

const DEFAULT_TITLE = '일꾼';
const DEFAULT_EMOJI = '🚀';
/** 모든 푸시 알림 본문 텍스트 앞에 prepend 되는 브랜드 라벨 — 로고 옆 텍스트로 통일된 가독성 보강 */
const BRAND_TAG = '[일꾼]';

/** 채팅 수신·미읽음 재알림 공통 문구 */
export const INCOMING_MESSAGE_BODY = '새로운 메세지가 있습니다';
/**
 * 네이티브 FCM `PushNotifications.register()` 허용 여부.
 * `VITE_FCM_ENABLED=1` 이고 `android/app/google-services.json` 이 빌드에 포함된 경우에만 true.
 * 미설정·0 → register 절대 호출 안 함 (Firebase 미초기화 시 Android 프로세스 강제 종료).
 */
export function isNativeFcmEnabled(): boolean {
  try {
    const raw = String(import.meta.env.VITE_FCM_ENABLED || '').trim().toLowerCase();
    return raw === '1' || raw === 'true' || raw === 'on' || raw === 'yes';
  } catch {
    return false;
  }
}

function viteBasePath(): string {
  const b = String((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/');
  return b.endsWith('/') ? b : `${b}/`;
}

/**
 * 브라우저·PWA·Capacitor WebView 에서 절대 URL로 일꾼 로고 로드(푸시 썸네일).
 * — `icon`/`badge` 모두 같은 PNG 경로를 사용합니다.
 * — 기본값은 `ilkkun-push-logo.png` (공식 로고 PNG).
 * — Android 시스템이 자동으로 축소(스몰=24dp, 라지=64dp)하므로
 *   원본은 192px 사용해 픽셀화 없이 선명하게 출력됩니다.
 */
export function resolvePushIconUrl(
  filename:
    | 'ilkkun-push-logo.png'
    | 'icon-192.png'
    | 'icon-512.png'
    | 'maskable-512.png' = 'ilkkun-push-logo.png',
): string {
  if (typeof window === 'undefined') return `/icons/${filename}`;
  const base = viteBasePath();
  try {
    return new URL(`icons/${filename}`, `${window.location.origin}${base}`).href;
  } catch {
    return `${window.location.origin}${base}icons/${filename}`;
  }
}

/** 회원 채팅 수신 알림음 — `public/audio/tts/Message11.mp3` */
function resolveMessageMp3Url(): string {
  if (typeof window === 'undefined') return '/audio/tts/Message11.mp3';
  const base = viteBasePath();
  try {
    return new URL(`audio/tts/Message11.mp3`, `${window.location.origin}${base}`).href;
  } catch {
    return `${window.location.origin}${base}audio/tts/Message11.mp3`;
  }
}

/** 심부름 매칭 알림음 — `public/audio/tts/ilkkun4.mp3` */
function resolveErrandMatchedMp3Url(): string {
  if (typeof window === 'undefined') return '/audio/tts/ilkkun4.mp3';
  const base = viteBasePath();
  try {
    return new URL(`audio/tts/ilkkun4.mp3`, `${window.location.origin}${base}`).href;
  } catch {
    return `${window.location.origin}${base}audio/tts/ilkkun4.mp3`;
  }
}

let messageAudio: HTMLAudioElement | null = null;
let errandMatchedAudio: HTMLAudioElement | null = null;

/** 회원 수신 알림음 — `public/audio/tts/Message11.mp3` */
export function playIncomingMessageMp3(): void {
  try {
    const src = resolveMessageMp3Url();
    if (!messageAudio) {
      messageAudio = new Audio(src);
      messageAudio.preload = 'auto';
    }
    messageAudio.src = src;
    messageAudio.pause();
    messageAudio.currentTime = 0;
    void messageAudio.play().catch(() => {});
  } catch {
    /* ignore */
  }
}

/** 심부름 매칭 성사 — 등록자에게 음성 메시지(`ilkkun4.mp3`) */
export function playErrandMatchedMp3(): void {
  try {
    const src = resolveErrandMatchedMp3Url();
    if (!errandMatchedAudio) {
      errandMatchedAudio = new Audio(src);
      errandMatchedAudio.preload = 'auto';
    }
    errandMatchedAudio.src = src;
    errandMatchedAudio.pause();
    errandMatchedAudio.currentTime = 0;
    void errandMatchedAudio.play().catch(() => {});
  } catch {
    /* ignore */
  }
}

export type PushLocalOptions = {
  title?: string;
  emoji?: string;
  body: string;
  /** 알림 탭 시 이동 대상 */
  target?: 'notice' | 'tradeChat' | 'guinMatch';
  /** 회원 1:1 방 키 — 탭 시 해당 메뉴 채팅방으로 라우팅 */
  roomKey?: string | null;
  /** member=메뉴 1:1, admin=운영관리자 상담 */
  channel?: ChatNotificationChannel;
};

function resolvePushChatChannel(
  roomKey?: string | null,
  title?: string,
  channel?: ChatNotificationChannel,
): ChatNotificationChannel {
  if (channel === 'member' || channel === 'admin') return channel;
  const rk = String(roomKey || '').trim();
  if (rk && isMemberTradeChatRoomKey(rk)) return 'member';
  if (rk && isAdminSupportNotificationRoomKey(rk)) return 'admin';
  if (String(title || '').trim() === '운영관리자') return 'admin';
  return rk ? 'member' : 'admin';
}

/** 네이티브 LocalNotifications 채널 — 채팅음(message11) */
const NATIVE_CHAT_CHANNEL = 'ilkkun_chat';
let nativeChannelReady = false;
let nativeNotifId = 1;

async function ensureNativeChatChannel(): Promise<void> {
  if (nativeChannelReady) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.createChannel({
      id: NATIVE_CHAT_CHANNEL,
      name: '일꾼 채팅',
      description: '채팅·운영관리자 메시지 알림',
      importance: 5,
      visibility: 1,
      sound: 'message11.mp3',
      vibration: true,
      lights: true,
    });
    nativeChannelReady = true;
  } catch {
    /* 채널 생성 실패해도 알림은 기본 채널로 시도 */
  }
}

/** APK 시스템 알림창 — 권한 확인 후 즉시 표시 */
async function showNativeLocalNotification(
  title: string,
  body: string,
  target: 'notice' | 'tradeChat' | 'guinMatch',
  opts?: { roomKey?: string | null; channel?: ChatNotificationChannel },
): Promise<void> {
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    /** 표시만 — 권한 요청은 setup/requestPermission 경로에서 1회만 */
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;

    await ensureNativeChatChannel();
    await ensureLocalNotificationTapRouter();

    const id = (nativeNotifId = (nativeNotifId % 2147483000) + 1);
    await LocalNotifications.schedule({
      notifications: [
        {
          id,
          title,
          body,
          channelId: NATIVE_CHAT_CHANNEL,
          smallIcon: 'ic_launcher',
          largeIcon: 'ic_launcher',
          sound: 'message11.mp3',
          extra: {
            target,
            ...(opts?.roomKey ? { roomKey: String(opts.roomKey) } : {}),
            ...(opts?.channel ? { channel: opts.channel } : {}),
          },
        },
      ],
    });
  } catch (e) {
    console.warn('[push] native local notification failed', e);
  }
}

/** Android POST_NOTIFICATIONS 는 Local·Push 플러그인이 공유 — 동시/연속 요청 시 OS 창이 2번 뜸 */
let nativeNotifPermInFlight: Promise<NotificationPermissionState> | null = null;

async function requestNativeNotificationPermissionOnce(): Promise<NotificationPermissionState> {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const { PushNotifications } = await import('@capacitor/push-notifications');

  let local = await LocalNotifications.checkPermissions().catch(() => ({ display: 'prompt' as const }));
  let push = await PushNotifications.checkPermissions().catch(() => ({ receive: 'prompt' as const }));

  if (local.display === 'granted' || push.receive === 'granted') {
    await ensureNativeChatChannel();
    await ensureLocalNotificationTapRouter();
    return 'granted';
  }
  if (local.display === 'denied' || push.receive === 'denied') {
    return 'denied';
  }

  /**
   * OS 동의 창은 1회만 — LocalNotifications 로 POST_NOTIFICATIONS 요청.
   * (PushNotifications.requestPermissions 를 이어서 호출하면 동일 권한이 다시 뜸)
   */
  const needsLocalPrompt =
    local.display === 'prompt' || local.display === 'prompt-with-rationale';
  if (needsLocalPrompt) {
    local = await LocalNotifications.requestPermissions();
  } else if (push.receive === 'prompt') {
    push = await PushNotifications.requestPermissions();
  }

  local = await LocalNotifications.checkPermissions().catch(() => local);
  push = await PushNotifications.checkPermissions().catch(() => push);

  if (local.display === 'granted' || push.receive === 'granted') {
    await ensureNativeChatChannel();
    await ensureLocalNotificationTapRouter();
    return 'granted';
  }
  if (local.display === 'denied' || push.receive === 'denied') return 'denied';
  return 'default';
}

export const pushService = {
  /**
   * 알림 권한 요청.
   * — APK: LocalNotifications / PushNotifications 중 1회만 OS 창 (POST_NOTIFICATIONS 공유)
   *   register()/FCM 은 isNativeFcmEnabled() 일 때만 subscribePush 에서 호출
   * — 웹/PWA: Notification.requestPermission
   */
  requestPermission: async (): Promise<NotificationPermissionState> => {
    try {
      if (safeCapacitorIsNativeAppShell()) {
        if (nativeNotifPermInFlight) return nativeNotifPermInFlight;
        nativeNotifPermInFlight = requestNativeNotificationPermissionOnce().finally(() => {
          nativeNotifPermInFlight = null;
        });
        return nativeNotifPermInFlight;
      }
      if (!('Notification' in window)) return 'denied';
      return await Notification.requestPermission();
    } catch (e) {
      console.warn('[push] requestPermission', e);
      return 'denied';
    }
  },

  /**
   * 로컬 푸시(브라우저 Notification).
   *
   * 모든 푸시 알림에 공통 적용되는 규약:
   *   1) 좌측(또는 상단) 큰 로고 = `icons/ilkkun-push-logo.png` (Android system 자동 축소, 깨짐 없음)
   *   2) 상태바 작은 뱃지 = 동일 로고
   *   3) 본문 텍스트 앞에 `[일꾼]` 브랜드 태그 + 이모지 prepend
   *   4) `image` 필드(대형 미리보기)도 동일 로고 — 알림 펼침 시 로고가 크게 한 번 더 노출
   * 탭 시: `public/sw.js` 의 `notificationclick` → `ILKKUN_OPEN_VIEW` 또는 `?openNotice=1` 로 앱 진입.
   */
  showLocalNotification: (titleOrOpts: string | PushLocalOptions, body?: string) => {
    let title = DEFAULT_TITLE;
    let displayBody: string;
    let target: 'notice' | 'tradeChat' | 'guinMatch' = 'notice';
    let roomKey: string | null = null;
    let channel: ChatNotificationChannel = 'admin';

    if (typeof titleOrOpts === 'object') {
      title = titleOrOpts.title?.trim() || DEFAULT_TITLE;
      const em = titleOrOpts.emoji?.trim() || DEFAULT_EMOJI;
      const line = String(titleOrOpts.body || '').trim() || '새 알림이 있습니다.';
      displayBody = `${BRAND_TAG} ${em} ${line}`.replace(/\s+/g, ' ').trim();
      if (titleOrOpts.target === 'tradeChat') target = 'tradeChat';
      if (titleOrOpts.target === 'guinMatch') target = 'guinMatch';
      roomKey = String(titleOrOpts.roomKey || '').trim() || null;
      channel = resolvePushChatChannel(roomKey, title, titleOrOpts.channel);
    } else {
      title = titleOrOpts?.trim() || DEFAULT_TITLE;
      const line = String(body || '').trim() || '새 알림이 있습니다.';
      displayBody = `${BRAND_TAG} ${DEFAULT_EMOJI} ${line}`.replace(/\s+/g, ' ').trim();
    }

    const notifyData = {
      target,
      ...(roomKey ? { roomKey } : {}),
      channel,
    };

    // APK(네이티브): @capacitor/local-notifications 로 실제 시스템 알림창 표시
    if (safeCapacitorIsNativeAppShell()) {
      void showNativeLocalNotification(title, displayBody, target, { roomKey, channel });
      return;
    }

    if (!('Notification' in window)) return;

    /** Android·웹 공통: 동일 로고를 small/large/badge/image 4종 슬롯에 모두 매핑 → 어떤 OS·런처에서도 로고가 본문 앞에 노출 */
    const icon = resolvePushIconUrl('ilkkun-push-logo.png');
    /** 펼친 알림의 대형 미리보기 이미지 — 가능하면 512px 사용 (Android 13+ Chrome) */
    const image = resolvePushIconUrl('ilkkun-push-logo.png');
    const data = notifyData;

    if (Notification.permission === 'granted') {
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        void navigator.serviceWorker.ready.then((registration) => {
          void registration.showNotification(title, {
            body: displayBody,
            icon,
            badge: icon,
            image,
            vibrate: [200, 100, 200],
            data,
            tag: target === 'tradeChat' ? 'ilkkun-chat-message' : 'ilkkun-notice',
            renotify: true,
          } as NotificationOptions);
        });
      } else {
        try {
          new Notification(title, {
            body: displayBody,
            icon,
            data,
            tag: target === 'tradeChat' ? 'ilkkun-chat-message' : 'ilkkun-notice',
          } as NotificationOptions);
        } catch {
          /* ignore */
        }
      }
    }
  },

  subscribePush: async (_vapidPublicKey: string) => {
    if (!safeCapacitorIsNativeAppShell()) return null;
    try {
      const { isNativeFirebaseReady } = await import('./ilkkunFcmNative');
      const ready = await isNativeFirebaseReady();
      if (!ready) {
        console.warn(
          '[push] Firebase not initialized — skip PushNotifications.register() (need google-services.json)',
        );
        return null;
      }
      /** env 게이트는 보조 — Firebase ready 이면 register 허용 */
      if (!isNativeFcmEnabled()) {
        console.info(
          '[push] VITE_FCM_ENABLED≠1 but Firebase ready — proceeding with register for AI push',
        );
      }
      const { PushNotifications } = await import('@capacitor/push-notifications');
      let permStatus = await PushNotifications.checkPermissions();
      /** LocalNotifications 로 이미 허용된 경우 Push 쪽도 재요청하지 않음(이중 OS 창 방지) */
      if (permStatus.receive !== 'granted') {
        try {
          const { LocalNotifications } = await import('@capacitor/local-notifications');
          const lp = await LocalNotifications.checkPermissions();
          if (lp.display === 'granted') {
            permStatus = { receive: 'granted' };
          }
        } catch {
          /* ignore */
        }
      }
      if (permStatus.receive === 'prompt') {
        const once = await pushService.requestPermission();
        if (once !== 'granted') {
          console.info('[push] notification permission not granted — skip FCM register');
          return null;
        }
        permStatus = await PushNotifications.checkPermissions();
      }
      if (permStatus.receive !== 'granted') {
        try {
          const { LocalNotifications } = await import('@capacitor/local-notifications');
          const lp = await LocalNotifications.checkPermissions();
          if (lp.display !== 'granted') {
            console.info('[push] notification permission not granted — skip FCM register');
            return null;
          }
        } catch {
          console.info('[push] notification permission not granted — skip FCM register');
          return null;
        }
      }

      try {
        await PushNotifications.createChannel({
          id: 'ilkkun_chat',
          name: '일꾼 채팅',
          description: '채팅·운영관리자 메시지 알림',
          importance: 5,
          visibility: 1,
          sound: 'default',
          vibration: true,
        });
      } catch {
        /* channel already exists / iOS */
      }

      await PushNotifications.register();
    } catch (e) {
      console.warn(
        '[push] FCM register failed (google-services.json / Firebase 설정 확인):',
        e,
      );
    }
    return null;
  },

  unsubscribePush: async () => {
    return;
  },
};

const recentIncomingDing = new Set<string>();

/**
 * 동일 메시지에 대해 BroadcastChannel·폴링이 중복 호출돼도 음성·푸시는 한 번만.
 * 해당 채팅방을 보고 있을 때(앱 visible)는 생략 — 그 외·백그라운드는 무조건 알림.
 */
export function notifyMemberIncomingMessage(
  messageId: string,
  opts: { bodyLine?: string; title?: string; roomKey?: string | null } = {},
): void {
  if (!messageId || recentIncomingDing.has(messageId)) return;
  if (shouldSuppressChatNotifyForRoom(opts.roomKey)) return;
  recentIncomingDing.add(messageId);
  window.setTimeout(() => recentIncomingDing.delete(messageId), 5000);
  playIncomingMessageMp3();
  const rk = String(opts.roomKey || '').trim() || null;
  const channel = resolvePushChatChannel(rk, opts.title, undefined);
  pushService.showLocalNotification({
    title: opts.title?.trim() || '일꾼',
    emoji: '💬',
    body: opts.bodyLine?.trim() || INCOMING_MESSAGE_BODY,
    target: 'tradeChat',
    roomKey: rk,
    channel,
  });
}

const recentReminderDing = new Set<string>();

/**
 * 미확인 메시지 3분 후 재알림 — Message11.mp3 + "새로운 메세지가 있습니다".
 * dedupKey 로 동일 방·동일 틱 중복 방지.
 */
export function notifyUnreadMessageReminder(
  dedupKey: string,
  opts: { roomKey?: string | null } = {},
): void {
  const key = String(dedupKey || '').trim() || `remind_${Date.now()}`;
  if (recentReminderDing.has(key)) return;
  if (shouldSuppressChatNotifyForRoom(opts.roomKey)) return;
  recentReminderDing.add(key);
  window.setTimeout(() => recentReminderDing.delete(key), 10_000);
  playIncomingMessageMp3();
  const rk = String(opts.roomKey || '').trim() || null;
  pushService.showLocalNotification({
    title: '일꾼',
    emoji: '💬',
    body: INCOMING_MESSAGE_BODY,
    target: 'tradeChat',
    roomKey: rk,
    channel: resolvePushChatChannel(rk, '일꾼', undefined),
  });
}

const recentErrandMatchedDing = new Set<string>();

/**
 * 심부름 매칭 성사 — 등록자(또는 동일 사용자가 들고 있는 같은 기기) 측에서
 * `ilkkun4.mp3` 음성 메시지 + 푸시 알림문자 1회 출력.
 * 동일 매칭 키(`접수번호` 또는 `진행내역 id`) 중복 호출 시 5초간 dedup.
 */
export function notifyPosterErrandMatched(
  matchKey: string,
  opts: { bodyLine: string; title?: string } = { bodyLine: '' },
): void {
  if (!matchKey || recentErrandMatchedDing.has(matchKey)) return;
  recentErrandMatchedDing.add(matchKey);
  window.setTimeout(() => recentErrandMatchedDing.delete(matchKey), 5000);
  playErrandMatchedMp3();
  pushService.showLocalNotification({
    title: opts.title?.trim() || `${ERRAND_CATEGORY_CANONICAL} 매칭`,
    emoji: '🤝',
    body: opts.bodyLine.trim() || `${ERRAND_CATEGORY_CANONICAL} 매칭이 성사되었습니다.`,
  });
}
