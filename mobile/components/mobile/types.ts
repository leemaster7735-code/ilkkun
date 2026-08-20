
import { AppView, UserRole, UserRegistrationData, AdminGrade } from '../../types';

export interface LoginViewProps {
  setCurrentView: (view: AppView) => void;
  setUserName: (name: string) => void;
  setAdminGrade?: (grade: AdminGrade) => void;
  setCurrentAdminId?: (id: string) => void;
}

export interface SignUpViewProps {
  setCurrentView: (view: AppView) => void;
  userRole: UserRole | null;
  onUserSignup?: (data: UserRegistrationData) => void;
}

export interface MobileDashboardProps {
  currentView?: AppView;
  setCurrentView: (view: AppView) => void;
  userName: string;
  onMenuClick: (title: string) => void;
  userRole: UserRole | null;
  showNotice: boolean;
  showMenu: boolean;
  toggleNotice: (open: boolean) => void;
  toggleMenu: (open: boolean) => void;
}

export interface SubPageViewProps {
  title: string;
  setCurrentView: (view: AppView) => void;
  onMenuClick?: (title: string) => void;
  userName: string;
  userRole: UserRole | null;
  currentView: AppView;
  showNotice: boolean;
  showMenu: boolean;
  toggleNotice: (open: boolean) => void;
  toggleMenu: (open: boolean) => void;
  /** 내 정보에서 수정 클릭 시 해당 등록 수정 모달 자동 오픈 */
  pendingEditItem?: { id: string | number; pageTitle: string } | null;
  clearPendingEditItem?: () => void;
  /** 부동산·폐업제품·상점임대 상세에서 채팅 탭으로 이동 */
  onOpenTradeChat?: (payload: { item: any; listPageTitle: string }) => void;
  /** 시스템 로그아웃 시 로컬 로그인 ID 등 정리 */
  onSystemLogout?: () => void;
}

export interface RoleSelectViewProps {
  setCurrentView: (view: AppView) => void;
  setUserRole: (role: UserRole) => void;
}
