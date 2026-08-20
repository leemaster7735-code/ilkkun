
import { AdminGrade, AppView } from '../../types';
import type { MobilePageKey } from '../../components/mobile/registry/mobilePageRegistry';

export type ConfigEnvelope<T> = {
  id: string;
  version: number;
  updatedAt: number; // epoch ms
  data: T;
};

// ---------------- Admin (PC) ----------------

export type AdminSidebarItemStylePreset = 'dashboard' | 'live_matching' | 'default';

export type AdminSidebarItemData = {
  /** Stable ID (doc id suffix) */
  id: string;
  /** What the user sees */
  label: string;
  /** Internal routing key used by AdminDashboard reducer */
  tabKey: string;
  /** lucide-react icon name (curated set) */
  iconName: AdminIconName;
  /** visibility */
  enabled: boolean;
  /** Styling preset to keep design consistent */
  stylePreset?: AdminSidebarItemStylePreset;
  /** Optional permission gate */
  minGrade?: AdminGrade;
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
  schema: 1;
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
  | 'Menu';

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
  | 'Building2'
  | 'Archive'
  | 'MessageCircle'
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
