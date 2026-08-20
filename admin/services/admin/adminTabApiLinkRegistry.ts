/**
 * PC 관리자 사이드바·페이지별 Node API 연동 여부(설정 + 해당 메뉴 구현 상태).
 * — `VITE_ADMIN_API_BASE_URL` 등으로 `getMemberAdminApiBase()` 가 비어 있으면 전체 비연동으로 본다.
 * — 일부 메뉴는 UI만 있고 API 미구현 → 항상 비연동.
 */
import { isMemberSignupApiEnabled } from './memberSignupApi';

/** Node 관리자 API와 아직 연결되지 않은(준비 중·로컬 전용) 탭 */
const API_NOT_WIRED_TABS = new Set<string>(['branch_mgmt']);

export function isAdminTabApiLinked(tabKey: string): boolean {
  if (API_NOT_WIRED_TABS.has(tabKey)) return false;
  return isMemberSignupApiEnabled();
}

export function adminTabApiLinkTitle(tabKey: string): string {
  return isAdminTabApiLinked(tabKey) ? 'API 연동 중' : 'API 비연동(로컬 또는 준비 중)';
}
