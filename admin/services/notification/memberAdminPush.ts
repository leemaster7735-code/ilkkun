import { pushService } from './pushService';

/**
 * 회원 대상 관리 알림 — 제목에 🚀 접두, 아이콘은 로켓( pushService 기본값과 동일 ).
 * 실제 단말 FCM은 서버 연동 시 이 메시지 페이로드를 그대로 전송하면 됩니다.
 */
export function notifyMemberPush(title: string, body: string): void {
  pushService.showLocalNotification(`🚀 ${title}`, body);
}
