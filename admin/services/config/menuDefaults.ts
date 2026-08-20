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
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import {
  DOC_ADMIN_SIDEBAR_INDEX,
  DOC_ADMIN_SIDEBAR_GROUP_PREFIX,
  DOC_ADMIN_SIDEBAR_ITEM_PREFIX,
  DOC_MOBILE_DASHBOARD_INDEX,
  DOC_MOBILE_DASHBOARD_ITEM_PREFIX,
  DOC_MOBILE_SIDEMENU_INDEX,
  DOC_MOBILE_SIDEMENU_ITEM_PREFIX,
} from './configKeys';
import { getDoc, setDoc, setDocSilent, removeDoc, removeDocSilent, listDocIds } from './configStore';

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
    label: '매칭정보',
    tabKey: 'live_matching',
    iconName: 'Activity',
    enabled: true,
    stylePreset: 'live_matching',
    subItems: [
      { id: 'live_matching_active', label: '실시간매칭', tabKey: 'live_matching' },
      { id: 'live_completed_sub', label: '매칭완료', tabKey: 'live_completed' },
    ],
  },
  {
    id: 'live_completed',
    label: '매칭완료',
    tabKey: 'live_completed',
    iconName: 'CheckCircle',
    enabled: false,
    stylePreset: 'live_completed',
  },
  {
    id: 'real_estate_info',
    label: '부동산',
    tabKey: 'real_estate_info',
    iconName: 'Building2',
    enabled: true,
    stylePreset: 'real_estate_info',
    subItems: [
      { id: 'store_transfer_listings', label: '부동산등록', tabKey: 'real_estate_info' },
      { id: 'store_transfer_completed', label: '부동산완료', tabKey: 'real_estate_completed' },
    ],
  },
  {
    id: 'product_auction',
    label: '상품판매',
    tabKey: 'product_auction',
    iconName: 'Archive',
    enabled: true,
    stylePreset: 'product_auction',
    subItems: [
      { id: 'product_sale_active', label: '상품판매등록', tabKey: 'product_auction' },
      { id: 'product_sale_completed', label: '상품판매완료', tabKey: 'product_auction_completed' },
    ],
  },
  {
    id: 'errand_info',
    label: ERRAND_CATEGORY_CANONICAL,
    tabKey: 'errand_info',
    iconName: 'HandHelping',
    enabled: true,
    stylePreset: 'errand_info',
    subItems: [
      { id: 'errand_active', label: `${ERRAND_CATEGORY_CANONICAL}진행정보`, tabKey: 'errand_info' },
      { id: 'errand_completed', label: `${ERRAND_CATEGORY_CANONICAL}완료정보`, tabKey: 'errand_completed' },
      { id: 'errand_unfilled', label: `${ERRAND_CATEGORY_CANONICAL}미체결`, tabKey: 'errand_unfilled' },
    ],
  },
  {
    id: 'community_info',
    label: '커뮤니티정보',
    tabKey: 'community_info',
    iconName: 'MessagesSquare',
    enabled: true,
    stylePreset: 'community_info',
  },
  {
    id: 'chat_info',
    label: '채팅정보',
    tabKey: 'chat_info_operator',
    iconName: 'MessageSquare',
    enabled: true,
    stylePreset: 'chat_info',
    subItems: [
      { id: 'chat_info_member', label: '개인채팅', tabKey: 'chat_info_member' },
      { id: 'chat_info_operator', label: '운영관리자채팅', tabKey: 'chat_info_operator' },
    ],
  },
  {
    id: 'realtime_monitoring',
    label: '실시간관제',
    tabKey: 'realtime_monitoring',
    iconName: 'MapPin',
    enabled: true,
    stylePreset: 'default',
  },
  {
    id: 'perf_dashboard',
    label: '성능모니터링',
    tabKey: 'perf_dashboard',
    iconName: 'Activity',
    enabled: true,
    stylePreset: 'default',
    minGrade: AdminGrade.B,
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
    id: 'withdrawn_members',
    label: '탈퇴회원',
    tabKey: 'withdrawn_members',
    iconName: 'UserMinus',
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
    id: 'worker_point_inout',
    label: '일꾼입출금(포인트)',
    tabKey: 'worker_point_inout',
    iconName: 'Wallet',
    enabled: true,
    stylePreset: 'default',
    minGrade: AdminGrade.B,
  },
  {
    id: 'worker_point_history',
    label: '일꾼입출금내역',
    tabKey: 'worker_point_history',
    iconName: 'History',
    enabled: true,
    stylePreset: 'default',
    minGrade: AdminGrade.B,
  },
  {
    id: 'registration_fee_mgmt',
    label: '등록비관리',
    tabKey: 'registration_fee_mgmt',
    iconName: 'DollarSign',
    enabled: true,
    stylePreset: 'default',
    minGrade: AdminGrade.B,
  },
  {
    id: 'worker_rating_mgmt',
    label: '평점관리',
    tabKey: 'worker_rating_mgmt',
    iconName: 'Star',
    enabled: true,
    stylePreset: 'default',
    minGrade: AdminGrade.B,
  },
  {
    id: 'admin_settings',
    label: '관리자관리',
    tabKey: 'admin_settings',
    iconName: 'ShieldCheck',
    enabled: true,
    stylePreset: 'default',
    minGrade: AdminGrade.A,
  },
  {
    id: 'env_settings',
    label: '광고관리메인',
    tabKey: 'env_settings',
    iconName: 'Megaphone',
    enabled: true,
    stylePreset: 'default',
    minGrade: AdminGrade.B,
  },
  {
    id: 'env_page_ads',
    label: '배너광고',
    tabKey: 'env_page_ads',
    iconName: 'LayoutGrid',
    enabled: true,
    stylePreset: 'default',
    minGrade: AdminGrade.B,
  },
  {
    id: 'page_notices',
    label: '공지',
    tabKey: 'page_notices',
    iconName: 'Bell',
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
    itemIds: ['new_members', 'all_members', 'withdrawn_members'],
  },
  {
    id: 'settlement_group',
    label: '일꾼정산',
    iconName: 'DollarSign',
    enabled: true,
    collapsible: true,
    itemIds: ['worker_point_inout', 'worker_point_history', 'registration_fee_mgmt', 'worker_rating_mgmt'],
  },
  {
    id: 'admin_group',
    label: '관리자설정',
    iconName: 'Settings',
    enabled: true,
    collapsible: true,
    itemIds: ['branch_mgmt', 'admin_settings', 'env_settings', 'env_page_ads', 'page_notices'],
  },
];

/** Overview 섹션 항목 순서 — 원격 sync 후에도 점포임대 등 누락 방지 */
export const ADMIN_SIDEBAR_OVERVIEW_ORDER = [
  'dashboard',
  'live_matching',
  'real_estate_info',
  'product_auction',
  'errand_info',
  'community_info',
  'chat_info',
  'realtime_monitoring',
  'perf_dashboard',
] as const;

/** 원격 설정·localStorage 와 무관하게 코드 기본 라벨·하부 메뉴 고정 */
export const PINNED_ADMIN_SIDEBAR_ITEM_IDS = [
  'live_matching',
  'real_estate_info',
  'product_auction',
  'errand_info',
  'chat_info',
] as const;

/** localStorage·원격 DB 사이드바 라벨·하부 메뉴 강제 동기화 버전 */
export const ADMIN_SIDEBAR_LABEL_SCHEMA = 11;

/** Overview 에서 제거된 레거시 항목 */
export const REMOVED_ADMIN_SIDEBAR_ITEM_IDS = [
  'lease_info',
  'lease_completed',
  'live_completed',
  'store_transfer_info',
] as const;

/** 예전 sidebar item id → 현재 id */
export const LEGACY_ADMIN_SIDEBAR_ITEM_ID_MAP: Record<string, string> = {
  store_transfer_info: 'real_estate_info',
  lease_info: 'real_estate_info',
};

/** 레거시 overview item doc — real_estate_info 등으로 통합 후 삭제 */
export const PURGE_ADMIN_SIDEBAR_ITEM_DOC_IDS = [
  'store_transfer_info',
  'lease_info',
  'lease_completed',
  'live_completed',
] as const;

export type EnsureMenuDefaultsOptions = { silent?: boolean };

export function defaultAdminSidebarOverviewItemIds(): string[] {
  const section = DEFAULT_ADMIN_SIDEBAR_INDEX.sections.find(
    (s) => s.id === 'overview' && s.type === 'items',
  );
  return section?.type === 'items' ? [...section.itemIds] : [...ADMIN_SIDEBAR_OVERVIEW_ORDER];
}

export function overviewItemIdsNeedLegacyReset(stored: string[]): boolean {
  return (stored ?? []).some(
    (raw) =>
      raw in LEGACY_ADMIN_SIDEBAR_ITEM_ID_MAP ||
      (REMOVED_ADMIN_SIDEBAR_ITEM_IDS as readonly string[]).includes(raw),
  );
}

/** overview itemIds — 레거시 id 매핑·제거·중복 제거·누락 항목 보정 */
export function normalizeAdminSidebarOverviewItemIds(stored: string[]): string[] {
  const defaultOverview = DEFAULT_ADMIN_SIDEBAR_INDEX.sections.find(
    (section) => section.id === 'overview' && section.type === 'items',
  );
  const base =
    defaultOverview?.type === 'items' && overviewItemIdsNeedLegacyReset(stored)
      ? defaultOverview.itemIds
      : stored;

  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of base) {
    const mapped = LEGACY_ADMIN_SIDEBAR_ITEM_ID_MAP[raw];
    if (mapped) {
      if (seen.has(mapped)) continue;
      seen.add(mapped);
      out.push(mapped);
      continue;
    }
    if ((REMOVED_ADMIN_SIDEBAR_ITEM_IDS as readonly string[]).includes(raw)) continue;
    if (seen.has(raw)) continue;
    seen.add(raw);
    out.push(raw);
  }
  for (let i = 0; i < ADMIN_SIDEBAR_OVERVIEW_ORDER.length; i++) {
    const item = ADMIN_SIDEBAR_OVERVIEW_ORDER[i];
    if (out.includes(item)) continue;
    let insertAt = out.length;
    for (let j = i - 1; j >= 0; j--) {
      const p = ADMIN_SIDEBAR_OVERVIEW_ORDER[j];
      const idx = out.indexOf(p);
      if (idx >= 0) {
        insertAt = idx + 1;
        break;
      }
    }
    out.splice(insertAt, 0, item);
  }
  return out;
}

export function resolveAdminSidebarItemId(itemId: string): string | null {
  if (LEGACY_ADMIN_SIDEBAR_ITEM_ID_MAP[itemId]) {
    return LEGACY_ADMIN_SIDEBAR_ITEM_ID_MAP[itemId];
  }
  if ((REMOVED_ADMIN_SIDEBAR_ITEM_IDS as readonly string[]).includes(itemId)) return null;
  return itemId;
}

/** 점포임대·상점승계 등 레거시 전용 overview 항목 — 표시하지 않음 */
export function isLegacyLeaseSidebarItem(item: AdminSidebarItemData): boolean {
  const id = String(item.id || '').trim();
  const label = String(item.label || '').trim();
  const tabKey = String(item.tabKey || '').trim();
  if (id === 'real_estate_info') return false;
  if (
    id === 'lease_info' ||
    id === 'lease_completed' ||
    id === 'store_transfer_info' ||
    tabKey === 'lease_info' ||
    tabKey === 'lease_completed'
  ) {
    return true;
  }
  if (label in LEGACY_ADMIN_SIDEBAR_LABELS && LEGACY_ADMIN_SIDEBAR_LABELS[label] === '부동산') {
    return true;
  }
  if (/lease|store_transfer|점포|상점승|상가임대|상점임대/i.test(`${id} ${tabKey}`)) {
    return true;
  }
  return (
    label === '점포임대' ||
    label === '상점승계' ||
    label === '상점임대' ||
    label === '상가임대' ||
    label.includes('점포임대')
  );
}

function purgeLegacyLeaseSidebarItemDocs(silent: boolean): void {
  const remove = silent ? removeDocSilent : removeDoc;
  for (const docId of listDocIds(DOC_ADMIN_SIDEBAR_ITEM_PREFIX)) {
    const itemId = docId.slice(DOC_ADMIN_SIDEBAR_ITEM_PREFIX.length);
    if ((REMOVED_ADMIN_SIDEBAR_ITEM_IDS as readonly string[]).includes(itemId)) {
      remove(docId);
      continue;
    }
    const env = getDoc<AdminSidebarItemData>(docId);
    const data = env?.data;
    if (!data) continue;
    if (isLegacyLeaseSidebarItem(data)) remove(docId);
  }
}

/** 원격 PUT/DELETE 대상 — 현재 sidebar doc + 레거시 purge id */
export function collectAdminSidebarRemoteSyncDocIds(): string[] {
  const ids = new Set(listDocIds('admin.sidebar.'));
  for (const legacyId of PURGE_ADMIN_SIDEBAR_ITEM_DOC_IDS) {
    ids.add(`${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}${legacyId}`);
  }
  return Array.from(ids);
}

/** 예전 PC 관리자 사이드바 라벨 → 현재 표준 (마이그레이션·표시용) */
export const LEGACY_ADMIN_SIDEBAR_LABELS: Record<string, string> = {
  부동산정보: '부동산',
  부동산등록정보: '부동산등록',
  부동산완료정보: '부동산완료',
  상품경매: '상품판매',
  상품경매진행정보: '상품판매등록',
  상품경매완료정보: '상품판매완료',
  상점임대: '부동산',
  상가임대: '부동산',
  점포임대: '부동산',
  상점승계: '부동산',
  상점승계등록: '부동산등록',
  상점승계완료: '부동산완료',
  점포임대등록: '부동산등록',
  점포임대완료: '부동산완료',
  '점포 임대': '부동산',
  부동산등록: '부동산등록',
  부동산완료: '부동산완료',
  개인별채팅: '개인채팅',
  '실시간 매칭': '매칭정보',
  실시간매칭: '매칭정보',
};

export const DEFAULT_ADMIN_SIDEBAR_INDEX: AdminSidebarIndexData = {
  schema: ADMIN_SIDEBAR_LABEL_SCHEMA,
  sections: [
    {
      id: 'overview',
      title: 'Overview',
      type: 'items',
      enabled: true,
      itemIds: [
        'dashboard',
        'live_matching',
        'real_estate_info',
        'product_auction',
        'errand_info',
        'community_info',
        'chat_info',
        'realtime_monitoring',
        'perf_dashboard',
      ],
    },
    {
      id: 'management',
      title: 'Management',
      type: 'groups',
      enabled: true,
      groupIds: ['member_group', 'settlement_group', 'admin_group'],
    },
  ],
};

// ---------------- Mobile defaults ----------------

export const DEFAULT_MOBILE_DASHBOARD_ITEMS: MobileDashboardItemData[] = [
  { id: 'recruit', label: '구인', targetPageKey: 'recruit', iconName: 'UserPlus', palette: 'blue', enabled: true },
  { id: 'search', label: '구직', targetPageKey: 'search', iconName: 'Search', palette: 'cyan', enabled: true },
  { id: 'daily', label: '일당', targetPageKey: 'daily', iconName: 'Banknote', palette: 'emerald', enabled: true },
  { id: 'alba', label: '아르바이트', targetPageKey: 'alba', iconName: 'Clock', palette: 'orange', enabled: true },
  { id: 'match', label: '진행내역', targetPageKey: 'match', iconName: 'CheckCircle', palette: 'green', enabled: true },
  { id: 'storeTransfer', label: '부동산', targetPageKey: 'storeTransfer', iconName: 'ArrowRightLeft', palette: 'purple', enabled: true },
  { id: 'closeout', label: '상품판매', targetPageKey: 'closeout', iconName: 'Archive', palette: 'rose', enabled: true },
  { id: 'community', label: '커뮤니티', targetPageKey: 'community', iconName: 'MessageCircle', palette: 'indigo', enabled: true },
  { id: 'errand', label: ERRAND_CATEGORY_CANONICAL, targetPageKey: 'errand', iconName: 'HandHelping', palette: 'amber', enabled: true },
  { id: 'matdaemat', label: '맛대맛', targetPageKey: 'matdaemat', iconName: 'UtensilsCrossed', palette: 'slate', enabled: true },
  { id: 'coming1', label: '준비중', targetPageKey: 'coming_soon', iconName: 'Rocket', palette: 'slate', enabled: false, rotateIcon: true },
];

export const DEFAULT_MOBILE_DASHBOARD_INDEX: MobileDashboardIndexData = {
  schema: 1,
  itemIds: DEFAULT_MOBILE_DASHBOARD_ITEMS.map(i => i.id),
  gridSlots: 12,
};

export const DEFAULT_MOBILE_SIDEMENU_ITEMS: MobileSideMenuItemData[] = [
  { id: 'home', label: '홈으로', targetView: AppView.MOBILE_DASHBOARD, iconName: 'Home', palette: 'cyan', enabled: true },
  { id: 'myinfo', label: '내 정보', targetView: AppView.MOBILE_MY_INFO, iconName: 'User', palette: 'blue', enabled: true },
  { id: 'payment', label: '결제 관리', targetView: AppView.MOBILE_PAYMENT, iconName: 'CreditCard', palette: 'purple', enabled: true },
  { id: 'settings', label: '설정', targetView: AppView.MOBILE_SETTINGS, iconName: 'Settings', palette: 'slate', enabled: true },
  { id: 'history', label: '이용 내역', targetView: AppView.MOBILE_JOB_HISTORY, iconName: 'FileText', palette: 'green', enabled: true },
  { id: 'notice', label: '공지사항', targetView: AppView.MOBILE_NOTICE, iconName: 'Bell', palette: 'amber', enabled: true },
];

export const DEFAULT_MOBILE_SIDEMENU_INDEX: MobileSideMenuIndexData = {
  schema: 1,
  itemIds: DEFAULT_MOBILE_SIDEMENU_ITEMS.map(i => i.id),
};

// ---------------- Ensure defaults ----------------

export function ensureMenuDefaults(scope: 'all' | 'mobile' | 'admin' = 'all', opts?: EnsureMenuDefaultsOptions): void {
  const wantAdmin = scope === 'all' || scope === 'admin';
  const wantMobile = scope === 'all' || scope === 'mobile';
  const silent = opts?.silent ?? false;

  const writeDoc = <T,>(docId: string, data: T, version = 1): void => {
    const prev = getDoc<T>(docId);
    if (prev && JSON.stringify(prev.data) === JSON.stringify(data)) return;
    const env = makeEnvelope(docId, data, prev ? prev.version + 1 : version);
    if (silent) setDocSilent(docId, env);
    else setDoc(docId, env);
  };

  const removeDocSafe = (docId: string): void => {
    if (silent) removeDocSilent(docId);
    else removeDoc(docId);
  };

  if (wantAdmin) {
    // Admin index
  const adminIndexDoc = getDoc<AdminSidebarIndexData>(DOC_ADMIN_SIDEBAR_INDEX);
  const needsSidebarLabelSchemaMigration =
    !adminIndexDoc || (adminIndexDoc.data.schema ?? 1) < ADMIN_SIDEBAR_LABEL_SCHEMA;
  if (!adminIndexDoc) {
    writeDoc(DOC_ADMIN_SIDEBAR_INDEX, DEFAULT_ADMIN_SIDEBAR_INDEX);
  } else {
    const nextSections = adminIndexDoc.data.sections.map((section) => {
      if (section.id === 'overview' && section.type === 'items') {
        const base = overviewItemIdsNeedLegacyReset(section.itemIds)
          ? defaultAdminSidebarOverviewItemIds()
          : section.itemIds;
        const out = normalizeAdminSidebarOverviewItemIds(base);
        if (JSON.stringify(out) !== JSON.stringify(section.itemIds)) {
          return { ...section, itemIds: out };
        }
      }
      return section;
    });
    const changed = JSON.stringify(nextSections) !== JSON.stringify(adminIndexDoc.data.sections);
    const schemaStale = (adminIndexDoc.data.schema ?? 1) < ADMIN_SIDEBAR_LABEL_SCHEMA;
    if (changed || schemaStale) {
      writeDoc(DOC_ADMIN_SIDEBAR_INDEX, {
        ...adminIndexDoc.data,
        schema: ADMIN_SIDEBAR_LABEL_SCHEMA,
        sections: nextSections,
      });
    }
  }

  // 부동산 / 상품판매 — 원격 sync 가 옛 envelope 를 덮어써도 매 로드 시 코드 기본값 유지
  for (const itemId of PINNED_ADMIN_SIDEBAR_ITEM_IDS) {
    const defItem = DEFAULT_ADMIN_SIDEBAR_ITEMS.find((it) => it.id === itemId);
    if (!defItem) continue;
    const docId = `${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}${itemId}`;
    const env = getDoc<AdminSidebarItemData>(docId);
    const stored = env?.data;
    const merged = {
      ...(stored ?? {}),
      ...defItem,
    };
    if (!stored || JSON.stringify(merged) !== JSON.stringify(stored)) {
      writeDoc(docId, merged);
    }
  }

  for (const legacyId of PURGE_ADMIN_SIDEBAR_ITEM_DOC_IDS) {
    removeDocSafe(`${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}${legacyId}`);
  }
  purgeLegacyLeaseSidebarItemDocs(silent);

  // Admin items
  for (const item of DEFAULT_ADMIN_SIDEBAR_ITEMS) {
    const id = `${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}${item.id}`;
    if (!getDoc<AdminSidebarItemData>(id)) {
      setDoc(id, makeEnvelope(id, item));
    }
  }

  // Admin groups
  for (const group of DEFAULT_ADMIN_SIDEBAR_GROUPS) {
    const id = `${DOC_ADMIN_SIDEBAR_GROUP_PREFIX}${group.id}`;
    if (!getDoc<AdminSidebarGroupData>(id)) {
      setDoc(id, makeEnvelope(id, group));
    }
  }

  const adminGroupDocId = `${DOC_ADMIN_SIDEBAR_GROUP_PREFIX}admin_group`;
  const adminGroupEnv = getDoc<AdminSidebarGroupData>(adminGroupDocId);
  if (adminGroupEnv?.data && !adminGroupEnv.data.itemIds.includes('page_notices')) {
    setDoc(
      adminGroupDocId,
      makeEnvelope(
        adminGroupDocId,
        { ...adminGroupEnv.data, itemIds: [...adminGroupEnv.data.itemIds, 'page_notices'] },
        adminGroupEnv.version + 1,
      ),
    );
  }

  const pageNoticesDocId = `${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}page_notices`;
  const pageNoticesEnv = getDoc<AdminSidebarItemData>(pageNoticesDocId);
  if (pageNoticesEnv?.data && pageNoticesEnv.data.label !== '공지') {
    setDoc(
      pageNoticesDocId,
      makeEnvelope(pageNoticesDocId, { ...pageNoticesEnv.data, label: '공지' }, pageNoticesEnv.version + 1),
    );
  }

  // 부동산 / 상품판매 / 점포임대 / 심부름 대제목에 하부 메뉴(subItems) 라벨·구조 마이그레이션.
  // 이미 저장된 envelope 가 있어도 label/subItems 가 누락되어 있다면 default 로 덮어쓴다.
  const GROUPED_OVERVIEW_ITEM_IDS = ['live_matching', 'real_estate_info', 'product_auction', 'errand_info', 'chat_info'] as const;
  for (const overviewItemId of GROUPED_OVERVIEW_ITEM_IDS) {
    const docId = `${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}${overviewItemId}`;
    const env = getDoc<AdminSidebarItemData>(docId);
    const defItem = DEFAULT_ADMIN_SIDEBAR_ITEMS.find((it) => it.id === overviewItemId);
    if (!defItem) continue;
    if (!env?.data) {
      writeDoc(docId, defItem);
      continue;
    }
    const labelMismatch = env.data.label !== defItem.label;
    const subJsonMismatch =
      JSON.stringify(env.data.subItems ?? []) !== JSON.stringify(defItem.subItems ?? []);
    if (labelMismatch || subJsonMismatch) {
      writeDoc(
        docId,
        {
          ...env.data,
          label: defItem.label,
          tabKey: defItem.tabKey,
          subItems: defItem.subItems,
          iconName: defItem.iconName,
          stylePreset: defItem.stylePreset,
        },
        env.version + 1,
      );
    }
  }

  for (const removedId of REMOVED_ADMIN_SIDEBAR_ITEM_IDS) {
    removeDocSafe(`${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}${removedId}`);
  }

  const envMainDocId = `${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}env_settings`;
  const envMainEnv = getDoc<AdminSidebarItemData>(envMainDocId);
  if (envMainEnv?.data && envMainEnv.data.label === '광고관리') {
    setDoc(
      envMainDocId,
      makeEnvelope(envMainDocId, { ...envMainEnv.data, label: '광고관리메인' }, envMainEnv.version + 1),
    );
  }

  const envPageDocId = `${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}env_page_ads`;
  const envPageEnv = getDoc<AdminSidebarItemData>(envPageDocId);
  if (
    envPageEnv?.data &&
    (envPageEnv.data.label === '광고관리페이지' ||
      envPageEnv.data.label === '광고배너')
  ) {
    setDoc(
      envPageDocId,
      makeEnvelope(envPageDocId, { ...envPageEnv.data, label: '배너광고' }, envPageEnv.version + 1),
    );
  }

  const adminGroupDocId2 = `${DOC_ADMIN_SIDEBAR_GROUP_PREFIX}admin_group`;
  const memberGroupDocId = `${DOC_ADMIN_SIDEBAR_GROUP_PREFIX}member_group`;
  const memberGroupEnv = getDoc<AdminSidebarGroupData>(memberGroupDocId);
  if (memberGroupEnv?.data && !memberGroupEnv.data.itemIds.includes('withdrawn_members')) {
    setDoc(
      memberGroupDocId,
      makeEnvelope(
        memberGroupDocId,
        { ...memberGroupEnv.data, itemIds: [...memberGroupEnv.data.itemIds, 'withdrawn_members'] },
        memberGroupEnv.version + 1,
      ),
    );
  }

  const adminGroupForAds = getDoc<AdminSidebarGroupData>(adminGroupDocId2);
  if (adminGroupForAds?.data && !adminGroupForAds.data.itemIds.includes('env_page_ads')) {
    const ids = [...adminGroupForAds.data.itemIds];
    const idx = ids.indexOf('env_settings');
    if (idx >= 0) ids.splice(idx + 1, 0, 'env_page_ads');
    else ids.push('env_page_ads');
    setDoc(
      adminGroupDocId2,
      makeEnvelope(adminGroupDocId2, { ...adminGroupForAds.data, itemIds: ids }, adminGroupForAds.version + 1),
    );
  }

  const settlementGroupDocId = `${DOC_ADMIN_SIDEBAR_GROUP_PREFIX}settlement_group`;
  if (!getDoc<AdminSidebarGroupData>(settlementGroupDocId)) {
    const sg = DEFAULT_ADMIN_SIDEBAR_GROUPS.find((g) => g.id === 'settlement_group');
    if (sg) setDoc(settlementGroupDocId, makeEnvelope(settlementGroupDocId, sg));
  }

  let settlementGroupEnvForFees = getDoc<AdminSidebarGroupData>(settlementGroupDocId);
  if (settlementGroupEnvForFees?.data && !settlementGroupEnvForFees.data.itemIds.includes('registration_fee_mgmt')) {
    const ids = [...settlementGroupEnvForFees.data.itemIds];
    const idx = ids.indexOf('worker_point_history');
    if (idx >= 0) ids.splice(idx + 1, 0, 'registration_fee_mgmt');
    else ids.push('registration_fee_mgmt');
    setDoc(
      settlementGroupDocId,
      makeEnvelope(
        settlementGroupDocId,
        { ...settlementGroupEnvForFees.data, itemIds: ids },
        settlementGroupEnvForFees.version + 1,
      ),
    );
    settlementGroupEnvForFees = getDoc<AdminSidebarGroupData>(settlementGroupDocId);
  }

  if (settlementGroupEnvForFees?.data && !settlementGroupEnvForFees.data.itemIds.includes('worker_rating_mgmt')) {
    const ids = [...settlementGroupEnvForFees.data.itemIds];
    const legacyIdx = ids.indexOf('worker_review_mgmt');
    if (legacyIdx >= 0) ids.splice(legacyIdx, 1, 'worker_rating_mgmt');
    const idx = ids.indexOf('registration_fee_mgmt');
    if (idx >= 0 && !ids.includes('worker_rating_mgmt')) ids.splice(idx + 1, 0, 'worker_rating_mgmt');
    else if (!ids.includes('worker_rating_mgmt')) ids.push('worker_rating_mgmt');
    setDoc(
      settlementGroupDocId,
      makeEnvelope(
        settlementGroupDocId,
        { ...settlementGroupEnvForFees.data, itemIds: ids },
        settlementGroupEnvForFees.version + 1,
      ),
    );
  }

  const ratingSidebarDocId = `${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}worker_rating_mgmt`;
  const legacyReviewSidebarDocId = `${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}worker_review_mgmt`;
  const legacyReviewEnv = getDoc<AdminSidebarItemData>(legacyReviewSidebarDocId);
  if (legacyReviewEnv?.data && !getDoc<AdminSidebarItemData>(ratingSidebarDocId)) {
    setDoc(
      ratingSidebarDocId,
      makeEnvelope(ratingSidebarDocId, {
        ...legacyReviewEnv.data,
        id: 'worker_rating_mgmt',
        label: '평점관리',
        tabKey: 'worker_rating_mgmt',
      }),
    );
  }

  const adminSettingsSidebarDocId = `${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}admin_settings`;
  const adminSettingsSidebarEnv = getDoc<AdminSidebarItemData>(adminSettingsSidebarDocId);
  if (adminSettingsSidebarEnv?.data && adminSettingsSidebarEnv.data.label !== '관리자관리') {
    setDoc(
      adminSettingsSidebarDocId,
      makeEnvelope(
        adminSettingsSidebarDocId,
        { ...adminSettingsSidebarEnv.data, label: '관리자관리' },
        adminSettingsSidebarEnv.version + 1,
      ),
    );
  }

  for (const item of DEFAULT_ADMIN_SIDEBAR_ITEMS.filter((i) =>
    i.id === 'worker_point_inout' ||
    i.id === 'worker_point_history' ||
    i.id === 'registration_fee_mgmt' ||
    i.id === 'worker_rating_mgmt',
  )) {
    const id = `${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}${item.id}`;
    if (!getDoc<AdminSidebarItemData>(id)) {
      setDoc(id, makeEnvelope(id, item));
    }
  }

  const adminIdx = getDoc<AdminSidebarIndexData>(DOC_ADMIN_SIDEBAR_INDEX);
  if (adminIdx?.data) {
    const mgmt = adminIdx.data.sections.find((s) => s.id === 'management' && s.type === 'groups');
    if (mgmt && mgmt.type === 'groups' && !mgmt.groupIds.includes('settlement_group')) {
      const groupIds = [...mgmt.groupIds];
      const mIdx = groupIds.indexOf('member_group');
      if (mIdx >= 0) groupIds.splice(mIdx + 1, 0, 'settlement_group');
      else groupIds.unshift('settlement_group');
      setDoc(
        DOC_ADMIN_SIDEBAR_INDEX,
        makeEnvelope(
          DOC_ADMIN_SIDEBAR_INDEX,
          { ...adminIdx.data, sections: adminIdx.data.sections.map((s) => (s.id === 'management' && s.type === 'groups' ? { ...s, groupIds } : s)) },
          adminIdx.version + 1,
        ),
      );
    }
  }

  const adminGroupStripSettlement = getDoc<AdminSidebarGroupData>(adminGroupDocId2);
  if (adminGroupStripSettlement?.data) {
    let ids = [...adminGroupStripSettlement.data.itemIds];
    let changed = false;
    if (ids.includes('worker_settlement')) {
      ids = ids.filter((x) => x !== 'worker_settlement');
      changed = true;
    }
    if (changed) {
      setDoc(
        adminGroupDocId2,
        makeEnvelope(adminGroupDocId2, { ...adminGroupStripSettlement.data, itemIds: ids }, adminGroupStripSettlement.version + 1),
      );
    }
  }

  }

  if (wantMobile) {
    // Mobile dashboard index/items
  if (!getDoc<MobileDashboardIndexData>(DOC_MOBILE_DASHBOARD_INDEX)) {
    setDoc(DOC_MOBILE_DASHBOARD_INDEX, makeEnvelope(DOC_MOBILE_DASHBOARD_INDEX, DEFAULT_MOBILE_DASHBOARD_INDEX));
  } else {
    const dashIndexDoc = getDoc<MobileDashboardIndexData>(DOC_MOBILE_DASHBOARD_INDEX)!;
    const wantIds = DEFAULT_MOBILE_DASHBOARD_INDEX.itemIds;
    const itemIds = [...dashIndexDoc.data.itemIds];
    let idxChanged = false;
    for (const id of wantIds) {
      if (!itemIds.includes(id)) {
        itemIds.push(id);
        idxChanged = true;
      }
    }
    if (idxChanged) {
      setDoc(
        DOC_MOBILE_DASHBOARD_INDEX,
        makeEnvelope(
          DOC_MOBILE_DASHBOARD_INDEX,
          { ...dashIndexDoc.data, itemIds },
          dashIndexDoc.version + 1,
        ),
      );
    }
  }
  for (const item of DEFAULT_MOBILE_DASHBOARD_ITEMS) {
    const id = `${DOC_MOBILE_DASHBOARD_ITEM_PREFIX}${item.id}`;
    if (!getDoc<MobileDashboardItemData>(id)) {
      setDoc(id, makeEnvelope(id, item));
    }
  }

  const mobileDashboardRenames: Record<string, Partial<MobileDashboardItemData>> = {
    match: { label: '진행내역' },
    closeout: { label: '상품판매' },
  };
  for (const [itemId, patch] of Object.entries(mobileDashboardRenames)) {
    const docId = `${DOC_MOBILE_DASHBOARD_ITEM_PREFIX}${itemId}`;
    const env = getDoc<MobileDashboardItemData>(docId);
    if (!env?.data) continue;
    const next: MobileDashboardItemData = { ...env.data, ...patch };
    if (next.label === env.data.label) continue;
    setDoc(docId, makeEnvelope(docId, next, env.version + 1));
  }

  // Mobile side menu index/items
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
}
