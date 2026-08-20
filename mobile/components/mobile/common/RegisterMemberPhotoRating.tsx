import React from 'react';
import GuinListingRatingStars from '../../guin/ui/GuinListingRatingStars';

export type RegisterMemberPhotoRatingProps = {
  rating?: number | null;
  /** 일당·아르바이트 기업회원 밝은 카드 */
  tone?: 'default' | 'employerLight';
};

/** 등록 모달 회원 사진 아래 평점 — 목록 카드와 동일 별점 칩 */
export const RegisterMemberPhotoRating: React.FC<RegisterMemberPhotoRatingProps> = ({
  rating,
  tone = 'default',
}) => (
  <GuinListingRatingStars rating={rating} tone={tone} className="w-full justify-center" />
);

export default RegisterMemberPhotoRating;
