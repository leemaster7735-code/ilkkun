import { AdminGrade, AppView } from '../../types';
import type {
  AdminSidebarIndexData,
  AdminSidebarGroupData,
  AdminSidebarItemData,
  ConfigBackup,
  MobileDashboardIndexData,
  MobileDashboardItemData,
  MobileSideMenuIndexData,
  MobileSideMenuItemData,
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
import { getDoc, setDoc, removeDoc, listDocIds, subscribeDoc } from './configStore';
import {
  DEFAULT_ADMIN_SIDEBAR_INDEX,
  DEFAULT_ADMIN_SIDEBAR_GROUPS,
  DEFAULT_ADMIN_SIDEBAR_ITEMS,
  DEFAULT_MOBILE_DASHBOARD_INDEX,
  DEFAULT_MOBILE_DASHBOARD_ITEMS,
  DEFAULT_MOBILE_SIDEMENU_INDEX,
  DEFAULT_MOBILE_SIDEMENU_ITEMS,
  ADMIN_SIDEBAR_OVERVIEW_ORDER,
  defaultAdminSidebarOverviewItemIds,
  PINNED_ADMIN_SIDEBAR_ITEM_IDS,
  LEGACY_ADMIN_SIDEBAR_LABELS,
  LEGACY_ADMIN_SIDEBAR_ITEM_ID_MAP,
  REMOVED_ADMIN_SIDEBAR_ITEM_IDS,
  normalizeAdminSidebarOverviewItemIds,
  resolveAdminSidebarItemId,
  isLegacyLeaseSidebarItem,
  ensureMenuDefaults,
  makeEnvelope,
} from './menuDefaults';
import { newId } from './idUtils';

export type AdminSidebarSectionModel =
  | {
      id: 'overview';
      title: string;
      type: 'items';
      enabled: boolean;
      items: AdminSidebarItemData[];
    }
  | {
      id: 'management';
      title: string;
      type: 'groups';
      enabled: boolean;
      groups: Array<AdminSidebarGroupData & { items: AdminSidebarItemData[] }>;
    };

export type AdminSidebarModel = {
  sections: AdminSidebarSectionModel[];
};

export type MobileDashboardModel = {
  index: MobileDashboardIndexData;
  items: MobileDashboardItemData[];
};

export type MobileSideMenuModel = {
  index: MobileSideMenuIndexData;
  items: MobileSideMenuItemData[];
};

function fallback<T>(value: T | null | undefined, def: T): T {
  return value ?? def;
}

function nextVer(docId: string): number {
  return (getDoc<any>(docId)?.version || 0) + 1;
}

function loadAdminIndex(): AdminSidebarIndexData {
  ensureMenuDefaults('admin', { silent: true });
  return fallback(getDoc<AdminSidebarIndexData>(DOC_ADMIN_SIDEBAR_INDEX)?.data, DEFAULT_ADMIN_SIDEBAR_INDEX);
}

function defaultOverviewItemIds(): string[] {
  return defaultAdminSidebarOverviewItemIds();
}

function mergeOverviewItemIds(stored: string[]): string[] {
  return normalizeAdminSidebarOverviewItemIds(stored);
}

function loadAdminItem(itemId: string): AdminSidebarItemData | null {
  const resolvedId = resolveAdminSidebarItemId(itemId);
  if (!resolvedId) return null;
  const id = `${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}${resolvedId}`;
  const stored = getDoc<AdminSidebarItemData>(id)?.data;
  const def = DEFAULT_ADMIN_SIDEBAR_ITEMS.find((i) => i.id === resolvedId);
  if (!def) {
    if (!stored || !stored.enabled) return null;
    const mapped: AdminSidebarItemData = {
      ...stored,
      label: LEGACY_ADMIN_SIDEBAR_LABELS[stored.label] ?? stored.label,
    };
    return isLegacyLeaseSidebarItem(mapped) ? null : mapped;
  }
  if (!stored) return def;
  if ((PINNED_ADMIN_SIDEBAR_ITEM_IDS as readonly string[]).includes(resolvedId)) {
    const merged: AdminSidebarItemData = {
      ...stored,
      ...def,
      enabled: stored.enabled ?? def.enabled,
      minGrade: stored.minGrade ?? def.minGrade,
      subItems: def.subItems,
    };
    return isLegacyLeaseSidebarItem(merged) ? null : merged;
  }
  const label =
    LEGACY_ADMIN_SIDEBAR_LABELS[stored.label] ??
    (stored.label !== def.label ? def.label : stored.label);
  const subItems = (def.subItems ?? stored.subItems)?.map((sub) => ({
    ...sub,
    label: LEGACY_ADMIN_SIDEBAR_LABELS[sub.label] ?? sub.label,
  }));
  return {
    ...stored,
    label,
    tabKey: def.tabKey,
    iconName: def.iconName,
    stylePreset: def.stylePreset ?? stored.stylePreset,
    subItems: subItems ?? def.subItems,
  };
}

function dedupeSidebarItems(items: AdminSidebarItemData[]): AdminSidebarItemData[] {
  const seenIds = new Set<string>();
  const seenRealEstate = new Set<string>();
  const out: AdminSidebarItemData[] = [];
  for (const item of items) {
    if (seenIds.has(item.id)) continue;
    if (isLegacyLeaseSidebarItem(item)) continue;
    const tabKey = String(item.tabKey || '').trim();
    if (tabKey === 'real_estate_info' || tabKey === 'lease_info') {
      if (seenRealEstate.has('real_estate_info')) continue;
      seenRealEstate.add('real_estate_info');
    }
    seenIds.add(item.id);
    out.push(item);
  }
  return out;
}

function loadAdminGroup(groupId: string): AdminSidebarGroupData | null {
  const id = `${DOC_ADMIN_SIDEBAR_GROUP_PREFIX}${groupId}`;
  return getDoc<AdminSidebarGroupData>(id)?.data || null;
}

export function getAdminSidebarModel(): AdminSidebarModel {
  const index = loadAdminIndex();

  const sections: AdminSidebarSectionModel[] = index.sections
    .filter(s => s.enabled)
    .map((s) => {
      if (s.type === 'items' && s.id === 'overview') {
        const itemIds = mergeOverviewItemIds(defaultOverviewItemIds());
        const items = dedupeSidebarItems(
          itemIds
            .map((itemId) => loadAdminItem(itemId))
            .filter((i): i is AdminSidebarItemData => !!i && i.enabled),
        );
        return { ...s, itemIds, items };
      }
      if (s.type === 'groups' && s.id === 'management') {
        const groups = s.groupIds
          .map(loadAdminGroup)
          .filter((g): g is AdminSidebarGroupData => !!g && g.enabled)
          .map((g) => {
            const items = g.itemIds
              .map(loadAdminItem)
              .filter((i): i is AdminSidebarItemData => !!i && i.enabled);
            return { ...g, items };
          });
        return { ...s, groups };
      }
      // unreachable
      return s as any;
    });

  return { sections };
}

export function subscribeAdminSidebar(onChange: () => void): () => void {
  // Any doc under this prefix affects the sidebar
  return subscribeDoc('admin.sidebar', onChange);
}

export function updateAdminSidebarItem(itemId: string, patch: Partial<AdminSidebarItemData>): void {
  ensureMenuDefaults();
  const docId = `${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}${itemId}`;
  const current = getDoc<AdminSidebarItemData>(docId)?.data || DEFAULT_ADMIN_SIDEBAR_ITEMS.find(i => i.id === itemId);
  if (!current) return;
  const next: AdminSidebarItemData = { ...current, ...patch, id: itemId };
  setDoc(docId, makeEnvelope(docId, next, nextVer(docId)));
}

export function updateAdminSidebarGroup(groupId: string, patch: Partial<AdminSidebarGroupData>): void {
  ensureMenuDefaults();
  const docId = `${DOC_ADMIN_SIDEBAR_GROUP_PREFIX}${groupId}`;
  const current = getDoc<AdminSidebarGroupData>(docId)?.data || DEFAULT_ADMIN_SIDEBAR_GROUPS.find(g => g.id === groupId);
  if (!current) return;
  const next: AdminSidebarGroupData = { ...current, ...patch, id: groupId };
  setDoc(docId, makeEnvelope(docId, next, nextVer(docId)));
}

export function addAdminSidebarItemToSection(sectionId: 'overview', base?: Partial<AdminSidebarItemData>): string {
  ensureMenuDefaults();
  const newItemId = newId('custom_');
  const item: AdminSidebarItemData = {
    id: newItemId,
    label: base?.label || '새 메뉴',
    tabKey: base?.tabKey || 'dashboard',
    iconName: base?.iconName || 'FileText',
    enabled: true,
    stylePreset: base?.stylePreset || 'default',
    minGrade: base?.minGrade,
  };
  const docId = `${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}${newItemId}`;
  setDoc(docId, makeEnvelope(docId, item, nextVer(docId)));

  const index = loadAdminIndex();
  const next: AdminSidebarIndexData = {
    ...index,
    sections: index.sections.map(s => {
      if (s.id === sectionId && s.type === 'items') {
        return { ...s, itemIds: [...s.itemIds, newItemId] };
      }
      return s;
    }),
  };
  setDoc(DOC_ADMIN_SIDEBAR_INDEX, makeEnvelope(DOC_ADMIN_SIDEBAR_INDEX, next, nextVer(DOC_ADMIN_SIDEBAR_INDEX)));
  return newItemId;
}

export function addAdminSidebarItemToGroup(groupId: string, base?: Partial<AdminSidebarItemData>): string {
  ensureMenuDefaults();
  const newItemId = newId('custom_');
  const item: AdminSidebarItemData = {
    id: newItemId,
    label: base?.label || '새 메뉴',
    tabKey: base?.tabKey || 'dashboard',
    iconName: base?.iconName || 'FileText',
    enabled: true,
    stylePreset: base?.stylePreset || 'default',
    minGrade: base?.minGrade,
  };
  const docId = `${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}${newItemId}`;
  setDoc(docId, makeEnvelope(docId, item, nextVer(docId)));

  const groupDocId = `${DOC_ADMIN_SIDEBAR_GROUP_PREFIX}${groupId}`;
  const group = loadAdminGroup(groupId);
  if (!group) return newItemId;
  const nextGroup: AdminSidebarGroupData = { ...group, itemIds: [...group.itemIds, newItemId] };
  setDoc(groupDocId, makeEnvelope(groupDocId, nextGroup, nextVer(groupDocId)));
  return newItemId;
}

export function addAdminSidebarGroup(base?: Partial<AdminSidebarGroupData>): string {
  ensureMenuDefaults();
  const newGroupId = newId('group_');
  const group: AdminSidebarGroupData = {
    id: newGroupId,
    label: base?.label || '새 그룹',
    iconName: base?.iconName || 'Settings',
    enabled: base?.enabled ?? true,
    collapsible: base?.collapsible ?? true,
    itemIds: base?.itemIds || [],
  };
  const groupDocId = `${DOC_ADMIN_SIDEBAR_GROUP_PREFIX}${newGroupId}`;
  setDoc(groupDocId, makeEnvelope(groupDocId, group, nextVer(groupDocId)));

  const index = loadAdminIndex();
  const nextIndex: AdminSidebarIndexData = {
    ...index,
    sections: index.sections.map((s) => {
      if (s.id === 'management' && s.type === 'groups') {
        return { ...s, groupIds: [...s.groupIds, newGroupId] };
      }
      return s;
    }),
  };
  setDoc(DOC_ADMIN_SIDEBAR_INDEX, makeEnvelope(DOC_ADMIN_SIDEBAR_INDEX, nextIndex, nextVer(DOC_ADMIN_SIDEBAR_INDEX)));
  return newGroupId;
}

export function removeAdminSidebarGroup(groupId: string, opts?: { deleteItems?: boolean }): void {
  ensureMenuDefaults();
  const index = loadAdminIndex();
  const group = loadAdminGroup(groupId);
  const groupItems = new Set(group?.itemIds || []);

  // 1) Remove group id from index
  const nextIndex: AdminSidebarIndexData = {
    ...index,
    sections: index.sections.map((s) => {
      if (s.id === 'management' && s.type === 'groups') {
        return { ...s, groupIds: s.groupIds.filter((id) => id !== groupId) };
      }
      return s;
    }),
  };
  setDoc(DOC_ADMIN_SIDEBAR_INDEX, makeEnvelope(DOC_ADMIN_SIDEBAR_INDEX, nextIndex, nextVer(DOC_ADMIN_SIDEBAR_INDEX)));

  // 2) Delete group doc
  removeDoc(`${DOC_ADMIN_SIDEBAR_GROUP_PREFIX}${groupId}`);

  // 3) Optionally delete items that were only in this group
  if (opts?.deleteItems && groupItems.size > 0) {
    // Collect referenced items in other places
    const stillReferenced = new Set<string>();
    for (const s of nextIndex.sections) {
      if (s.type === 'items') s.itemIds.forEach((id) => stillReferenced.add(id));
      if (s.type === 'groups') {
        for (const gid of s.groupIds) {
          const g = loadAdminGroup(gid);
          g?.itemIds.forEach((id) => stillReferenced.add(id));
        }
      }
    }
    for (const itemId of groupItems) {
      if (!stillReferenced.has(itemId)) {
        removeDoc(`${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}${itemId}`);
      }
    }
  }
}

export function reorderAdminGroup(groupId: string, dir: -1 | 1): void {
  const index = loadAdminIndex();
  const next: AdminSidebarIndexData = {
    ...index,
    sections: index.sections.map((s) => {
      if (s.id === 'management' && s.type === 'groups') {
        return { ...s, groupIds: moveId(s.groupIds, groupId, dir) };
      }
      return s;
    }),
  };
  setDoc(DOC_ADMIN_SIDEBAR_INDEX, makeEnvelope(DOC_ADMIN_SIDEBAR_INDEX, next, nextVer(DOC_ADMIN_SIDEBAR_INDEX)));
}

export function removeAdminSidebarItem(itemId: string): void {
  ensureMenuDefaults();
  // Remove from all sections/groups
  const index = loadAdminIndex();
  const nextIndex: AdminSidebarIndexData = {
    ...index,
    sections: index.sections.map(s => {
      if (s.type === 'items') {
        return { ...s, itemIds: s.itemIds.filter(id => id !== itemId) };
      }
      if (s.type === 'groups') {
        return { ...s };
      }
      return s;
    }),
  };
  setDoc(DOC_ADMIN_SIDEBAR_INDEX, makeEnvelope(DOC_ADMIN_SIDEBAR_INDEX, nextIndex, nextVer(DOC_ADMIN_SIDEBAR_INDEX)));

  // Groups
  for (const s of index.sections) {
    if (s.type !== 'groups') continue;
    for (const gid of s.groupIds) {
      const group = loadAdminGroup(gid);
      if (!group) continue;
      if (group.itemIds.includes(itemId)) {
        const groupDocId = `${DOC_ADMIN_SIDEBAR_GROUP_PREFIX}${gid}`;
        const nextGroup = { ...group, itemIds: group.itemIds.filter(id => id !== itemId) };
        setDoc(groupDocId, makeEnvelope(groupDocId, nextGroup, nextVer(groupDocId)));
      }
    }
  }

  // Delete item doc
  removeDoc(`${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}${itemId}`);
}

export function moveId(list: string[], id: string, dir: -1 | 1): string[] {
  const idx = list.indexOf(id);
  if (idx < 0) return list;
  const nextIdx = idx + dir;
  if (nextIdx < 0 || nextIdx >= list.length) return list;
  const copy = [...list];
  const [it] = copy.splice(idx, 1);
  copy.splice(nextIdx, 0, it);
  return copy;
}

export function reorderAdminOverviewItem(itemId: string, dir: -1 | 1): void {
  const index = loadAdminIndex();
  const next: AdminSidebarIndexData = {
    ...index,
    sections: index.sections.map(s => {
      if (s.id === 'overview' && s.type === 'items') {
        return { ...s, itemIds: moveId(s.itemIds, itemId, dir) };
      }
      return s;
    }),
  };
  setDoc(DOC_ADMIN_SIDEBAR_INDEX, makeEnvelope(DOC_ADMIN_SIDEBAR_INDEX, next, nextVer(DOC_ADMIN_SIDEBAR_INDEX)));
}

export function reorderAdminGroupItem(groupId: string, itemId: string, dir: -1 | 1): void {
  const docId = `${DOC_ADMIN_SIDEBAR_GROUP_PREFIX}${groupId}`;
  const group = loadAdminGroup(groupId);
  if (!group) return;
  const nextGroup: AdminSidebarGroupData = { ...group, itemIds: moveId(group.itemIds, itemId, dir) };
  setDoc(docId, makeEnvelope(docId, nextGroup, nextVer(docId)));
}

// ---------------- Mobile dashboard ----------------

function loadMobileDashboardIndex(): MobileDashboardIndexData {
  ensureMenuDefaults();
  return (
    getDoc<MobileDashboardIndexData>(DOC_MOBILE_DASHBOARD_INDEX)?.data ||
    DEFAULT_MOBILE_DASHBOARD_INDEX
  );
}

function loadMobileDashboardItem(id: string): MobileDashboardItemData | null {
  const docId = `${DOC_MOBILE_DASHBOARD_ITEM_PREFIX}${id}`;
  return getDoc<MobileDashboardItemData>(docId)?.data || null;
}

export function getMobileDashboardModel(): MobileDashboardModel {
  const index = loadMobileDashboardIndex();
  const items = index.itemIds
    .map(loadMobileDashboardItem)
    .filter((i): i is MobileDashboardItemData => !!i);
  return { index, items };
}

export function subscribeMobileDashboard(onChange: () => void): () => void {
  return subscribeDoc('mobile.dashboard', onChange);
}

export function updateMobileDashboardItem(itemId: string, patch: Partial<MobileDashboardItemData>): void {
  ensureMenuDefaults();
  const docId = `${DOC_MOBILE_DASHBOARD_ITEM_PREFIX}${itemId}`;
  const current = getDoc<MobileDashboardItemData>(docId)?.data || DEFAULT_MOBILE_DASHBOARD_ITEMS.find(i => i.id === itemId);
  if (!current) return;
  const next: MobileDashboardItemData = { ...current, ...patch, id: itemId };
  setDoc(docId, makeEnvelope(docId, next, nextVer(docId)));
}

export function addMobileDashboardItem(base?: Partial<MobileDashboardItemData>): string {
  ensureMenuDefaults();
  const newItemId = newId('custom_');
  const item: MobileDashboardItemData = {
    id: newItemId,
    label: base?.label || '새 메뉴',
    targetPageKey: base?.targetPageKey || 'recruit',
    iconName: base?.iconName || 'Rocket',
    palette: base?.palette || 'slate',
    enabled: base?.enabled ?? true,
    rotateIcon: base?.rotateIcon,
  };
  const docId = `${DOC_MOBILE_DASHBOARD_ITEM_PREFIX}${newItemId}`;
  setDoc(docId, makeEnvelope(docId, item, nextVer(docId)));

  const index = loadMobileDashboardIndex();
  const nextIndex: MobileDashboardIndexData = { ...index, itemIds: [...index.itemIds, newItemId] };
  setDoc(DOC_MOBILE_DASHBOARD_INDEX, makeEnvelope(DOC_MOBILE_DASHBOARD_INDEX, nextIndex, nextVer(DOC_MOBILE_DASHBOARD_INDEX)));
  return newItemId;
}

export function removeMobileDashboardItem(itemId: string): void {
  const index = loadMobileDashboardIndex();
  const nextIndex: MobileDashboardIndexData = { ...index, itemIds: index.itemIds.filter(id => id !== itemId) };
  setDoc(DOC_MOBILE_DASHBOARD_INDEX, makeEnvelope(DOC_MOBILE_DASHBOARD_INDEX, nextIndex, nextVer(DOC_MOBILE_DASHBOARD_INDEX)));
  removeDoc(`${DOC_MOBILE_DASHBOARD_ITEM_PREFIX}${itemId}`);
}

export function reorderMobileDashboardItem(itemId: string, dir: -1 | 1): void {
  const index = loadMobileDashboardIndex();
  const nextIndex: MobileDashboardIndexData = { ...index, itemIds: moveId(index.itemIds, itemId, dir) };
  setDoc(DOC_MOBILE_DASHBOARD_INDEX, makeEnvelope(DOC_MOBILE_DASHBOARD_INDEX, nextIndex, nextVer(DOC_MOBILE_DASHBOARD_INDEX)));
}

// ---------------- Mobile side menu ----------------

function loadMobileSideMenuIndex(): MobileSideMenuIndexData {
  ensureMenuDefaults();
  return getDoc<MobileSideMenuIndexData>(DOC_MOBILE_SIDEMENU_INDEX)?.data || DEFAULT_MOBILE_SIDEMENU_INDEX;
}

function loadMobileSideMenuItem(id: string): MobileSideMenuItemData | null {
  const docId = `${DOC_MOBILE_SIDEMENU_ITEM_PREFIX}${id}`;
  return getDoc<MobileSideMenuItemData>(docId)?.data || null;
}

export function getMobileSideMenuModel(): MobileSideMenuModel {
  const index = loadMobileSideMenuIndex();
  const items = index.itemIds
    .map(loadMobileSideMenuItem)
    .filter((i): i is MobileSideMenuItemData => !!i);
  return { index, items };
}

export function subscribeMobileSideMenu(onChange: () => void): () => void {
  return subscribeDoc('mobile.sidemenu', onChange);
}

export function updateMobileSideMenuItem(itemId: string, patch: Partial<MobileSideMenuItemData>): void {
  ensureMenuDefaults();
  const docId = `${DOC_MOBILE_SIDEMENU_ITEM_PREFIX}${itemId}`;
  const current = getDoc<MobileSideMenuItemData>(docId)?.data || DEFAULT_MOBILE_SIDEMENU_ITEMS.find(i => i.id === itemId);
  if (!current) return;
  const next: MobileSideMenuItemData = { ...current, ...patch, id: itemId };
  setDoc(docId, makeEnvelope(docId, next, nextVer(docId)));
}

export function addMobileSideMenuItem(base?: Partial<MobileSideMenuItemData>): string {
  ensureMenuDefaults();
  const newItemId = newId('custom_');
  const item: MobileSideMenuItemData = {
    id: newItemId,
    label: base?.label || '새 메뉴',
    targetView: base?.targetView || AppView.MOBILE_DASHBOARD,
    iconName: base?.iconName || 'Menu',
    palette: base?.palette || 'slate',
    enabled: base?.enabled ?? true,
  };
  const docId = `${DOC_MOBILE_SIDEMENU_ITEM_PREFIX}${newItemId}`;
  setDoc(docId, makeEnvelope(docId, item, nextVer(docId)));

  const index = loadMobileSideMenuIndex();
  const nextIndex: MobileSideMenuIndexData = { ...index, itemIds: [...index.itemIds, newItemId] };
  setDoc(DOC_MOBILE_SIDEMENU_INDEX, makeEnvelope(DOC_MOBILE_SIDEMENU_INDEX, nextIndex, nextVer(DOC_MOBILE_SIDEMENU_INDEX)));
  return newItemId;
}

export function removeMobileSideMenuItem(itemId: string): void {
  const index = loadMobileSideMenuIndex();
  const nextIndex: MobileSideMenuIndexData = { ...index, itemIds: index.itemIds.filter(id => id !== itemId) };
  setDoc(DOC_MOBILE_SIDEMENU_INDEX, makeEnvelope(DOC_MOBILE_SIDEMENU_INDEX, nextIndex, nextVer(DOC_MOBILE_SIDEMENU_INDEX)));
  removeDoc(`${DOC_MOBILE_SIDEMENU_ITEM_PREFIX}${itemId}`);
}

export function reorderMobileSideMenuItem(itemId: string, dir: -1 | 1): void {
  const index = loadMobileSideMenuIndex();
  const nextIndex: MobileSideMenuIndexData = { ...index, itemIds: moveId(index.itemIds, itemId, dir) };
  setDoc(DOC_MOBILE_SIDEMENU_INDEX, makeEnvelope(DOC_MOBILE_SIDEMENU_INDEX, nextIndex, nextVer(DOC_MOBILE_SIDEMENU_INDEX)));
}

// ---------------- Backup / Restore ----------------

export function exportAllConfigDocs(): ConfigBackup {
  ensureMenuDefaults();
  const ids = listDocIds();
  const docs: Record<string, any> = {};
  for (const docId of ids) {
    const env = getDoc<any>(docId);
    if (env) docs[docId] = env;
  }
  return { exportedAt: Date.now(), app: 'ilkkun', docs };
}

export function importAllConfigDocs(backup: ConfigBackup): { ok: boolean; message: string } {
  if (!backup || backup.app !== 'ilkkun' || typeof backup.exportedAt !== 'number' || typeof backup.docs !== 'object') {
    return { ok: false, message: '백업 파일 형식이 올바르지 않습니다.' };
  }
  try {
    for (const [docId, env] of Object.entries(backup.docs)) {
      if (!env || typeof env !== 'object') continue;
      // basic sanity
      if (typeof (env as any).id !== 'string' || typeof (env as any).version !== 'number' || typeof (env as any).updatedAt !== 'number') continue;
      setDoc(docId, env as any);
    }
    return { ok: true, message: '백업을 불러왔습니다.' };
  } catch {
    return { ok: false, message: '백업 불러오기에 실패했습니다.' };
  }
}

export function resetMenusToDefaults(): void {
  // Remove all menu docs then re-seed.
  const ids = listDocIds();
  for (const docId of ids) {
    if (docId.startsWith('admin.sidebar') || docId.startsWith('mobile.dashboard') || docId.startsWith('mobile.sidemenu')) {
      removeDoc(docId);
    }
  }
  ensureMenuDefaults();
}

// Utility: permission
export function hasMinGrade(userGrade: AdminGrade, min?: AdminGrade): boolean {
  if (!min) return true;
  // A > B > C ... depends on enum ordering.
  // We'll map to numeric weights to be safe.
  const weight = (g: AdminGrade) => {
    switch (g) {
      case AdminGrade.A: return 3;
      case AdminGrade.B: return 2;
      case AdminGrade.C: return 1;
      default: return 0;
    }
  };
  return weight(userGrade) >= weight(min);
}
