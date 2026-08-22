import { sendFcmToLoginIds } from '../fcmPush.mjs';

const GUIN_MATCH_PUSH_TARGET = 'guinMatch';
const GUIN_MATCH_REQUESTED = 'guin_match_requested';
const GUIN_MATCH_CANCELLED = 'guin_match_cancelled';

function normalizeLoginId(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeLoginIds(values) {
  return [...new Set((values || []).map(normalizeLoginId).filter(Boolean))];
}

function buildPushData(kind, { originId, matchHistoryId }) {
  return {
    target: GUIN_MATCH_PUSH_TARGET,
    kind,
    menuKey: 'guin',
    originId: String(originId || '').trim(),
    matchHistoryId: String(matchHistoryId || '').trim(),
  };
}

export function buildGuinMatchRequestedPush({
  ownerLoginId,
  applicantLoginId,
  originId,
  matchHistoryId,
}) {
  const ownerUid = normalizeLoginId(ownerLoginId);
  const applicantUid = normalizeLoginId(applicantLoginId);
  if (!ownerUid || ownerUid === applicantUid) return null;

  return {
    loginIds: [ownerUid],
    payload: {
      title: '구인매칭 신청',
      body: '새로운 구인매칭 신청이 도착했습니다.',
      data: buildPushData(GUIN_MATCH_REQUESTED, { originId, matchHistoryId }),
    },
  };
}

export function resolveGuinMatchCancelRecipient({
  cancelledByLoginId,
  ownerLoginId,
  ownerLoginIds = [],
  applicantLoginId,
  applicantLoginIds = [],
}) {
  const cancelledByUid = normalizeLoginId(cancelledByLoginId);
  const owners = normalizeLoginIds([ownerLoginId, ...ownerLoginIds]);
  const applicants = normalizeLoginIds([applicantLoginId, ...applicantLoginIds]);
  const ownerUid = owners[0] || '';
  const applicantUid = applicants[0] || '';
  if (
    !cancelledByUid ||
    !ownerUid ||
    !applicantUid ||
    owners.some((owner) => applicants.includes(owner))
  ) {
    return '';
  }
  if (owners.includes(cancelledByUid)) return applicantUid;
  if (applicants.includes(cancelledByUid)) return ownerUid;
  return '';
}

export function buildGuinMatchCancelledPush({
  cancelledByLoginId,
  ownerLoginId,
  ownerLoginIds,
  applicantLoginId,
  applicantLoginIds,
  originId,
  matchHistoryId,
}) {
  const recipient = resolveGuinMatchCancelRecipient({
    cancelledByLoginId,
    ownerLoginId,
    ownerLoginIds,
    applicantLoginId,
    applicantLoginIds,
  });
  if (!recipient) return null;

  return {
    loginIds: [recipient],
    payload: {
      title: '구인매칭 취소',
      body: '상대방이 구인매칭을 취소했습니다.',
      data: buildPushData(GUIN_MATCH_CANCELLED, { originId, matchHistoryId }),
    },
  };
}

function sendGuinMatchPushAsync(command, eventLabel) {
  if (!command) return;
  void sendFcmToLoginIds(command.loginIds, command.payload)
    .then((result) => {
      if (result?.skipped || result?.noTokens) return;
      if (result?.sent || result?.failed) {
        console.info(
          `[fcm] ${eventLabel} loginIds=${command.loginIds.join(',')} sent=${result.sent || 0} failed=${result.failed || 0}`,
        );
      }
    })
    .catch((error) => {
      console.warn(`[fcm] ${eventLabel} failed`, error?.message || error);
    });
}

export function notifyGuinMatchRequestedAsync(input) {
  sendGuinMatchPushAsync(buildGuinMatchRequestedPush(input), GUIN_MATCH_REQUESTED);
}

export function notifyGuinMatchCancelledAsync(input) {
  sendGuinMatchPushAsync(buildGuinMatchCancelledPush(input), GUIN_MATCH_CANCELLED);
}
