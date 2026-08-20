import { pushService, PUSH_ICON_ROCKET } from './pushService';

const TITLE = '🚀 일꾼';

/** 반려(보류) 시 기본 안내 (관리자 입력 사유가 있으면 본문에 포함) */
export const MEMBER_SIGNUP_REJECT_PUSH_BODY =
  '가입 신청이 보류(반려)되었습니다. 사유를 확인한 뒤 필요 시 다시 가입 신청해 주세요.';

/** 승인 완료 시 — 로켓 아이콘은 `PUSH_ICON_ROCKET` 으로 표시 */
export const MEMBER_SIGNUP_APPROVE_PUSH_BODY =
  '가입신청이 완료 되었습니다. 가입해 주셔서 감사합니다';

async function ensureNotificationPermission(): Promise<void> {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission === 'default') {
    await Notification.requestPermission();
  }
}

export async function notifyMemberSignupRejectedPush(adminReason?: string): Promise<void> {
  await ensureNotificationPermission();
  const body = adminReason?.trim()
    ? `${MEMBER_SIGNUP_REJECT_PUSH_BODY}\n\n사유: ${adminReason.trim()}`
    : MEMBER_SIGNUP_REJECT_PUSH_BODY;
  pushService.showLocalNotification(TITLE, body, undefined, PUSH_ICON_ROCKET);
}

export async function notifyMemberSignupApprovedPush(): Promise<void> {
  await ensureNotificationPermission();
  pushService.showLocalNotification(TITLE, MEMBER_SIGNUP_APPROVE_PUSH_BODY, undefined, PUSH_ICON_ROCKET);
}
