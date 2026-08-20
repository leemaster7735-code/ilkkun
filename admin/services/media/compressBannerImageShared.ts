import imageCompression from 'browser-image-compression';
import type { Options } from 'browser-image-compression';

export const SKIP_COMPRESSION_TYPES = new Set(['image/gif', 'image/svg+xml']);

/** 이미 작은 원본은 재인코딩 생략 */
export const SMALL_FILE_BYTES_THRESHOLD = 96 * 1024;

export const RASTER_MAX_WIDTH_OR_HEIGHT = 1920;

/**
 * 요청 본문(data URL)이 이 길이 이상이면 저장 직전 한 번 더 워커 압축 시도.
 * `maxSizeMB` 1.2 기준 base64 약 1.6MB 까지 허용.
 */
export const LARGE_DATA_URL_CHARS_THRESHOLD = 1_650_000;

/**
 * 배너 이미지 압축 옵션 (맛대맛 슬라이드급 선명도 — 과압축 완화).
 *  - `maxSizeMB: 1.2` — 1200×600·1200×250 JPEG 고품질
 *  - `initialQuality: 0.92` (JPEG)
 *  - `maxWidthOrHeight: 1920` — Retina 3x 풀폭 대응
 */
export function buildRasterCompressionOptions(isPng: boolean): Options {
  return {
    maxSizeMB: 1.2,
    maxWidthOrHeight: RASTER_MAX_WIDTH_OR_HEIGHT,
    /** 전용 번들 워커 안에서는 중첩 워커·CDN libURL 로드를 피함 */
    useWebWorker: false,
    maxIteration: 5,
    initialQuality: isPng ? 0.94 : 0.92,
    fileType: isPng ? 'image/png' : 'image/jpeg',
  };
}

/**
 * 단일 File → data URL (GIF/SVG·극소 파일 스킵, 나머지 강한 압축).
 * 브라우저 전용 워커에서 호출해도 되고, Worker 미지원 시 메인 스레드 폴백에도 동일 함수 사용.
 */
export async function compressOneImageWithLibrary(file: File): Promise<string> {
  if (!file.type.startsWith('image/') || SKIP_COMPRESSION_TYPES.has(file.type)) {
    return imageCompression.getDataUrlFromFile(file);
  }

  if (file.size > 0 && file.size < SMALL_FILE_BYTES_THRESHOLD) {
    return imageCompression.getDataUrlFromFile(file);
  }

  const isPng = file.type === 'image/png';

  try {
    const compressed = await imageCompression(file, buildRasterCompressionOptions(isPng));
    return imageCompression.getDataUrlFromFile(compressed);
  } catch {
    return imageCompression.getDataUrlFromFile(file);
  }
}
