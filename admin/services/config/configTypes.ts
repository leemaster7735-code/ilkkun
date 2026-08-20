
import { AdminGrade, AppView } from '../../types';

// Admin-only build: avoid importing mobile registry; keep type loose
export type MobilePageKey = string;

export type ConfigEnvelope<T> = {
  id: string;
  version: number;
  updatedAt: number; // epoch ms
  data: T;
};

// ---------------- Admin (PC) ----------------

export type AdminSidebarItemStylePreset =
  | 'dashboard'
  | 'live_matching'
  | 'live_completed'
  | 'real_estate_info'
  | 'product_auction'
  | 'errand_info'
  | 'community_info'
  | 'chat_info'
  | 'chat_info_operator'
  | 'chat_info_member'
  | 'default';

export type AdminSidebarSubItemData = {
  /** Stable ID (config 저장 시 사용) */
  id: string;
  /** 화면 라벨 */
  label: string;
  /** AdminDashboard 라우팅 키 */
  tabKey: string;
  /** 등급 제한 */
  minGrade?: AdminGrade;
};

export type AdminSidebarItemData = {
  /** Stable ID (doc id suffix) */
  id: string;
  /** What the user sees */
  label: string;
  /** Internal routing key used by AdminDashboard reducer.
   *  `subItems` 가 있는 경우엔 헤더(대제목) 역할만 하며 클릭 시 기본 토글 + 첫 sub 으로 이동합니다. */
  tabKey: string;
  /** lucide-react icon name (curated set) */
  iconName: AdminIconName;
  /** visibility */
  enabled: boolean;
  /** Styling preset to keep design consistent */
  stylePreset?: AdminSidebarItemStylePreset;
  /** Optional permission gate */
  minGrade?: AdminGrade;
  /** 대제목 클릭 시 펼쳐지는 하부 메뉴(진행/완료 등). 비어 있으면 단일 항목으로 동작. */
  subItems?: AdminSidebarSubItemData[];
};

export type AdminSidebarGroupData = {
  id: string;
  label: string;
  iconName: AdminIconName;
  enabled: boolean;
  collapsible: boolean;
  itemIds: string[];
};

export type AdminSidebarSectionData =
  | {
      id: 'overview';
      title: string;
      type: 'items';
      enabled: boolean;
      itemIds: string[];
    }
  | {
      id: 'management';
      title: string;
      type: 'groups';
      enabled: boolean;
      groupIds: string[];
    };

export type AdminSidebarIndexData = {
  /** 2 = 부동산·상품판매 사이드바 라벨 개편 */
  schema: number;
  sections: AdminSidebarSectionData[];
};

export type AdminIconName =
  | 'LayoutDashboard'
  | 'Activity'
  | 'Users'
  | 'Settings'
  | 'Server'
  | 'Terminal'
  | 'ShieldCheck'
  | 'Wrench'
  | 'Megaphone'
  | 'ListOrdered'
  | 'Handshake'
  | 'Globe'
  | 'FileText'
  | 'Menu'
  | 'MapPin'
  | 'Bell'
  | 'CheckCircle'
  | 'Building2'
  | 'MessagesSquare'
  | 'MessageSquare'
  | 'LayoutGrid'
  | 'Archive'
  | 'Key'
  | 'HandHelping'
  | 'DollarSign'
  | 'UserMinus'
  | 'Wallet'
  | 'History';

// ---------------- Mobile ----------------

export type MobilePalette =
  | 'blue'
  | 'cyan'
  | 'emerald'
  | 'orange'
  | 'green'
  | 'purple'
  | 'rose'
  | 'yellow'
  | 'indigo'
  | 'slate'
  | 'amber';

export type MobileDashboardItemData = {
  id: string;
  label: string;
  /** Stable target route */
  targetPageKey: MobilePageKey | 'coming_soon';
  /** lucide-react icon */
  iconName: MobileIconName;
  palette: MobilePalette;
  enabled: boolean;
  rotateIcon?: boolean;
};

export type MobileDashboardIndexData = {
  schema: 1;
  itemIds: string[];
  /** Keep the original 12-grid feel */
  gridSlots: number;
};

export type MobileSideMenuItemData = {
  id: string;
  label: string;
  targetView: AppView;
  iconName: MobileIconName;
  palette: MobileSidePalette;
  enabled: boolean;
};

export type MobileSideMenuIndexData = {
  schema: 1;
  itemIds: string[];
};

export type MobileSidePalette = 'cyan' | 'blue' | 'green' | 'purple' | 'amber' | 'slate';

export type MobileIconName =
  | 'UserPlus'
  | 'Search'
  | 'Banknote'
  | 'Clock'
  | 'CheckCircle'
  | 'ArrowRightLeft'
  | 'Archive'
  | 'Key'
  | 'MessageCircle'
  | 'HandHelping'
  | 'UtensilsCrossed'
  | 'Rocket'
  | 'Home'
  | 'User'
  | 'FileText'
  | 'CreditCard'
  | 'Bell'
  | 'Settings'
  | 'Menu';

// ---------------- Backup ----------------

export type ConfigBackup = {
  exportedAt: number;
  app: 'ilkkun';
  docs: Record<string, ConfigEnvelope<any>>;
};