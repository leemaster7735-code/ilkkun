import { getDoc, listDocIds, removeDocSilent, setDocSilent, subscribeChanges } from './configStore';
import type { AdminSidebarIndexData, AdminSidebarItemData, ConfigEnvelope } from './configTypes';
import { isRemoteSyncableDocId, REMOTE_SYNC_DOC_PREFIXES } from './syncableConfigDocs';
import { DOC_MOBILE_BANK_DEPOSIT } from '../payment/bankDepositConfigDoc';
import {
  ensureMenuDefaults,
  ADMIN_SIDEBAR_LABEL_SCHEMA,
  PURGE_ADMIN_SIDEBAR_ITEM_DOC_IDS,
  REMOVED_ADMIN_SIDEBAR_ITEM_IDS,
  LEGACY_ADMIN_SIDEBAR_ITEM_ID_MAP,
  isLegacyLeaseSidebarItem,
  collectAdminSidebarRemoteSyncDocIds,
} from './menuDefaults';
import { DOC_ADMIN_SIDEBAR_INDEX, DOC_ADMIN_SIDEBAR_ITEM_PREFIX } from './configKeys';

type RemoteChange = {
  docId: string;
  action: 'upsert' | 'delete';
  version?: number;
  updatedAt?: number;
};

/**
 * 모바일 `getApiBaseUrl()`과 동일한 규칙: 호스트만 있으면 `/api`를 붙이고,
 * 이미 `.../api` 또는 `.../api/v1` 형태면 그대로 둡니다.
 * (경로는 `/config/...` 로 붙여 `https://호스트/api/v1/config/...` 가 되도록)
 */
function apiBase(): string {
  const raw = (import.meta as any).env?.VITE_CONFIG_API_BASE_URL as string | undefined;
  const t = String(raw || '').trim().replace(/\/$/, '');
  if (!t) return '';
  if (/\/api(\/v\d+)?$/i.test(t)) return t;
  return `${t}/api`;
}

function isEnabled(): boolean {
  return apiBase().length > 0;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const method = String(init?.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {};
  const incoming = init?.headers;
  if (incoming instanceof Headers) {
    incoming.forEach((v, k) => {
      headers[k] = v;
    });
  } else if (incoming && typeof incoming === 'object') {
    Object.assign(headers, incoming as Record<string, string>);
  }
  // GET/HEAD 에 Content-Type 을 붙이면 «비단순» 요청이 되어 OPTIONS 프리플라이트가 생기고,
  // 프록시·캐시 조합에서 CORS 오류처럼 보일 수 있음(admin.ilkkun.store → ilkkun.store/api).
  if (method !== 'GET' && method !== 'HEAD') {
    if (!headers['Content-Type'] && !headers['content-type']) {
      headers['Content-Type'] = 'application/json';
    }
  }
  const res = await fetch(`${apiBase()}${path}`, { ...init, headers });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${res.statusText} ${text}`);
  }
  return (await res.json()) as T;
}

let started = false;
let bootstrapped = false;
let es: EventSource | null = null;
let unsub: (() => void) | null = null;
const pending = new Set<string>();

const SIDEBAR_REMOTE_MIGRATION_SESSION_KEY = 'ilkkun:admin:sidebar-remote-migration-v10';

function sidebarRemoteMigrationSessionDone(): boolean {
  try {
    return sessionStorage.getItem(SIDEBAR_REMOTE_MIGRATION_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function markSidebarRemoteMigrationSessionDone(): void {
  try {
    sessionStorage.setItem(SIDEBAR_REMOTE_MIGRATION_SESSION_KEY, '1');
  } catch {
    /* ignore */
  }
}

function pingBankDepositUi(docId: string) {
  if (docId !== DOC_MOBILE_BANK_DEPOSIT) return;
  try {
    window.dispatchEvent(new CustomEvent('ilkkun-deposit-settings'));
  } catch {
    /* ignore */
  }
}

async function bootstrapFromServer(prefixes: string[]) {
  for (const prefix of prefixes) {
    try {
      const data = await fetchJson<{ docs: Record<string, ConfigEnvelope<any>> }>(`/config/prefix/${encodeURIComponent(prefix)}`);
      for (const [docId, env] of Object.entries(data.docs || {})) {
        if (!env || typeof env !== 'object') continue;
        if (typeof (env as any).id !== 'string') continue;
        setDocSilent(docId, env as any);
        pingBankDepositUi(docId);
      }
    } catch {
      // ignore individual prefix failures
    }
  }
}

function realEstateSidebarNeedsLabelFix(): boolean {
  const reDoc = getDoc<AdminSidebarItemData>(`${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}real_estate_info`);
  const data = reDoc?.data;
  if (!data) return true;
  if (data.label !== '부동산') return true;
  const subs = data.subItems ?? [];
  const want = ['부동산등록', '부동산완료'];
  if (subs.length < 2) return true;
  for (let i = 0; i < 2; i++) {
    if (subs[i]?.label !== want[i]) return true;
  }
  return false;
}

function adminSidebarNeedsRemotePush(): boolean {
  const index = getDoc<AdminSidebarIndexData>(DOC_ADMIN_SIDEBAR_INDEX);
  if (!index || (index.data.schema ?? 1) < ADMIN_SIDEBAR_LABEL_SCHEMA) return true;

  for (const section of index.data.sections ?? []) {
    if (section.id !== 'overview' || section.type !== 'items') continue;
    for (const itemId of section.itemIds ?? []) {
      if ((REMOVED_ADMIN_SIDEBAR_ITEM_IDS as readonly string[]).includes(itemId)) return true;
      if (LEGACY_ADMIN_SIDEBAR_ITEM_ID_MAP[itemId] && LEGACY_ADMIN_SIDEBAR_ITEM_ID_MAP[itemId] !== itemId) {
        return true;
      }
    }
  }

  for (const legacyId of PURGE_ADMIN_SIDEBAR_ITEM_DOC_IDS) {
    if (getDoc(`${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}${legacyId}`)) return true;
  }

  for (const docId of listDocIds(DOC_ADMIN_SIDEBAR_ITEM_PREFIX)) {
    const data = getDoc<AdminSidebarItemData>(docId)?.data;
    if (data && isLegacyLeaseSidebarItem(data)) return true;
  }

  if (realEstateSidebarNeedsLabelFix()) return true;

  const reLabel = String(getDoc<AdminSidebarItemData>(`${DOC_ADMIN_SIDEBAR_ITEM_PREFIX}real_estate_info`)?.data?.label || '').trim();
  if (reLabel === '상점승계' || reLabel === '점포임대' || reLabel === '상점임대') return true;
  return false;
}

async function flushAdminSidebarMigrationToServer(): Promise<void> {
  ensureMenuDefaults('admin');
  const ids = collectAdminSidebarRemoteSyncDocIds();
  for (const docId of ids) {
    await pushOne(docId);
  }
}

async function pushAdminSidebarMigrationOnce(needsPush: boolean): Promise<void> {
  if (sidebarRemoteMigrationSessionDone()) return;
  if (!needsPush) {
    markSidebarRemoteMigrationSessionDone();
    return;
  }
  await flushAdminSidebarMigrationToServer();
  if (!adminSidebarNeedsRemotePush()) {
    markSidebarRemoteMigrationSessionDone();
  }
}

async function pullOne(docId: string) {
  try {
    const data = await fetchJson<{ doc: ConfigEnvelope<any> | null }>(`/config/docs/${encodeURIComponent(docId)}`);
    if (!data.doc) {
      removeDocSilent(docId);
    } else {
      setDocSilent(docId, data.doc);
    }
    if (docId.startsWith('admin.sidebar.')) {
      ensureMenuDefaults('admin', { silent: true });
    }
    pingBankDepositUi(docId);
  } catch {
    // ignore
  }
}

async function pushOne(docId: string) {
  if (!isRemoteSyncableDocId(docId)) return;
  const env = getDoc<any>(docId);
  try {
    if (!env) {
      // 로컬에 없는 doc DELETE 는 purge 1회만 — 매 부팅마다 4건씩 DELETE 하면 새로고침·Node 재시작 시 멈춤처럼 보임
      return;
    }
    await fetchJson(`/config/docs/${encodeURIComponent(docId)}`, {
      method: 'PUT',
      body: JSON.stringify({ doc: env }),
    });
  } catch {
    // If server is offline, just keep local changes.
  }
}

function flushPending() {
  const ids = Array.from(pending);
  pending.clear();
  ids.forEach((id) => {
    void pushOne(id);
  });
}

function connectEventStream(prefixes: string[]) {
  try {
    const url = `${apiBase()}/config/stream?prefix=${encodeURIComponent(prefixes.join(','))}`;
    es = new EventSource(url);
    es.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data) as RemoteChange;
        if (!msg?.docId) return;
        // Pull actual doc to keep one code path.
        void pullOne(msg.docId);
      } catch {
        // ignore
      }
    };
    es.onerror = () => {
      // Browser will auto-retry. No-op.
    };
  } catch {
    // ignore
  }
}

/**
 * Start syncing menu config docs with the config server.
 *
 * How it works (to keep existing code synchronous):
 * - localStorage remains the app's fast cache
 * - on boot, we pull server docs into localStorage (silent)
 * - we listen for local changes and push them to the server (debounced)
 * - we listen to server SSE and pull changed docs into localStorage
 */
export function startRemoteConfigSync(prefixes: readonly string[] = REMOTE_SYNC_DOC_PREFIXES): () => void {
  if (started) return stopRemoteConfigSync;
  if (!isEnabled()) return () => {};

  started = true;

  // 1) Bootstrap from server before uploading anything.
  void (async () => {
    await bootstrapFromServer(prefixes);
    const needsSidebarMigration = adminSidebarNeedsRemotePush();
    ensureMenuDefaults('admin', { silent: true });
    await pushAdminSidebarMigrationOnce(needsSidebarMigration);
    bootstrapped = true;
    flushPending();
    connectEventStream(prefixes);
  })();

  // 2) Push local changes (after bootstrap).
  let timer: any = null;
  const queue = new Set<string>();

  unsub = subscribeChanges((docId) => {
    if (!isRemoteSyncableDocId(docId)) return;
    // Wait until bootstrap is done to avoid overwriting server with defaults.
    if (!bootstrapped) {
      pending.add(docId);
      return;
    }
    queue.add(docId);
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      const ids = Array.from(queue);
      queue.clear();
      ids.forEach((id) => void pushOne(id));
    }, 250);
  });

  return stopRemoteConfigSync;
}

export function stopRemoteConfigSync(): void {
  started = false;
  bootstrapped = false;
  pending.clear();
  if (es) {
    es.close();
    es = null;
  }
  if (unsub) {
    unsub();
    unsub = null;
  }
}

/**
 * For admin tools: export ALL docs from server (if enabled), otherwise local.
 */
export async function exportAllFromServerOrLocal(): Promise<Record<string, ConfigEnvelope<any>>> {
  if (isEnabled()) {
    try {
      const data = await fetchJson<{ docs: Record<string, ConfigEnvelope<any>> }>(`/config/all`);
      return data.docs || {};
    } catch {
      // fallthrough to local
    }
  }
  const docs: Record<string, ConfigEnvelope<any>> = {};
  for (const id of listDocIds()) {
    const env = getDoc<any>(id);
    if (env) docs[id] = env;
  }
  return docs;
}

export async function importAllToServerOrLocal(docs: Record<string, ConfigEnvelope<any>>): Promise<void> {
  if (isEnabled()) {
    try {
      await fetchJson(`/config/import`, { method: 'POST', body: JSON.stringify({ docs }) });
      // Pull them back into local cache to reflect server-normalized versions
      await bootstrapFromServer([...REMOTE_SYNC_DOC_PREFIXES]);
      return;
    } catch {
      // fallthrough to local
    }
  }
  for (const [docId, env] of Object.entries(docs)) {
    if (env && typeof env === 'object') {
      setDocSilent(docId, env as any);
    }
  }
}
