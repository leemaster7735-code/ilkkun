/**
 * PC 관리자 사이드바 원격 설정(admin.sidebar.*) — 레거시 라벨·누락 항목 보정.
 * GET /api/config/prefix/admin.sidebar 응답 시 DB에도 영구 반영.
 */
import { ERRAND_CATEGORY_CANONICAL } from '../../services/errand/errandMatchHistoryRules.mjs';

export const ADMIN_SIDEBAR_LABEL_SCHEMA = 10;

const DOC_INDEX = 'admin.sidebar.index';
const ITEM_PREFIX = 'admin.sidebar.item:';

const OVERVIEW_ORDER = [
  'dashboard',
  'live_matching',
  'real_estate_info',
  'product_auction',
  'errand_info',
  'community_info',
  'chat_info',
  'realtime_monitoring',
  'perf_dashboard',
];

const REMOVED_ITEM_IDS = new Set([
  'lease_info',
  'lease_completed',
  'live_completed',
  'store_transfer_info',
]);

const LEGACY_ITEM_ID_MAP = {
  store_transfer_info: 'real_estate_info',
  lease_info: 'real_estate_info',
};

const PURGE_ITEM_DOC_IDS = ['store_transfer_info', 'lease_info', 'lease_completed', 'live_completed'];

const PINNED_ITEM_IDS = ['live_matching', 'real_estate_info', 'product_auction', 'errand_info', 'chat_info'];

const LEGACY_LABEL_TO_STANDARD = {
  부동산정보: '부동산',
  부동산등록정보: '부동산등록',
  부동산완료정보: '부동산완료',
  상점임대: '부동산',
  상가임대: '부동산',
  점포임대: '부동산',
  상점승계: '부동산',
  상점승계등록: '부동산등록',
  상점승계완료: '부동산완료',
  점포임대등록: '부동산등록',
  점포임대완료: '부동산완료',
  '점포 임대': '부동산',
};

/** @type {Record<string, object>} */
const DEFAULT_BY_ID = {
  live_matching: {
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
  real_estate_info: {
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
  product_auction: {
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
  errand_info: {
    id: 'errand_info',
    label: ERRAND_CATEGORY_CANONICAL,
    tabKey: 'errand_info',
    iconName: 'HandHelping',
    enabled: true,
    stylePreset: 'errand_info',
    subItems: [
      { id: 'errand_active', label: `${ERRAND_CATEGORY_CANONICAL}진행정보`, tabKey: 'errand_info' },
      { id: 'errand_completed', label: `${ERRAND_CATEGORY_CANONICAL}완료정보`, tabKey: 'errand_completed' },
    ],
  },
  chat_info: {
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
};

function isLegacyLeaseSidebarItem(data) {
  if (!data || typeof data !== 'object') return false;
  const id = String(data.id || '').trim();
  const label = String(data.label || '').trim();
  const tabKey = String(data.tabKey || '').trim();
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
  if (LEGACY_LABEL_TO_STANDARD[label] === '부동산') return true;
  if (/lease|store_transfer|점포|상점승|상가임대|상점임대/i.test(`${id} ${tabKey}`)) return true;
  return label === '점포임대' || label === '상점승계' || label === '상점임대' || label === '상가임대' || label.includes('점포임대');
}

function overviewItemIdsNeedLegacyReset(stored) {
  return (Array.isArray(stored) ? stored : []).some(
    (raw) => LEGACY_ITEM_ID_MAP[raw] || REMOVED_ITEM_IDS.has(raw),
  );
}

function defaultOverviewItemIds() {
  return [...OVERVIEW_ORDER];
}

function mergeOverviewItemIds(stored) {
  const base = overviewItemIdsNeedLegacyReset(stored) ? defaultOverviewItemIds() : stored;
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(base) ? base : []) {
    const mapped = LEGACY_ITEM_ID_MAP[raw];
    if (mapped) {
      if (seen.has(mapped)) continue;
      seen.add(mapped);
      out.push(mapped);
      continue;
    }
    if (REMOVED_ITEM_IDS.has(raw)) continue;
    if (seen.has(raw)) continue;
    seen.add(raw);
    out.push(raw);
  }
  for (let i = 0; i < OVERVIEW_ORDER.length; i++) {
    const item = OVERVIEW_ORDER[i];
    if (out.includes(item)) continue;
    let insertAt = out.length;
    for (let j = i - 1; j >= 0; j--) {
      const p = OVERVIEW_ORDER[j];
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

function bumpEnvelope(docId, data, prev) {
  const version = typeof prev?.version === 'number' ? prev.version + 1 : 1;
  return {
    id: docId,
    version,
    updatedAt: Date.now(),
    data,
  };
}

function pinnedItemNeedsUpdate(storedData, def) {
  if (!storedData) return true;
  if (storedData.label !== def.label) return true;
  return JSON.stringify(storedData.subItems ?? []) !== JSON.stringify(def.subItems ?? []);
}

/**
 * @param {Record<string, object>} docs docId → envelope
 * @returns {Record<string, object>}
 */
export function migrateAdminSidebarConfigDocs(docs) {
  if (!docs || typeof docs !== 'object') return docs;
  const out = { ...docs };
  let changed = false;

  for (const itemId of PINNED_ITEM_IDS) {
    const def = DEFAULT_BY_ID[itemId];
    if (!def) continue;
    const docId = `${ITEM_PREFIX}${itemId}`;
    const env = out[docId];
    const stored = env?.data;
    if (!pinnedItemNeedsUpdate(stored, def)) continue;
    out[docId] = bumpEnvelope(docId, { ...(stored && typeof stored === 'object' ? stored : {}), ...def }, env);
    changed = true;
  }

  for (const removedId of REMOVED_ITEM_IDS) {
    const docId = `${ITEM_PREFIX}${removedId}`;
    if (out[docId]) {
      delete out[docId];
      changed = true;
    }
  }

  for (const purgeId of PURGE_ITEM_DOC_IDS) {
    const docId = `${ITEM_PREFIX}${purgeId}`;
    if (out[docId]) {
      delete out[docId];
      changed = true;
    }
  }

  for (const [docId, env] of Object.entries({ ...out })) {
    if (!docId.startsWith(ITEM_PREFIX)) continue;
    const data = env?.data;
    if (data && isLegacyLeaseSidebarItem(data)) {
      delete out[docId];
      changed = true;
    }
  }

  const indexEnv = out[DOC_INDEX];
  const indexData = indexEnv?.data;
  if (indexData && Array.isArray(indexData.sections)) {
    const nextSections = indexData.sections.map((section) => {
      if (section?.id !== 'overview' || section?.type !== 'items' || !Array.isArray(section.itemIds)) {
        return section;
      }
      const merged = mergeOverviewItemIds(section.itemIds);
      const itemIdsChanged = JSON.stringify(merged) !== JSON.stringify(section.itemIds);
      if (!itemIdsChanged && (indexData.schema ?? 1) >= ADMIN_SIDEBAR_LABEL_SCHEMA) return section;
      changed = true;
      return { ...section, itemIds: merged };
    });
    const schemaStale = (indexData.schema ?? 1) < ADMIN_SIDEBAR_LABEL_SCHEMA;
    if (schemaStale || JSON.stringify(nextSections) !== JSON.stringify(indexData.sections)) {
      out[DOC_INDEX] = bumpEnvelope(
        DOC_INDEX,
        { ...indexData, schema: ADMIN_SIDEBAR_LABEL_SCHEMA, sections: nextSections },
        indexEnv,
      );
      changed = true;
    }
  } else if (!indexEnv) {
    out[DOC_INDEX] = bumpEnvelope(DOC_INDEX, {
      schema: ADMIN_SIDEBAR_LABEL_SCHEMA,
      sections: [
        {
          id: 'overview',
          title: 'Overview',
          type: 'items',
          enabled: true,
          itemIds: [...OVERVIEW_ORDER],
        },
      ],
    });
    changed = true;
  }

  for (const itemId of PINNED_ITEM_IDS) {
    const docId = `${ITEM_PREFIX}${itemId}`;
    if (out[docId]) continue;
    out[docId] = bumpEnvelope(docId, DEFAULT_BY_ID[itemId], null);
    changed = true;
  }

  return changed ? out : docs;
}

/**
 * admin.sidebar 마이그레이션 결과를 DB/맵에 반영.
 * @returns {Promise<{ payload: Record<string, object>, changed: boolean }>}
 */
export async function persistMigratedAdminSidebarDocs(map, rawDocs, persistDoc, deleteDoc, broadcast) {
  const payload = migrateAdminSidebarConfigDocs(rawDocs);
  if (payload === rawDocs) {
    return { payload: rawDocs, changed: false };
  }

  const payloadIds = new Set(Object.keys(payload));
  for (const [id, env] of Object.entries(payload)) {
    const prev = rawDocs[id];
    if (prev === env) continue;
    const normalized = await persistDoc(id, env);
    map.set(id, normalized);
    broadcast?.({ docId: id, action: 'upsert' });
  }

  for (const id of Object.keys(rawDocs)) {
    if (payloadIds.has(id)) continue;
    map.delete(id);
    await deleteDoc(id);
    broadcast?.({ docId: id, action: 'delete' });
  }

  return { payload, changed: true };
}
