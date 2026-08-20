import { AdminGrade, AppView } from '../../types';
import type {
  AdminSidebarIndexData,
  AdminSidebarGroupData,
  AdminSidebarItemData,
  MobileDashboardIndexData,
  MobileDashboardItemData,
  MobileSideMenuIndexData,
  MobileSideMenuItemData,
  ConfigEnvelope,
} from './configTypes';
import {
  DOC_ADMIN_SIDEBAR_INDEX,
  DOC_ADMIN_SIDEBAR_GROUP_PREFIX,
  DOC_ADMIN_SIDEBAR_ITEM_PREFIX,
  DOC_MOBILE_DASHBOARD_INDEX,
  DOC_MOBILE_DASHBOARD_ITEM_PREFIX,
  DOC_MOBILE_SIDEMENU_INDEX,
  DOC_MOBILE_SIDEMENU_ITEM_PREFIX,
} from './configKeys';
import { getDoc, setDoc } from './configStore';
import { MATCH_HISTORY_PAGE_TITLE } from '../../components/mobile/constants/matchHistoryPageTitle';

const now = () => Date.now();

export function makeEnvelope<T>(docId: string, data: T, version = 1): ConfigEnvelope<T> {
  return { id: docId, version, updatedAt: now(), data };
}

// ---------------- Admin defaults ----------------

export const DEFAULT_ADMIN_SIDEBAR_ITEMS: AdminSidebarItemData[] = [
  {
    id: 'dashboard',
    label: '대시보드',
    tabKey: 'dashboard',
    iconName: 'LayoutDashboard',
    enabled: true,
    stylePreset: 'dashboard',
  },
  {
    id: 'live_matching',
    label: '실시간 매칭',
    tabKey: 'live_matching',
    iconName: 'Activity',
    enabled: true,
    stylePreset: 'live_matching',
  },
  {
    id: 'new_members',
    label: '신규회원관리',
    tabKey: 'new_members',
    iconName: 'Users',
    enabled: true,
    stylePreset: 'default',
  },
  {
    id: 'all_members',
    label: '전체회원관리',
    tabKey: 'all_members',
    iconName: 'Users',
    enabled: true,
    stylePreset: 'default',
  },
  {
    id: 'branch_mgmt',
    label: '지점관리',
    tabKey: 'branch_mgmt',
    iconName: 'Wrench',
    enabled: true,
    stylePreset: 'default',
    minGrade: AdminGrade.B,
  },
  {
    id: 'admin_settings',
    label: '관리자모드',
    tabKey: 'admin_settings',
    iconName: 'ShieldCheck',
    enabled: true,
    stylePreset: 'default',
    minGrade: AdminGrade.A,
  },
  {
    id: 'env_settings',
    label: '광고관리',
    tabKey: 'env_settings',
    iconName: 'Megaphone',
    enabled: true,
    stylePreset: 'default',
    minGrade: AdminGrade.B,
  },
];

export const DEFAULT_ADMIN_SIDEBAR_GROUPS: AdminSidebarGroupData[] = [
  {
    id: 'member_group',
    label: '회원 관리',
    iconName: 'Users',
    enabled: true,
    collapsible: true,
    itemIds: ['new_members', 'all_members'],
  },
  {
    id: 'admin_group',
    label: '관리자설정',
    iconName: 'Settings',
    enabled: true,
    collapsible: true,
    itemIds: ['branch_mgmt', 'admin_settings', 'env_settings'],
  },
];

export const DEFAULT_ADMIN_SIDEBAR_INDEX: AdminSidebarIndexData = {
  schema: 1,
  sections: [
    {
      id: 'overview',
      title: 'Overview',
      type: 'items',
      enabled: true,
      itemIds: ['dashboard', 'live_matching'],
    },
    {
      id: 'management',
      title: 'Management',
      type: 'groups',
      enabled: true,
      groupIds: ['member_group', 'admin_group'],
    },
  ],
};

// ---------------- Mobile defaults ----------------

export const DEFAULT_MOBILE_DASHBOARD_ITEMS: MobileDashboardItemData[] = [
  { id: 'recruit', label: '구인', targetPageKey: 'recruit', iconName: 'UserPlus', palette: 'blue', enabled: true },
  { id: 'search', label: '구직', targetPageKey: 'search', iconName: 'Search', palette: 'cyan', enabled: true },
  { id: 'daily', label: '일당', targetPageKey: 'daily', iconName: 'Banknote', palette: 'emerald', enabled: true },
  { id: 'alba', label: '아르바이트', targetPageKey: 'alba', iconName: 'Clock', palette: 'orange', enabled: true },
  { id: 'match', label: MATCH_HISTORY_PAGE_TITLE, targetPageKey: 'match', iconName: 'CheckCircle', palette: 'green', enabled: true },
  { id: 'storeTransfer', label: '부동산', targetPageKey: 'storeTransfer', iconName: 'Building2', palette: 'purple', enabled: true },
  { id: 'closeout', label: '상품판매', targetPageKey: 'closeout', iconName: 'Archive', palette: 'rose', enabled: true },
  { id: 'community', label: '커뮤니티', targetPageKey: 'community', iconName: 'MessageCircle', palette: 'indigo', enabled: true },
  { id: 'coming1', label: '준비중', targetPageKey: 'coming_soon', iconName: 'Rocket', palette: 'slate', enabled: false, rotateIcon: true },
  { id: 'coming2', label: '준비중', targetPageKey: 'coming_soon', iconName: 'Rocket', palette: 'slate', enabled: false, rotateIcon: true },
  { id: 'coming3', label: '준비중', targetPageKey: 'coming_soon', iconName: 'Rocket', palette: 'slate', enabled: false, rotateIcon: true },
];

export const DEFAULT_MOBILE_DASHBOARD_INDEX: MobileDashboardIndexData = {
  schema: 1,
  itemIds: DEFAULT_MOBILE_DASHBOARD_ITEMS.map(i => i.id),
  gridSlots: 12,
};

export const DEFAULT_MOBILE_SIDEMENU_ITEMS: MobileSideMenuItemData[] = [
  { id: 'home', label: '홈으로', targetView: AppView.MOBILE_DASHBOARD, iconName: 'Home', palette: 'cyan', enabled: true },
  { id: 'myinfo', label: '내 정보', targetView: AppView.MOBILE_MY_INFO, iconName: 'User', palette: 'blue', enabled: true },
  { id: 'payment', label: '결재 관리', targetView: AppView.MOBILE_PAYMENT, iconName: 'CreditCard', palette: 'purple', enabled: true },
  { id: 'settings', label: '설정', targetView: AppView.MOBILE_SETTINGS, iconName: 'Settings', palette: 'slate', enabled: true },
  { id: 'history', label: '이용 내역', targetView: AppView.MOBILE_JOB_HISTORY, iconName: 'FileText', palette: 'green', enabled: true },
  { id: 'notice', label: '공지사항', targetView: AppView.MOBILE_NOTICE, iconName: 'Bell', palette: 'amber', enabled: true },
];

export const DEFAULT_MOBILE_SIDEMENU_INDEX: MobileSideMenuIndexData = {
  schema: 1,
  itemIds: DEFAULT_MOBILE_SIDEMENU_ITEMS.map(i => i.id),
};

// ---------------- Ensure defaults ----------------

/** DB/API 없이도 메뉴 기본값으로 첫 화면이 나오도록, 예외 시에도 throw 하지 않음 */
export function ensureMenuDefaults(scope: 'all' | 'mobile' | 'admin' = 'all'): void {
  try {
    const wantAdmin = scope === 'all' || scope === 'admin';
    const wantMobile = scope === 'all' || scope === 'mobile';

    if (wantAdmin) {
      if (!getDoc<AdminSidebarIndexData>(DOC_ADMIN_SIDEBAR_INDEX)) {
        setDoc(DOC_ADMIN_SIDEBAR_INDEX, makeEnvelope(DOC_ADMIN_SIDEBAR_INDEX, DEFAULT_ADMIN_SIDEBAR_INDEX));
      }
      for (const item of DEFAULT_ADMIN_SIDEBAR_ITEMS) {
        const id = `${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}${item.id}`;
        if (!getDoc<AdminSidebarItemData>(id)) {
          setDoc(id, makeEnvelope(id, item));
        }
      }
      for (const group of DEFAULT_ADMIN_SIDEBAR_GROUPS) {
        const id = `${DOC_ADMIN_SIDEBAR_GROUP_PREFIX}${group.id}`;
        if (!getDoc<AdminSidebarGroupData>(id)) {
          setDoc(id, makeEnvelope(id, group));
        }
      }
    }

    if (wantMobile) {
      if (!getDoc<MobileDashboardIndexData>(DOC_MOBILE_DASHBOARD_INDEX)) {
        setDoc(DOC_MOBILE_DASHBOARD_INDEX, makeEnvelope(DOC_MOBILE_DASHBOARD_INDEX, DEFAULT_MOBILE_DASHBOARD_INDEX));
      }
      for (const item of DEFAULT_MOBILE_DASHBOARD_ITEMS) {
        const id = `${DOC_MOBILE_DASHBOARD_ITEM_PREFIX}${item.id}`;
        if (!getDoc<MobileDashboardItemData>(id)) {
          setDoc(id, makeEnvelope(id, item));
        }
      }
      if (!getDoc<MobileSideMenuIndexData>(DOC_MOBILE_SIDEMENU_INDEX)) {
        setDoc(DOC_MOBILE_SIDEMENU_INDEX, makeEnvelope(DOC_MOBILE_SIDEMENU_INDEX, DEFAULT_MOBILE_SIDEMENU_INDEX));
      }
      for (const item of DEFAULT_MOBILE_SIDEMENU_ITEMS) {
        const id = `${DOC_MOBILE_SIDEMENU_ITEM_PREFIX}${item.id}`;
        if (!getDoc<MobileSideMenuItemData>(id)) {
          setDoc(id, makeEnvelope(id, item));
        }
      }
    }
  } catch {
    // localStorage 비활성/만료 등으로 실패해도 기본 UI는 표시되도록
  }
}
