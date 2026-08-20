export interface CompressOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  aspect16x9?: boolean;
}

interface CompressRequest {
  id: string;
  file: File;
  options: CompressOptions;
}

interface CompressSuccess {
  id: string;
  success: true;
  dataUrl: string;
}

interface CompressFailure {
  id: string;
  success: false;
  message: string;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === 'string') {
        resolve(result);
      } else {
        reject(new Error('Blob to DataURL 변환 실패'));
      }
    };
    reader.onerror = () => reject(new Error('Blob 변환 중 파일 읽기 실패'));
    reader.readAsDataURL(blob);
  });
}

function getTargetDimensions(
  srcW: number,
  srcH: number,
  maxWidth: number,
  maxHeight: number,
  aspect16x9: boolean
) {
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;
  let width: number;
  let height: number;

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
    const ratio = Math.min(maxWidth / srcW, maxHeight / srcH, 1);
    width = Math.round(srcW * ratio);
    height = Math.round(srcH * ratio);
  }

  return { sx, sy, sw, sh, width, height };
}

async function compressImageWorker(file: File, options: CompressOptions): Promise<string> {
  const maxWidth = options.maxWidth ?? 1920;
  const maxHeight = options.maxHeight ?? 1920;
  const quality = options.quality ?? 0.95;
  const aspect16x9 = options.aspect16x9 ?? false;

  const imageBitmap = await createImageBitmap(file);
  const { sx, sy, sw, sh, width, height } = getTargetDimensions(
    imageBitmap.width,
    imageBitmap.height,
    maxWidth,
    maxHeight,
    aspect16x9,
  );

  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    imageBitmap.close();
    throw new Error('OffscreenCanvas 컨텍스트를 가져오지 못했습니다.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(imageBitmap, sx, sy, sw, sh, 0, 0, width, height);
  imageBitmap.close();

  let blob = await canvas.convertToBlob({ type: 'image/webp', quality });
  if (!blob || !blob.type.startsWith('image/webp')) {
    blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
  }

  if (!blob) {
    throw new Error('이미지 블롭 변환에 실패했습니다.');
  }

  return await blobToDataUrl(blob);
}

self.onmessage = async (event: MessageEvent<CompressRequest>) => {
  const { id, file, options } = event.data;
  try {
    const dataUrl = await compressImageWorker(file, options);
    const response: CompressSuccess = { id, success: true, dataUrl };
    self.postMessage(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const response: CompressFailure = { id, success: false, message };
    self.postMessage(response);
  }
};