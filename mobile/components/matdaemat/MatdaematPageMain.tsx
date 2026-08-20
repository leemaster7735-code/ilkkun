import React, { useEffect } from 'react';
import { AppView } from '../../types';
import MatdaematHomeView from './MatdaematHomeView';

export interface MatdaematPageMainProps {
  setCurrentView: (view: AppView) => void;
  promoAdOpen?: boolean;
  onPromoAdOpen?: () => void;
  onPromoAdClose?: () => void;
}

/** 맛대맛 메뉴 진입점 — CSS·API 는 matdaemat/ 전용만 사용 */
export default function MatdaematPageMain(props: MatdaematPageMainProps) {
  useEffect(() => {
    void import('../../styles/matdaemat.css');
  }, []);

  return <MatdaematHomeView {...props} />;
}
