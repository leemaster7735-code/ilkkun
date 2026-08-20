import { AdminGrade } from '../../types';

export enum AdminAction {
  VIEW = 'VIEW',
  EDIT = 'EDIT',
  DELETE = 'DELETE',
  SYSTEM_CONFIG = 'SYSTEM_CONFIG'
}

/**
 * 관리자 등급에 따른 권한 확인
 */
export const hasAdminPermission = (grade: AdminGrade | null, action: AdminAction): boolean => {
  if (!grade) return false;

  switch (grade) {
    case AdminGrade.A:
      return true; // Super Admin은 모든 권한 소유
    case AdminGrade.B:
      // Manager는 삭제 및 시스템 설정 불가
      return [AdminAction.VIEW, AdminAction.EDIT].includes(action);
    case AdminGrade.C:
      // Viewer는 오직 조회만 가능
      return action === AdminAction.VIEW;
    default:
      return false;
  }
};
