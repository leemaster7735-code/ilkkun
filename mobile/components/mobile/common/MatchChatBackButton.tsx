import React from 'react';
import MobilePremiumBackButton, { type MobilePremiumBackButtonProps } from './MobilePremiumBackButton';

type MatchChatBackButtonProps = Omit<MobilePremiumBackButtonProps, 'label' | 'ariaLabel'> & {
  label?: string;
  ariaLabel?: string;
};

/** 매칭 채팅 — 공통 프리미엄 뒤로가기(기본 라벨 "목록") */
const MatchChatBackButton: React.FC<MatchChatBackButtonProps> = ({
  label = '목록',
  ariaLabel = '채팅 목록으로',
  ...rest
}) => <MobilePremiumBackButton label={label} ariaLabel={ariaLabel} {...rest} />;

export default MatchChatBackButton;
