import { getApiBaseUrl } from '../api/apiConfig';
import { getDoc, listDocIds, removeDocSilent, setDocSilent, subscribeChanges } from './configStore';
import type { ConfigEnvelope } from './configTypes';
import { isRemoteSyncableDocId, REMOTE_SYNC_DOC_PREFIXES } from './syncableConfigDocs';
import { DOC_MOBILE_BANK_DEPOSIT } from '../payment/bankDepositConfigDoc';
import { emitEvent, EVENT_TOPICS } from '@ilkkun/api';

type RemoteChange = {
  docId: string;
  action: 'upsert' | 'delete';
  version?: number;
  updatedAt?: number;
};

/** Remote config sync runs only when the build had VITE_CONFIG_API_BASE_URL set (same as previous apiBase() guard). */
function isEnabled(): boolean {
  const v = (import.meta as any).env?.VITE_CONFIG_API_BASE_URL as string | undefined;
  return !!(v && String(v).trim());
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  // path is under API root, e.g. /config/... — getApiBaseUrl() already ends with /api (no /api/api/...)
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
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
let pushDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let visListenerInstalled = false;
let activePrefixes: readonly string[] = REMOTE_SYNC_DOC_PREFIXES;
const pending = new Set<string>();
let reconnectAttempt = 0;

function pingBankDepositUi(docId: string) {
  if (docId !== DOC_MOBILE_BANK_DEPOSIT) return;
  try {
    emitEvent(EVENT_TOPICS.DEPOSIT_SETTINGS_CHANGED);
  } catch {
    /* ignore */
  }
}

async function bootstrapFromServer(prefixes: readonly string[]) {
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

async function pullOne(docId: string) {
  try {
    const data = await fetchJson<{ doc: ConfigEnvelope<any> | null }>(`/config/docs/${encodeURIComponent(docId)}`);
    if (!data.doc) {
      removeDocSilent(docId);
    } else {
      setDocSilent(docId, data.doc);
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
      await fetchJson(`/config/docs/${encodeURIComponent(docId)}`, { method: 'DELETE' });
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

function closeEventStream(): void {
  if (reconnectTimer != null) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (es) {
    try {
      es.close();
    } catch {
      /* ignore */
    }
    es = null;
  }
}

function connectEventStream(prefixes: readonly string[]) {
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
  closeEventStream();
  try {
    const url = `${getApiBaseUrl()}/config/stream?prefix=${encodeURIComponent(prefixes.join(','))}`;
    es = new EventSource(url);
    es.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data) as RemoteChange;
        if (!msg?.docId) return;
        void pullOne(msg.docId);
      } catch {
        /* ignore */
      }
    };
    /** 브라우저 기본 무한 재연결은 APK CPU 발열 원인 — 직접 백오프 */
    es.onerror = () => {
      closeEventStream();
      if (!started) return;
      reconnectAttempt += 1;
      const waitMs = Math.min(60_000, 2_000 * 2 ** Math.min(reconnectAttempt, 5));
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!started) return;
        connectEventStream(activePrefixes);
      }, waitMs);
    };
    es.onopen = () => {
      reconnectAttempt = 0;
    };
  } catch {
    /* ignore */
  }
}

function onConfigVis(): void {
  if (!started) return;
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
    closeEventStream();
    return;
  }
  connectEventStream(activePrefixes);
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
  activePrefixes = prefixes;
  reconnectAttempt = 0;

  if (!visListenerInstalled && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onConfigVis);
    visListenerInstalled = true;
  }

  // 1) Bootstrap from server before uploading anything.
  void (async () => {
    await bootstrapFromServer(prefixes);
    bootstrapped = true;
    flushPending();
    connectEventStream(prefixes);
  })();

  // 2) Push local changes (after bootstrap).
  const queue = new Set<string>();

  unsub = subscribeChanges((docId) => {
    if (!isRemoteSyncableDocId(docId)) return;
    // Wait until bootstrap is done to avoid overwriting server with defaults.
    if (!bootstrapped) {
      pending.add(docId);
      return;
    }
    queue.add(docId);
    if (pushDebounceTimer != null) clearTimeout(pushDebounceTimer);
    pushDebounceTimer = setTimeout(() => {
      pushDebounceTimer = null;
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
  reconnectAttempt = 0;
  if (pushDebounceTimer != null) {
    clearTimeout(pushDebounceTimer);
    pushDebounceTimer = null;
  }
  closeEventStream();
  if (visListenerInstalled && typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', onConfigVis);
    visListenerInstalled = false;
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
