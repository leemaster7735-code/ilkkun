import { compressOneImageWithLibrary } from './compressBannerImageShared';

export type CompressWorkerInbound = { id: string; file: File };
export type CompressWorkerOutbound =
  | { id: string; dataUrl: string }
  | { id: string; error: string };

type WorkerGlobal = typeof globalThis & {
  onmessage: ((ev: MessageEvent<CompressWorkerInbound>) => void) | null;
  postMessage(data: CompressWorkerOutbound): void;
};

const g = globalThis as WorkerGlobal;

g.onmessage = async (ev: MessageEvent<CompressWorkerInbound>) => {
  const { id, file } = ev.data;
  try {
    const dataUrl = await compressOneImageWithLibrary(file);
    g.postMessage({ id, dataUrl });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    g.postMessage({ id, error: msg });
  }
};
