/**
 * 등록비·매칭비 결제창 호스트 — 앱 루트에 1개만 렌더한다.
 *
 * 각 메뉴는 `requestFeePaymentPrompt()` 로 결제창을 띄우고 결과(Promise)만 기다린다.
 * [결제] 를 누르면 서버가 금액을 계산·차감하고 결제 id 를 돌려주며, 호출부는 그 id 를
 * 등록·매칭 신청 본문에 실어 보내 서버 게이트를 통과한다.
 */
import React, { useEffect, useState } from 'react';

import PointPaymentConfirmModal from './PointPaymentConfirmModal';
import { payFeeCharge } from '../../../services/payment/feeChargeApi';
import {
  getFeePaymentPromptState,
  settleFeePaymentPrompt,
  subscribeFeePaymentPrompt,
  type FeePaymentPromptState,
} from '../../../services/payment/feePaymentPromptStore';

const FeePaymentPromptHost: React.FC = () => {
  const [state, setState] = useState<FeePaymentPromptState>(() => getFeePaymentPromptState());

  useEffect(() => subscribeFeePaymentPrompt(setState), []);

  const req = state.request;
  if (!state.open || !req) return null;

  const handleConfirm = async (): Promise<boolean> => {
    const paid = await payFeeCharge({
      kind: req.kind,
      menuKey: req.menuKey,
      targetId: req.targetId,
      ...(req.originId ? { originId: req.originId } : {}),
    });
    if (!paid.ok) {
      /** false 를 던지지 않고 throw — 모달 안에 실패 사유를 표시하고 창을 유지한다 */
      throw new Error(paid.message || '포인트 결제에 실패했습니다.');
    }
    settleFeePaymentPrompt({ paid: true, chargeId: String(paid.charge?.id || '') });
    return true;
  };

  return (
    <PointPaymentConfirmModal
      isOpen
      title={req.title}
      subtitle={req.subtitle}
      amount={Math.max(0, Math.floor(req.supplyWon || 0))}
      confirmPaidLabel={req.confirmLabel || '결제'}
      /**
       * 등록비는 지갑 흐름(현재→결제→부가세→잔여), 매칭비는 구분·비용·부가세·합계 표.
       */
      variant={req.kind === 'match' ? 'feeCharge' : 'listingFee'}
      categoryLabel={req.menuKey}
      feeRowLabel={req.kind === 'match' ? '건당매칭비용' : '건당등록비'}
      onCancel={() => settleFeePaymentPrompt({ paid: false })}
      onConfirm={handleConfirm}
    />
  );
};

export default FeePaymentPromptHost;
