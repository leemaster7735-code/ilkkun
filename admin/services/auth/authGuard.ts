import { AdminGrade } from '../../types';

export enum AdminAction {
  VIEW = 'VIEW',
  EDIT = 'EDIT',
  DELETE = 'DELETE',
  SYSTEM_CONFIG = 'SYSTEM_CONFIG'
}

/**
 * 관리자 등급에 따른 권한 확인
 * A: 전부 / B: 삭제·시스템설정 제외 / C: 조회만
 */
export const hasAdminPermission = (grade: AdminGrade | null, action: AdminAction): boolean => {
  if (!grade) return false;

  switch (grade) {
    case AdminGrade.A:
      return true;
    case AdminGrade.B:
      return [AdminAction.VIEW, AdminAction.EDIT].includes(action);
    case AdminGrade.C:
      return action === AdminAction.VIEW;
    default:
      return false;
  }
};
