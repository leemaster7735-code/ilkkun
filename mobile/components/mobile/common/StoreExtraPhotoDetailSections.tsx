import React from 'react';
import { appendDetailModalImageParams } from '../../../services/api/mediaUrl';
import {
  STORE_REG_INNER_PANEL,
  STORE_REG_NOTE_FIELD,
  STORE_REG_PHOTO_FRAME,
  STORE_REG_SECTION_BODY,
  STORE_REG_SECTION_NUM,
  STORE_REG_SECTION_SHELL,
  STORE_REG_SECTION_SUBHEAD,
  STORE_REG_SECTION_TITLE,
} from './storeListingSectionStyles';

export type StoreExtraPhotoDetailSectionsProps = {
  photos: string[];
  notes: string[];
  sectionTitle?: string;
  sectionNum?: number;
  className?: string;
};

/**
 * 부동산 상세 — 등록 폼 「매장사진 추가」와 동일
 * (섹션 셸 · aspect 4:3 · 사진 N 설명 · 0/100자)
 */
export function StoreExtraPhotoDetailSections({
  photos,
  notes,
  sectionTitle = '매장사진 추가 (최대 5장)',
  sectionNum = 2,
  className = '',
}: StoreExtraPhotoDetailSectionsProps) {
  const slots = photos
    .map((url, idx) => ({ url: String(url || '').trim(), idx }))
    .filter((s) => s.url);
  if (!slots.length) return null;

  return (
    <div className={`${STORE_REG_SECTION_SHELL} ${className}`.trim()}>
      <div className={STORE_REG_SECTION_SUBHEAD}>
        <span className={STORE_REG_SECTION_NUM}>{sectionNum}</span>
        <span className={STORE_REG_SECTION_TITLE}>{sectionTitle}</span>
      </div>
      <div className={STORE_REG_SECTION_BODY}>
        <div className="w-full min-w-0 max-w-full space-y-3">
          {slots.map(({ url, idx }) => {
            const note = String(notes[idx] || '').trim();
            return (
              <div key={`${url}-${idx}`} className="w-full min-w-0 max-w-full space-y-2">
                <div className={STORE_REG_PHOTO_FRAME}>
                  <img
                    src={appendDetailModalImageParams(url)}
                    alt={`추가 사진 ${idx + 1}`}
                    className="block h-full w-full object-cover object-center ilk-sharp-media"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div
                  className={`${STORE_REG_INNER_PANEL} p-3 ${note ? 'border-white/50 bg-black/20' : 'border-white/40 bg-black/10'}`}
                >
                  <label className="mb-1 block text-[10px] text-white/60">사진 {idx + 1} 설명</label>
                  <div
                    className={`${STORE_REG_NOTE_FIELD} whitespace-pre-wrap break-words ${note ? 'text-white' : 'text-white/30'}`}
                  >
                    {note || '사진 등록 후 입력 가능'}
                  </div>
                  <p className="mt-1 text-right text-[10px] text-white/35 tabular-nums">
                    {note.length}/100자
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default StoreExtraPhotoDetailSections;
