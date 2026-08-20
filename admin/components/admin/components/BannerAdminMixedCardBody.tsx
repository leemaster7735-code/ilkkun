import React from 'react';
import { ImageIcon, Loader2, Upload } from 'lucide-react';
import type { Banner } from '../../../types';

export type BannerAdminMixedVariant = 'main' | 'page';

type Props = {
  banner: Banner;
  variant: BannerAdminMixedVariant;
  sizeHint: string;
  uploadInputId: string;
  isCompressing?: boolean;
  onImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** 이미지 우측 — 타이틀·서브 등 기본 내용 */
  headline: React.ReactNode;
  /** 하단 — 광고기간·금액·링크·담당자 등 */
  body: React.ReactNode;
  /** 하단 섹션 제목 (광고관리메인은 숨김) */
  showBottomLabel?: boolean;
};

/** 좌: 배너 이미지 · 우: 광고 기본 내용 — main/page 공통 틀 */
export default function BannerAdminMixedCardBody({
  banner,
  variant,
  sizeHint,
  uploadInputId,
  isCompressing = false,
  onImageUpload,
  headline,
  body,
  showBottomLabel = true,
}: Props) {
  const title = String(banner.title || '').trim() || '배너';
  const sizeLabel = variant === 'main' ? '세로형 · 1200×600' : '가로형 · 1200×250';

  return (
    <div className="banner-admin-card__body banner-admin-card__body--mixed">
      <div className={`banner-admin-mixed banner-admin-mixed--wireframe banner-admin-mixed--variant-${variant}`}>
        <section className="banner-admin-mixed__hero-row" aria-label="배너 이미지·기본 내용">
          <div className="banner-admin-mixed__preview-col">
            <p className="banner-admin-mixed__section-label">{sizeLabel}</p>
            <div
              className={`banner-admin-mixed__frame banner-admin-mixed__frame--${variant} group/preview`}
              role="img"
              aria-label="배너 이미지"
            >
              <span className="banner-admin-mixed__size-badge">{sizeHint}</span>
              {banner.image ? (
                <img src={banner.image} alt={title} className="banner-admin-mixed__img" decoding="async" />
              ) : (
                <div className="banner-admin-mixed__empty">
                  <ImageIcon size={variant === 'main' ? 36 : 28} className="mb-2 opacity-40" aria-hidden />
                  <span className="text-xs font-semibold text-white/35">{sizeHint} · 클릭하여 업로드</span>
                </div>
              )}
              <label htmlFor={uploadInputId} className="banner-admin-mixed__upload">
                <Upload size={16} className="text-white" aria-hidden />
                <span>이미지 변경</span>
              </label>
              <input
                type="file"
                id={uploadInputId}
                className="hidden"
                accept="image/*"
                onChange={(e) => void onImageUpload(e)}
              />
              {isCompressing ? (
                <div className="banner-admin-mixed__busy" aria-busy="true">
                  <Loader2 size={26} className="animate-spin text-cyan-400" aria-hidden />
                  <span className="text-xs font-bold text-white">압축 중…</span>
                </div>
              ) : null}
            </div>
          </div>

          <div className="banner-admin-mixed__basic-fields">
            <p className="banner-admin-mixed__section-label">광고 기본 내용</p>
            {headline}
          </div>
        </section>

        <section className="banner-admin-mixed__bottom" aria-label="광고 입력">
          {showBottomLabel ? <p className="banner-admin-mixed__bottom-label">광고 상세</p> : null}
          <div className={`banner-admin-mixed__bottom-stack${showBottomLabel ? '' : ' banner-admin-mixed__bottom-stack--plain'}`}>
            {body}
          </div>
        </section>
      </div>
    </div>
  );
}
