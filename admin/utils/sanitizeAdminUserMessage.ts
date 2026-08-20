/**
 * 관리자 UI 알림에 노출할 문자열에서 URL·호스트 형태를 제거합니다.
 */
export function sanitizeAdminUserVisibleMessage(input: string): string {
  let s = String(input ?? '').trim();
  if (!s) return '처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.';
  s = s.replace(/https?:\/\/[^\s)\]}"']+/gi, '');
  s = s.replace(/\b(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d{2,5})?(?:\/[^\s]*)?/gi, '');
  s = s.replace(/\s{2,}/g, ' ').trim();
  return s || '처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.';
}
