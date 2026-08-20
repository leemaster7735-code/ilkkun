import type { CompressOptions } from './imageCompressor.worker';

const workerSupported = typeof Worker !== 'undefined' && typeof URL !== 'undefined';
let compressorWorker: Worker | null = null;
const pendingResponses = new Map<string, {
  resolve: (value: string) => void;
  reject: (reason?: any) => void;
}>();

function generateRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function createCompressorWorker(): Worker | null {
  try {
    const worker = new Worker(new URL('./imageCompressor.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event: MessageEvent) => {
      const { id, success, dataUrl, message } = event.data as {
        id: string;
        success: boolean;
        dataUrl?: string;
        message?: string;
      };

      const pending = pendingResponses.get(id);
      if (!pending) return;
      pendingResponses.delete(id);

      if (success && typeof dataUrl === 'string') {
        pending.resolve(dataUrl);
      } else {
        pending.reject(new Error(message ?? '이미지 압축 작업 실패'));
      }
    };
    worker.onerror = (error) => {
      for (const pending of pendingResponses.values()) {
        pending.reject(error.error ?? new Error('Worker error'));
      }
      pendingResponses.clear();
    };

    return worker;
  } catch {
    return null;
  }
}

async function compressImageMainThread(file: File, options: CompressOptions = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const maxWidth = options.maxWidth ?? 1920;
    const maxHeight = options.maxHeight ?? 1920;
    const quality = options.quality ?? 0.95;
    const aspect16x9 = options.aspect16x9 ?? false;

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;

      img.onload = () => {
        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;

        let width: number;
        let height: number;
        let sx = 0;
        let sy = 0;
        let sw = srcW;
        let sh = srcH;

        if (aspect16x9) {
          const targetRatio = 16 / 9;
          const srcRatio = srcW / srcH;
          if (srcRatio > targetRatio) {
            sw = Math.round(srcH * targetRatio);
            sx = Math.round((srcW - sw) / 2);
          } else {
            sh = Math.round(srcW / targetRatio);
            sy = Math.round((srcH - sh) / 2);
          }
          width = Math.min(maxWidth, sw);
          height = Math.round(width / targetRatio);
        } else {
          const ratio = Math.min(maxWidth / srcW, maxHeight / srcH);
          width = Math.round(srcW * ratio);
          height = Math.round(srcH * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          reject(new Error('Canvas context failed'));
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);

        const preferredMime = 'image/webp';
        let dataUrl = canvas.toDataURL(preferredMime, quality);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl);
      };

      img.onerror = () => reject(new Error('이미지를 불러올 수 없습니다.'));
    };
    reader.onerror = () => reject(new Error('파일을 읽을 수 없습니다.'));
  });
}

export async function compressImage(file: File, options: CompressOptions = {}): Promise<string> {
  if (!workerSupported) {
    return compressImageMainThread(file, options);
  }

  if (!compressorWorker) {
    compressorWorker = createCompressorWorker();
  }

  if (!compressorWorker) {
    return compressImageMainThread(file, options);
  }

  return new Promise((resolve, reject) => {
    const id = generateRequestId();
    pendingResponses.set(id, { resolve, reject });
    compressorWorker!.postMessage({ id, file, options });
  });
}

