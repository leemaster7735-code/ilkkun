/**
 * 고객지원 채팅 — 전송용 이미지 기본 규격 (한 변 최대, 비율 유지 후 JPEG)
 * 이 값으로만 리사이즈하여 메시지에 실립니다.
 */
export const CHAT_MESSAGE_IMAGE_MAX_SIDE_PX = 480;
export const CHAT_MESSAGE_IMAGE_JPEG_QUALITY = 0.78;

const IMAGE_EXT = /\.(jpe?g|png|gif|webp|bmp|heic|heif|avif)$/i;

export function isLikelyImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  return IMAGE_EXT.test(file.name);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = typeof r.result === 'string' ? r.result : '';
      if (!s) reject(new Error('파일을 읽지 못했습니다.'));
      else resolve(s);
    };
    r.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
    r.readAsDataURL(file);
  });
}

function drawToJpegDataUrl(source: CanvasImageSource, sw: number, sh: number): string | null {
  try {
    const scale = Math.min(1, CHAT_MESSAGE_IMAGE_MAX_SIDE_PX / Math.max(sw, sh));
    const cw = Math.max(1, Math.round(sw * scale));
    const ch = Math.max(1, Math.round(sh * scale));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(source, 0, 0, cw, ch);
    return canvas.toDataURL('image/jpeg', CHAT_MESSAGE_IMAGE_JPEG_QUALITY);
  } catch {
    return null;
  }
}

async function fromImageBitmap(file: File): Promise<string | null> {
  if (typeof createImageBitmap !== 'function') return null;
  let bmp: ImageBitmap | null = null;
  try {
    try {
      bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      bmp = await createImageBitmap(file);
    }
    const out = drawToJpegDataUrl(bmp, bmp.width, bmp.height);
    return out;
  } catch {
    return null;
  } finally {
    if (bmp) {
      try {
        bmp.close();
      } catch {
        /* ignore */
      }
    }
  }
}

function fromObjectUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      void (async () => {
        try {
          if (typeof img.decode === 'function') {
            await img.decode().catch(() => {});
          }
          const w = img.naturalWidth;
          const h = img.naturalHeight;
          if (!w || !h) {
            URL.revokeObjectURL(url);
            resolve(null);
            return;
          }
          const out = drawToJpegDataUrl(img, w, h);
          URL.revokeObjectURL(url);
          resolve(out);
        } catch {
          URL.revokeObjectURL(url);
          resolve(null);
        }
      })();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function fromDataUrlSrc(dataUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      void (async () => {
        try {
          if (typeof img.decode === 'function') {
            await img.decode().catch(() => {});
          }
          const w = img.naturalWidth;
          const h = img.naturalHeight;
          if (!w || !h) {
            resolve(null);
            return;
          }
          resolve(drawToJpegDataUrl(img, w, h));
        } catch {
          resolve(null);
        }
      })();
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/**
 * 첨부 파일을 채팅 전송 규격 JPEG data URL 로 변환합니다.
 * (createImageBitmap → blob URL Image → raw dataURL 순 시도)
 */
export async function encodeImageFileForChatMessage(file: File): Promise<string> {
  if (!isLikelyImageFile(file)) {
    throw new Error('이미지 파일만 첨부할 수 있습니다.');
  }

  const a = await fromImageBitmap(file);
  if (a) return a;

  const b = await fromObjectUrl(file);
  if (b) return b;

  if (file.size > 12 * 1024 * 1024) {
    throw new Error('이미지가 너무 큽니다. 12MB 이하 파일로 시도해 주세요.');
  }

  const raw = await readFileAsDataUrl(file);
  const c = await fromDataUrlSrc(raw);
  if (c) return c;

  return raw;
}
