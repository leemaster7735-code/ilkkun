import { ConfigEnvelope } from './configTypes';
import { lsKey } from './configKeys';

/**
 * Simple localStorage config store.
 * - Same-tab updates: CustomEvent
 * - Cross-tab updates: built-in 'storage' event
 */
export const EVENT_NAME = 'ilkkun_config_changed';

export type ConfigChangeEvent = {
  docId: string;
};

function safeParse(json: string | null): any {
  if (!json) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export function getDoc<T>(docId: string): ConfigEnvelope<T> | null {
  try {
    const raw = localStorage.getItem(lsKey(docId));
    const parsed = safeParse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.id !== 'string' || typeof parsed.version !== 'number' || typeof parsed.updatedAt !== 'number') {
      return null;
    }
    return parsed as ConfigEnvelope<T>;
  } catch {
    return null;
  }
}

function writeLocal(docId: string, value: string | null, emit: boolean): void {
  try {
    const key = lsKey(docId);
    if (value === null) {
      if (localStorage.getItem(key) === null) return;
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
    if (emit) {
      window.dispatchEvent(new CustomEvent<ConfigChangeEvent>(EVENT_NAME, { detail: { docId } } as any));
    }
  } catch {
    // ignore (private mode / quota / SSR)
  }
}

/**
 * Write a config envelope to localStorage and notify listeners.
 */
export function setDoc<T>(docId: string, envelope: ConfigEnvelope<T>): void {
  writeLocal(docId, JSON.stringify(envelope), true);
}

/**
 * Write a config envelope to localStorage WITHOUT emitting change events.
 * Use this for remote sync bootstrap to avoid feedback loops.
 */
export function setDocSilent<T>(docId: string, envelope: ConfigEnvelope<T>): void {
  writeLocal(docId, JSON.stringify(envelope), false);
}

export function removeDoc(docId: string): void {
  writeLocal(docId, null, true);
}

export function removeDocSilent(docId: string): void {
  writeLocal(docId, null, false);
}

/**
 * Subscribe to ALL config changes, receiving the docId that changed.
 */
export function subscribeChanges(onChange: (docId: string) => void): () => void {
  const handleCustom = (e: Event) => {
    const ce = e as CustomEvent<ConfigChangeEvent>;
    const changed = ce?.detail?.docId;
    if (!changed) return;
    onChange(changed);
  };
  const handleStorage = (e: StorageEvent) => {
    if (!e.key || !e.key.startsWith('ilkkun:cfg:')) return;
    const changed = e.key.substring('ilkkun:cfg:'.length);
    onChange(changed);
  };
  window.addEventListener(EVENT_NAME, handleCustom as any);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(EVENT_NAME, handleCustom as any);
    window.removeEventListener('storage', handleStorage);
  };
}

export function listDocIds(prefix?: string): string[] {
  try {
    const ids: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (!key.startsWith('ilkkun:cfg:')) continue;
      const docId = key.substring('ilkkun:cfg:'.length);
      if (prefix && !docId.startsWith(prefix)) continue;
      ids.push(docId);
    }
    return ids;
  } catch {
    return [];
  }
}

export function subscribeDoc(docId: string | '*', onChange: () => void): () => void {
  const handleCustom = (e: Event) => {
    const ce = e as CustomEvent<ConfigChangeEvent>;
    const changed = ce?.detail?.docId;
    if (!changed) return;
    if (docId === '*' || changed === docId || changed.startsWith(docId)) {
      onChange();
    }
  };

  const handleStorage = (e: StorageEvent) => {
    if (!e.key || !e.key.startsWith('ilkkun:cfg:')) return;
    const changed = e.key.substring('ilkkun:cfg:'.length);
    if (docId === '*' || changed === docId || changed.startsWith(docId)) {
      onChange();
    }
  };

  window.addEventListener(EVENT_NAME, handleCustom as any);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(EVENT_NAME, handleCustom as any);
    window.removeEventListener('storage', handleStorage);
  };
}
