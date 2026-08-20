import { compressOneImageWithLibrary } from './compressBannerImageShared';

import type { CompressWorkerInbound, CompressWorkerOutbound } from './bannerImageCompress.worker';

type Pending = { resolve: (v: string) => void; reject: (e: Error) => void };

const pending = new Map<string, Pending>();

function poolSize(): number {
  const hc = typeof navigator !== 'undefined' ? Number(navigator.hardwareConcurrency) : 4;
  if (!Number.isFinite(hc) || hc < 2) return 2;
  return Math.min(4, Math.max(2, Math.floor(hc / 2)));
}

function attachWorkerPort(w: Worker): void {
  w.addEventListener('message', (ev: MessageEvent<CompressWorkerOutbound>) => {
    const data = ev.data;
    const slot = pending.get(data.id);
    if (!slot) return;
    pending.delete(data.id);
    if ('error' in data && data.error) slot.reject(new Error(data.error));
    else slot.resolve(data.dataUrl);
  });
}

let pool: Worker[] | null = null;

function getPool(): Worker[] | null {
  if (typeof Worker === 'undefined') return null;
  if (pool) return pool;
  const n = poolSize();
  pool = [];
  try {
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./bannerImageCompress.worker.ts', import.meta.url), {
        type: 'module',
      });
      attachWorkerPort(w);
      pool.push(w);
    }
  } catch {
    pool = null;
    return null;
  }
  return pool;
}

let rr = 0;

export async function runBannerCompressJob(file: File): Promise<string> {
  const workers = getPool();
  if (!workers?.length) {
    return compressOneImageWithLibrary(file);
  }

  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2)}`;

  const w = workers[rr++ % workers.length];

  return new Promise<string>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const payload: CompressWorkerInbound = { id, file };
    try {
      w.postMessage(payload);
    } catch (e) {
      pending.delete(id);
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}
