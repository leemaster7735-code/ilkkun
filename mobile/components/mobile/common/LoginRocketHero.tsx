import React from 'react';
import {
  IlkkunRocketMobileLoginHero,
  IlkkunRocketFlowRingMarkup,
} from '@ilkkun/rocket-brand';

/** @deprecated IlkkunRocketMobileLoginHero 사용 */
export function LoginRocketHero({ className = '' }: { className?: string }) {
  return <IlkkunRocketMobileLoginHero className={className} />;
}

export default LoginRocketHero;

export { IlkkunRocketFlowRingMarkup as LoginRocketFlowRingMarkup };
