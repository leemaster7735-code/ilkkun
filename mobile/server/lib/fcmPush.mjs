/**
 * Firebase Cloud Messaging — 앱 완전 종료 후에도 채팅 알림 발송.
 *
 * 환경변수 (택1):
 *  - FIREBASE_SERVICE_ACCOUNT_JSON  — 서비스 계정 JSON 한 줄
 *  - FIREBASE_SERVICE_ACCOUNT_PATH  — 서비스 계정 JSON 파일 경로
 *  - GOOGLE_APPLICATION_CREDENTIALS — 동일 (Google 표준)
 *
 * 선택:
 *  - ILKKUN_PUBLIC_BASE_URL / ILKKUN_FCM_ICON_URL — 알림 이미지 URL
 *  - ILKKUN_FCM_DISABLED=1 — 발송 끄기
 */
import { createMemberPushTokenStore } from './memberPushTokenStore.mjs';

const CHAT_TITLE = '일꾼';
const CHAT_BODY = '새로운 메세지가 있습니다';

let messaging = null;
let initTried = false;
let tokenStore = null;

function publicBaseUrl() {
  const raw = String(process.env.ILKKUN_PUBLIC_BASE_URL || process.env.ILKKUN_FCM_ICON_BASE || '')
    .trim()
    .replace(/\/+$/, '');
  return raw || 'https://ilkkun.store';
}

function chatIconUrl() {
  const explicit = String(process.env.ILKKUN_FCM_ICON_URL || '').trim();
  if (explicit) return explicit;
  return `${publicBaseUrl()}/icons/ilkkun-push-logo.png`;
}

function isFcmDisabled() {
  return String(process.env.ILKKUN_FCM_DISABLED || '').trim() === '1';
}

/**
 * @param {{ dataDir: string, getPostgresPool: () => unknown, isPostgres: () => boolean }} opts
 */
export function initFcmPush(opts) {
  if (!tokenStore) {
    tokenStore = createMemberPushTokenStore(opts);
  }
  return tokenStore;
}

export function getMemberPushTokenStore() {
  return tokenStore;
}

async function getMessaging() {
  if (isFcmDisabled()) return null;
  if (messaging) return messaging;
  if (initTried) return null;
  initTried = true;
  try {
    const admin = await import('firebase-admin');
    const mod = admin.default || admin;
    if (!mod.apps?.length) {
      let credential;
      const jsonRaw = String(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
      const pathRaw = String(
        process.env.FIREBASE_SERVICE_ACCOUNT_PATH || process.env.GOOGLE_APPLICATION_CREDENTIALS || '',
      ).trim();
      if (jsonRaw) {
        const parsed = JSON.parse(jsonRaw);
        credential = mod.credential.cert(parsed);
      } else if (pathRaw) {
        const { readFileSync } = await import('node:fs');
        const parsed = JSON.parse(readFileSync(pathRaw, 'utf8'));
        credential = mod.credential.cert(parsed);
      } else {
        console.info(
          '[fcm] credentials missing — set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_SERVICE_ACCOUNT_PATH (push disabled)',
        );
        return null;
      }
      mod.initializeApp({ credential });
    }
    messaging = mod.messaging();
    console.info('[fcm] firebase-admin messaging ready');
    return messaging;
  } catch (e) {
    console.warn('[fcm] init failed', e?.message || e);
    return null;
  }
}

/**
 * @param {string[]} tokens
 * @param {{ data?: Record<string, string> }} payload
 */
export async function sendFcmDataOnlyToTokens(tokens, payload = {}) {
  const list = [...new Set((tokens || []).map((t) => String(t || '').trim()).filter(Boolean))];
  if (!list.length) return { sent: 0, failed: 0 };
  const msgApi = await getMessaging();
  if (!msgApi) {
    console.warn(
      '[fcm] data-only send skipped — Firebase credentials missing or ILKKUN_FCM_DISABLED=1',
    );
    return { sent: 0, failed: 0, skipped: true };
  }

  const data = {};
  if (payload.data && typeof payload.data === 'object') {
    for (const [k, v] of Object.entries(payload.data)) {
      if (v == null) continue;
      data[String(k)] = String(v);
    }
  }

  const message = {
    tokens: list,
    data,
    android: {
      priority: 'high',
    },
    apns: {
      headers: {
        'apns-priority': '10',
      },
      payload: {
        aps: {
          'content-available': 1,
        },
      },
    },
  };

  try {
    const res = await msgApi.sendEachForMulticast(message);
    const invalid = [];
    const failCodes = [];
    if (Array.isArray(res.responses)) {
      res.responses.forEach((r, i) => {
        if (r.success) return;
        const code = String(r.error?.code || r.error?.message || 'unknown');
        failCodes.push(code);
        if (
          code.includes('registration-token-not-registered') ||
          code.includes('invalid-registration-token') ||
          code.includes('invalid-argument')
        ) {
          invalid.push(list[i]);
        }
      });
    }
    if (invalid.length && tokenStore) {
      for (const t of invalid) {
        void tokenStore.removeTokenEverywhere(t).catch(() => {});
      }
      console.warn('[fcm] data-only pruned invalid tokens', { count: invalid.length });
    }
    if ((res.failureCount || 0) > 0) {
      console.warn('[fcm] data-only partial/fail', {
        sent: res.successCount || 0,
        failed: res.failureCount || 0,
        codes: failCodes.slice(0, 5),
      });
    }
    return {
      sent: res.successCount || 0,
      failed: res.failureCount || 0,
      invalid: invalid.length,
    };
  } catch (e) {
    console.warn('[fcm] sendFcmDataOnlyToTokens', e?.message || e);
    return { sent: 0, failed: list.length, error: String(e?.message || e) };
  }
}

/**
 * AI 배차 제안 — Data-only FCM (Notification 없음 → Native fullScreenIntent).
 * @param {string[]} loginIds
 * @param {Record<string, string>} data
 */
export async function sendErrandAiProposalDataPush(loginIds, data = {}) {
  if (!tokenStore) {
    console.warn('[fcm] token store not initialized — call initFcmPush at boot');
    return { sent: 0, failed: 0, skipped: true, reason: 'token_store_missing' };
  }
  const ids = [...new Set((loginIds || []).map((x) => String(x || '').trim().toLowerCase()).filter(Boolean))];
  if (!ids.length) return { sent: 0, failed: 0 };
  const tokens = await tokenStore.listTokensForLoginIds(ids);
  if (!tokens.length) {
    console.warn('[fcm] errand AI proposal — no FCM tokens for drivers', {
      loginIds: ids,
      hint: 'client must POST /api/push/register after PushNotifications.register()',
    });
    return { sent: 0, failed: 0, noTokens: true, loginIds: ids };
  }

  const payload = {
    type: 'errand_ai_proposal',
    kind: 'errand_ai_proposal',
    target: 'errand_ai_proposal',
    ...data,
  };
  for (const k of Object.keys(payload)) {
    if (payload[k] == null) delete payload[k];
    else payload[k] = String(payload[k]);
  }

  const result = await sendFcmDataOnlyToTokens(tokens, { data: payload });
  console.info('[fcm] errand AI proposal push', {
    loginIds: ids,
    tokenCount: tokens.length,
    offerId: payload.offerId || null,
    listingId: payload.listingId || payload.jobId || null,
    sent: result?.sent || 0,
    failed: result?.failed || 0,
    skipped: !!result?.skipped,
    invalid: result?.invalid || 0,
    error: result?.error || null,
  });
  return { ...result, loginIds: ids, tokenCount: tokens.length };
}

/**
 * @param {string[]} tokens
 * @param {{ title?: string, body?: string, data?: Record<string, string> }} payload
 */
export async function sendFcmToTokens(tokens, payload = {}) {
  const list = [...new Set((tokens || []).map((t) => String(t || '').trim()).filter(Boolean))];
  if (!list.length) return { sent: 0, failed: 0 };
  const msgApi = await getMessaging();
  if (!msgApi) return { sent: 0, failed: 0, skipped: true };

  const title = String(payload.title || CHAT_TITLE).trim() || CHAT_TITLE;
  const body = String(payload.body || CHAT_BODY).trim() || CHAT_BODY;
  const data = {};
  if (payload.data && typeof payload.data === 'object') {
    for (const [k, v] of Object.entries(payload.data)) {
      if (v == null) continue;
      data[String(k)] = String(v);
    }
  }
  if (!data.target) data.target = 'tradeChat';

  const icon = chatIconUrl();
  const webLink =
    data.target === 'guinMatch'
      ? `${publicBaseUrl()}/?openGuinMatch=1`
      : `${publicBaseUrl()}/?openTradeChat=1`;
  const message = {
    tokens: list,
    notification: {
      title,
      body,
      imageUrl: icon,
    },
    data,
    android: {
      priority: 'high',
      notification: {
        channelId: 'ilkkun_chat',
        sound: 'default',
        imageUrl: icon,
      },
    },
    apns: {
      payload: {
        aps: {
          sound: 'default',
          badge: 1,
        },
      },
      fcmOptions: {
        imageUrl: icon,
      },
    },
    webpush: {
      notification: {
        title,
        body,
        icon,
        data,
      },
      fcmOptions: {
        link: webLink,
      },
    },
  };

  try {
    const res = await msgApi.sendEachForMulticast(message);
    const invalid = [];
    if (Array.isArray(res.responses)) {
      res.responses.forEach((r, i) => {
        if (r.success) return;
        const code = r.error?.code || '';
        if (
          code.includes('registration-token-not-registered') ||
          code.includes('invalid-registration-token') ||
          code.includes('invalid-argument')
        ) {
          invalid.push(list[i]);
        }
      });
    }
    if (invalid.length && tokenStore) {
      for (const t of invalid) {
        void tokenStore.removeTokenEverywhere(t).catch(() => {});
      }
    }
    return {
      sent: res.successCount || 0,
      failed: res.failureCount || 0,
      invalid: invalid.length,
    };
  } catch (e) {
    console.warn('[fcm] sendEachForMulticast', e?.message || e);
    return { sent: 0, failed: list.length, error: String(e?.message || e) };
  }
}

/**
 * @param {string[]} loginIds
 * @param {{ title?: string, body?: string, data?: Record<string, string> }} payload
 */
export async function sendFcmToLoginIds(loginIds, payload = {}) {
  if (!tokenStore) {
    console.warn('[fcm] token store not initialized — call initFcmPush at boot');
    return { sent: 0, failed: 0, skipped: true };
  }
  const ids = [...new Set((loginIds || []).map((x) => String(x || '').trim().toLowerCase()).filter(Boolean))];
  if (!ids.length) return { sent: 0, failed: 0 };
  const tokens = await tokenStore.listTokensForLoginIds(ids);
  if (!tokens.length) return { sent: 0, failed: 0, noTokens: true };
  return sendFcmToTokens(tokens, payload);
}

/** 채팅 공통 페이로드 — 일꾼 로고 + "새로운 메세지가 있습니다" */
export function chatPushPayload(extraData = {}) {
  return {
    title: CHAT_TITLE,
    body: CHAT_BODY,
    data: {
      target: 'tradeChat',
      ...extraData,
    },
  };
}

/**
 * fire-and-forget — 라우트 응답을 막지 않음
 * @param {string[]} loginIds
 * @param {Record<string, string>} [extraData]
 */
export function notifyChatPushAsync(loginIds, extraData = {}) {
  void sendFcmToLoginIds(loginIds, chatPushPayload(extraData)).then((r) => {
    if (r?.skipped || r?.noTokens) return;
    if (r?.sent || r?.failed) {
      console.info(
        `[fcm] chat push loginIds=${(loginIds || []).join(',')} sent=${r.sent || 0} failed=${r.failed || 0}`,
      );
    }
  });
}
