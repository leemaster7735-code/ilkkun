/**
 * 배너 이미지 업로드·저장 경량화.
 *
 * 현재 Node `/api/mobile-banners`, `/api/mobile-page-banners/:slot` 은 JSON 본문에 배너 객체를 담고
 * `image` 에 data URL 또는 https URL 문자열을 넣는 계약입니다. multipart 로 바이너리만 분리하려면
 * 정적 파일 저장(Nginx·디스크/S3)·공개 URL·모바일 앱 캐시 동작까지 함께 설계하는 편이 안전합니다.
 */

import { LARGE_DATA_URL_CHARS_THRESHOLD } from './compressBannerImageShared';
import { runBannerCompressJob } from './bannerImageCompressPool';

export async function compressImageFileForBannerDataUrl(file: File): Promise<string> {
  return runBannerCompressJob(file);
}

/** 여러 장 동시 업로드·저장 전 처리 시 병렬 압축 */
export async function compressImageFilesForBannerDataUrlsParallel(files: readonly File[]): Promise<string[]> {
  return Promise.all(files.map((f) => runBannerCompressJob(f)));
}

/**
 * 저장 직전에만: 매우 큰 data URL 배너를 병렬로 한 번 더 줄여 PUT 본문 크기·시간을 줄임.
 */
export async function shrinkBannerImagesForUploadIfLarge<T extends { image?: string }>(
  items: readonly T[],
): Promise<T[]> {
  return Promise.all(
    items.map(async (item) => {
      const img = String(item.image || '');
      if (!img.startsWith('data:image') || img.length < LARGE_DATA_URL_CHARS_THRESHOLD) return item;
      try {
        const blob = await (await fetch(img)).blob();
        if (!blob.type.startsWith('image/')) return item;
        const file = new File([blob], 'banner', { type: blob.type });
        const dataUrl = await runBannerCompressJob(file);
        return { ...item, image: dataUrl };
      } catch {
        return item;
      }
    }),
  );
}
